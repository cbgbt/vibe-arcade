// The changes after the self-test (TEST-PLAY.md): the 2nd shot of a dive as a chance, no capture beam on
// stage 1, a spawn grace that also stops crashes and captures (and shows), and a race condition hit that
// tears one ship in two instead of showing two whole ships.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { loadBB } from './load.mjs';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const BB = loadBB();
const IDLE = { x: 0, fire: false };

function arena(players = [true, false], stage = 1) {
  const game = BB.createGame({ players, rng: BB.seeded(3), stage });
  game.phase = 'play';
  game.waveIndex = game.waves.length;
  game.spawnQueue = [];
  game.diveTimer = -1e9;
  return game;
}

function addEnemy(game, kind, fields) {
  const enemy = {
    id: game.nextId++, kind, hp: BB.KINDS[kind].hp, row: kind === 'boss' ? 0 : 1, column: 4, wave: 1, x: 160, y: 60, angle: -90, state: 'form',
    path: [[0, 0]], pi: 0, t: 0, vx: 0, vy: 0, leader: null, escorts: [], escortsShot: 0, shotsLeft: 0, shotTimer: 0, targetX: 160,
    beam: null, side: 1, ...fields,
  };
  game.enemies.push(enemy);
  return enemy;
}

test('the fraction of a stage\'s shots is the chance of one more shot, from the game\'s rng', () => {
  const d = BB.difficulty(5);
  assert.ok(d.extraShot > 0.2 && d.extraShot < 0.8, `stage 5: ${d.extraShot}`);
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < 2000; i++) {
    const game = arena([true, false], 5);
    game.rng = BB.seeded(1000 + i);
    const enemy = addEnemy(game, 'moth', {});
    BB.startDive(game, enemy, false);
    counts[enemy.shotsLeft] += 1;
  }
  assert.equal(counts[0] + counts[3], 0);
  const share = counts[2] / 2000;
  assert.ok(Math.abs(share - d.extraShot) < 0.04, `2 shots in ${share} of dives, chance ${d.extraShot}`);
  // The same seed gives the same shots.
  const one = () => { const g = arena([true, false], 5); const e = addEnemy(g, 'moth', {}); BB.startDive(g, e, false); return e.shotsLeft; };
  assert.equal(one(), one());
});

test('stage 1 has no capture beam; from stage 2 the beam comes', () => {
  assert.equal(BB.difficulty(1).beamChance, 0);
  assert.equal(BB.difficulty(1, 2).beamChance, 0);
  assert.ok(BB.difficulty(2).beamChance > 0);
  for (const [stage, want] of [[1, false], [2, true]]) {
    let beams = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const game = BB.createGame({ players: [true, false], rng: BB.seeded(seed), stage });
      for (let i = 0; i < 60 * 40 && game.stage === stage && game.phase !== 'over'; i++) {
        game.ships[0].reserve = 9;
        for (const e of BB.step(game, [IDLE, IDLE])) if (e.type === 'beam' || (e.type === 'dive' && game.enemies.some((x) => x.id === e.id && x.beamDive))) beams += 1;
      }
    }
    assert.equal(beams > 0, want, `stage ${stage}: ${beams} beam dives`);
  }
});

test('a ship in its spawn grace is not crashed into or captured; after the grace it is', () => {
  for (const safe of [1, 0]) {
    const game = arena();
    const ship = game.ships[0];
    ship.safe = safe;
    addEnemy(game, 'moth', { x: ship.x, y: BB.SHIP.y, state: 'dive' });
    const lost = BB.step(game, [IDLE, IDLE]).some((e) => e.type === 'shipLost');
    assert.equal(lost, !safe, `safe ${safe}`);
  }
  for (const safe of [1, 0]) {
    const game = arena([true, true]);
    const ship = game.ships[0];
    ship.safe = safe;
    addEnemy(game, 'boss', { x: ship.x, y: 90, state: 'beam', beam: { t: BB.BEAM.grow + 0.1, caught: null } });
    const taken = BB.step(game, [IDLE, IDLE]).some((e) => e.type === 'captured');
    assert.equal(taken, !safe, `safe ${safe}`);
  }
});

test('the grace shows: the ship blinks gently while it lasts, and not after', () => {
  const game = readFileSync(join(DIR, 'game.js'), 'utf8');
  const blink = game.match(/const GRACE_BLINK = \{ perSecond: ([\d.]+), dim: ([\d.]+) \};/);
  assert.ok(blink, 'a blink is set');
  const [perSecond, dim] = [Number(blink[1]), Number(blink[2])];
  assert.ok(perSecond <= 3, 'slow: within the 3 a second of docs/feel.md');
  assert.ok(dim >= 0.4 && dim < 1, 'never gone: the ship stays easy to find');
  assert.match(game, /const graceDim = \(ship\) => ship\.safe > 0 &&/);
});

