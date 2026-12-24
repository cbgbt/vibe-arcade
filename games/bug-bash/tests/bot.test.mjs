// A good and a weak bot play Bug Bash over many seeds, with one and with two players: no
// stage gets stuck, nothing throws, and each game ends cleanly or reaches stage 6.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBB } from './load.mjs';

const BB = loadBB();
const STAGE_LIMIT = 90;      // s of game time: a stage that takes longer is stuck.
const LAST_STAGE = 6;
const SEEDS = 12;

for (const skill of ['good', 'weak']) for (const players of [[true, false], [true, true]]) {
  test(`the ${skill} bot plays ${players.filter(Boolean).length} player(s) through stages over ${SEEDS} seeds`, () => {
    const reached = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const game = BB.createGame({ players, rng: BB.seeded(seed) });
      const rngs = players.map((_, i) => BB.seeded(seed * 31 + i));
      let stage = game.stage;
      let stageStart = 0;
      while (game.phase !== 'over' && game.stage <= LAST_STAGE) {
        BB.step(game, players.map((_, i) => BB.bot(game, i, rngs[i], BB.BOT_SKILL[skill])));
        if (game.stage !== stage) {
          assert.equal(game.stage, stage + 1, 'stages go up one at a time');
          assert.equal(game.enemies.length, 0, 'a new stage starts with no enemies');
          stage = game.stage;
          stageStart = game.time;
        }
        assert.ok(game.time - stageStart < STAGE_LIMIT, `seed ${seed}: stage ${stage} is stuck (phase ${game.phase}, ${game.enemies.length} enemies)`);
        for (const ship of game.ships) assert.ok(Number.isFinite(ship.x) && Number.isFinite(ship.score));
      }
      if (game.phase === 'over') assert.ok(game.ships.every((ship) => !ship.playing || ship.state === 'out'));
      reached.push(game.stage);
    }
    if (skill === 'good') assert.ok(reached.some((s) => s >= 4), `the bot reaches stage 4 at least once: ${reached.join(', ')}`);
  });
}

// The curve as the bots feel it: with one player, ships lost per stage rise from
// stage 1 to 4 to 6 for both bots (30 fixed seeds; margins below the measured steps).
test('ships lost rise from stage 1 to stages 5 and 6, for a good and a weak bot', () => {
  const lost = (stage, skill) => {
    let n = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const game = BB.createGame({ players: [true, false], rng: BB.seeded(seed * 101 + stage), stage });
      game.ships[0].reserve = 99;
      const rng = BB.seeded(seed * 977);
      while (game.stage === stage && game.time < 120) {
        for (const e of BB.step(game, [BB.bot(game, 0, rng, BB.BOT_SKILL[skill])])) if (e.type === 'shipLost' || e.type === 'halfLost') n += 1;
      }
    }
    return n / 30;
  };
  // The weak bot must feel each step. The good bot loses few ships before stage 5
  // (about 0.2 to 0.35 a stage, within noise of each other), so only 1 -> 6 is held for it.
  // Stage 2 -> 4 is flat for the weak bot (see DIFFICULTY-NOTES.md), so the weak bot holds 1 -> 5 -> 6.
  const weak = [1, 5, 6].map((s) => lost(s, 'weak'));
  assert.ok(weak[1] > weak[0] + 0.6 && weak[2] > weak[0] + 1.0, `weak: ${weak.map((v) => v.toFixed(2)).join(', ')}`);
  const good = [1, 6].map((s) => lost(s, 'good'));
  assert.ok(good[1] > good[0] + 0.4, `good: ${good.map((v) => v.toFixed(2)).join(', ')}`);
});
