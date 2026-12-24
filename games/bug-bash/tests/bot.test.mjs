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