/** A canvas that records drawImage calls. */
function recorder() {
  const calls = [];
  return {
    calls, globalAlpha: 1, fillStyle: '',
    drawImage: (...a) => calls.push(['drawImage', ...a.slice(1)]),
    fillRect: () => {}, save() {}, restore() {}, translate() {}, rotate: (r) => calls.push(['rotate', r]),
  };
}

test('a race condition hit tears the one ship in two halves; it never draws a whole second ship', () => {
  const context = vm.createContext({ Math });
  context.globalThis = { BugBash: BB };
  vm.runInContext(readFileSync(join(DIR, 'effects.js'), 'utf8'), context);
  const FX = BB.EFFECTS;
  const fx = FX.createEffects(() => 0.5);
  fx.hit('moth', 0, 160, 170);
  const image = { width: 14, height: 17 };
  for (const t of [0.05, 0.3, 0.6]) {
    fx.hits[0].t = t * FX.LIMITS.hitSeconds;
    const ctx = recorder();
    FX.drawHits(ctx, fx, () => ({ image, slice: image }));
    const draws = ctx.calls.filter((c) => c[0] === 'drawImage');
    assert.equal(draws.length, 2, 'two halves');
    // Each draw takes half of the sprite (source x, width), and together they make the whole sprite once.
    const widths = draws.map((c) => c[3]);
    assert.ok(widths.every((w) => w <= 7), `halves, not whole copies: ${widths}`);
    assert.equal(widths.reduce((a, b) => a + b, 0), 14);
    const tilts = ctx.calls.filter((c) => c[0] === 'rotate').map((c) => c[1]);
    if (t > 0.3) assert.ok(tilts[0] < 0 && tilts[1] > 0, 'the halves tip outward');
  }
});

test('the spawn grace also stops a shot that was already flying when the ship came in', () => {
  for (const safe of [1, 0]) {
    const game = arena();
    const ship = game.ships[0];
    ship.safe = safe;
    game.enemyShots.push({ x: ship.x, y: BB.SHIP.y - 8, vx: 0, vy: 120, kind: 'bug' });
    let lost = false;
    for (let i = 0; i < 20; i++) if (BB.step(game, [IDLE, IDLE]).some((e) => e.type === 'shipLost')) lost = true;
    assert.equal(lost, !safe, `safe ${safe}`);
    assert.equal(game.enemyShots.length, 0, 'the shot is gone either way');
  }
});

test('the first sprints bring their threats in over stages 2, 4 and 5; the beam stays possible on stage 2', () => {
  const d = (s, p = 1) => BB.difficulty(s, p);
  assert.ok(d(2).beamChance > 0 && d(2).beamChance < d(4).beamChance, 'a rarer beam on stage 2');
  assert.equal(d(2).extraShot, 0);
  assert.ok(d(4).extraShot > 0 && d(4).extraShot < d(5).extraShot);
  // Two players: the lift comes in steps over stages 2, 4 and 5, all of it from stage 6.
  const lift = (s) => BB.stageLevel(s, 2) - BB.stageLevel(s, 1);
  assert.ok(lift(2) > 0 && lift(2) < lift(4) && lift(4) < lift(5) && lift(5) < lift(6));
  assert.ok(Math.abs(lift(6) - BB.LEVEL.twoPlayers) < 1e-9);
});

test('two ships at the same place are drawn apart, each with its own mark; the blink ends dim, then full', () => {
  const game = readFileSync(join(DIR, 'game.js'), 'utf8');
  assert.ok(BB.SPREAD >= 8 && BB.SPREAD <= 10, 'apart enough to see both, close enough to stay true to the hit boxes');
  // The drawing reads the place the rules show (and hit) the ship at (overlap.test.mjs tests that place).
  assert.match(game, /const x = RULES\.shownX\(ship\);/);
  assert.match(game, /drawMark\(a, Math\.round\(close \? mid - MARK_GAP \/ 2 : ax\)\);/);
  // The blink is counted from the end of the grace: the last part is dim.
  const graceDim = (safe) => safe > 0 && Math.ceil(safe * 2 * 2) % 2 === 1;
  assert.match(game, /Math\.ceil\(ship\.safe \* GRACE_BLINK\.perSecond \* 2\) % 2 === 1/);
  assert.equal(graceDim(0.1), true);
  assert.equal(graceDim(0), false);
});
