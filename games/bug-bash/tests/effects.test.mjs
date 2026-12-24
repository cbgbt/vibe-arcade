// The attack effects of Bug Bash (effects.js) and the hook in rules.js that tells them who attacked:
// each kind its own effect, the particle cap, effects that end on time and between stages, `by` and
// `cause` for a shot and a crash, and the same run from the same seed as before the hook.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { loadBB } from './load.mjs';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const BB = loadBB();
vm.runInContext(readFileSync(join(DIR, 'effects.js'), 'utf8'), vm.createContext(Object.assign(Object.create(null), { globalThis: { BugBash: BB }, Math })));
const FX = BB.EFFECTS;
const { LIMITS } = FX;
const STEP = 1 / 60;
const quiet = { enemies: [] };

/** Run effects for `seconds` in steps of 1/60 s. */
function run(fx, seconds, game = quiet) {
  for (let t = 0; t < seconds; t += STEP) fx.update(STEP, game);
}

test('each enemy kind gives its own hit effect, shot shape and sound name', () => {
  const looks = ['bug', 'moth', 'boss'].map((kind) => {
    const fx = FX.createEffects();
    const hit = fx.hit(kind, 0, 160, 170);
    return { look: hit.look, glyphs: fx.particles.some((p) => p.glyph >= 0), shape: JSON.stringify(FX.SHOT_SHAPES[kind]) };
  });
  assert.deepEqual(looks.map((l) => l.look), ['code', 'split', 'glitch']);
  assert.deepEqual(looks.map((l) => l.glyphs), [true, false, false]);
  assert.equal(new Set(looks.map((l) => l.shape)).size, 3);
  const sound = readFileSync(join(DIR, 'sound.js'), 'utf8');
  for (const kind of ['bug', 'moth', 'boss']) {
    assert.match(sound, new RegExp(`\\blost${kind}:`));
    assert.match(sound, new RegExp(`\\bshot${kind}:`));
  }
});

test('enemy shots look no bigger than their hit area, and no effect uses their colors', () => {
  // The pellet is the hit area: a point tested with a margin of 1 px across and 2 px up and down (rules.js).
  assert.deepEqual([...FX.SHOT_BODY], [-1, -2, 3, 5]);
  assert.match(readFileSync(join(DIR, 'rules.js'), 'utf8'), /shipAt\(game, shot\.x, shot\.y, 1, 2\)/);
  for (const shape of Object.values(FX.SHOT_SHAPES)) {
    for (const [dx, dy] of shape) assert.ok(Math.abs(dx) <= 1 && Math.abs(dy) <= 2, `mark ${dx},${dy} outside the pellet`);
  }
  const shotColors = Object.values(FX.SHOT_COLORS).filter((c) => c !== FX.SHOT_COLORS.edge).map((c) => c.toLowerCase());
  for (const look of Object.values(FX.KIND_LOOK)) {
    for (const color of look.colors) assert.ok(!shotColors.includes(color.toLowerCase()), color);
  }
  const game = readFileSync(join(DIR, 'game.js'), 'utf8');
  for (const color of shotColors) assert.ok(!game.toLowerCase().includes(color), `game.js uses the shot color ${color}`);
});

test('the particle cap holds under a flood, and the oldest decoration goes first', () => {
  const fx = FX.createEffects();
  fx.burst(100, 100, ['#46d16a'], 10);
  const first = fx.particles[0];
  for (let i = 0; i < 200; i++) {
    fx.burst(100 + i, 100, ['#ff4f6d'], 16);
    fx.hit(['bug', 'moth', 'boss'][i % 3], i % 2, 120, 170);
    assert.ok(fx.particles.length <= LIMITS.maxParticles, `${fx.particles.length} particles`);
  }
  assert.ok(!fx.particles.includes(first));
  assert.ok(fx.hits.length <= LIMITS.hitsAtOnce);
});

test('hit effects end within the hit time, and before the next ship comes', () => {
  const fx = FX.createEffects();
  for (const kind of ['bug', 'moth', 'boss']) fx.hit(kind, 0, 160, 170);
  assert.equal(fx.hits.length, 1);   // One for each player: the newest one.
  run(fx, LIMITS.hitSeconds + STEP);
  assert.equal(fx.hits.length, 0);
  assert.equal(fx.particles.length, 0);
  assert.ok(LIMITS.hitSeconds <= 0.7 && LIMITS.particleSeconds <= LIMITS.hitSeconds);
  // The next ship comes 2 s after a hit at the soonest (rules.js RESPAWN.wait).
  assert.ok(LIMITS.hitSeconds < 2);
});

test('two players hit together: both effects at the smaller size', () => {
  const fx = FX.createEffects();
  const a = fx.hit('moth', 0, 120, 170);
  assert.equal(a.scale, 1);
  const b = fx.hit('boss', 1, 200, 170);
  assert.equal(a.scale, LIMITS.pairScale);
  assert.equal(b.scale, LIMITS.pairScale);
});

test('effects clear between stages', () => {
  const fx = FX.createEffects();
  fx.hit('bug', 0, 160, 170);
  fx.burst(100, 100, ['#46d16a'], 20);
  fx.clear();
  assert.equal(fx.particles.length + fx.hits.length + fx.trails.size, 0);
  const game = readFileSync(join(DIR, 'game.js'), 'utf8');
  assert.match(game, /type === 'stage'\) \{\n\s+look\.clear\(\);/);
});

test('decoration thins out with many divers and in the demo; trails only on diving race conditions', () => {
  assert.equal(FX.calm(0, false), 1);
  assert.ok(FX.calm(6, false) < FX.calm(3, false));
  assert.equal(FX.calm(20, false), LIMITS.calmFloor);
  assert.equal(FX.calm(0, true), LIMITS.attractScale);
  const fx = FX.createEffects();
  const enemies = [
    { id: 1, kind: 'moth', state: 'dive', x: 100, y: 60, angle: 90 },
    { id: 2, kind: 'bug', state: 'dive', x: 120, y: 60, angle: 90 },
    { id: 3, kind: 'moth', state: 'form', x: 140, y: 40, angle: -90 },
  ];
  for (let i = 0; i < 10; i++) { enemies[0].y += 2; fx.update(STEP, { enemies }); }
  assert.equal(fx.trailImages(enemies[0]).length, LIMITS.trailCopies);
  assert.ok(fx.trailImages(enemies[0]).every((t) => t.alpha <= 0.3));
  assert.equal(fx.trailImages(enemies[1]).length, 0);
  assert.equal(fx.trailImages(enemies[2]).length, 0);
  fx.attract = true;
  assert.equal(fx.trailImages(enemies[0]).length, 0);
});

/** A game in play with no waves and no dives of its own; the test puts in one enemy. */
function arena() {
  const game = BB.createGame({ players: [true, false], rng: BB.seeded(1) });
  game.phase = 'play';
  game.waveIndex = game.waves.length;
  game.spawnQueue = [];
  game.diveTimer = -1e9;
  return game;
}

function addEnemy(game, kind, fields) {
  const enemy = {
    id: game.nextId++, kind, hp: BB.KINDS[kind].hp, row: 1, column: 4, wave: 1, x: 160, y: 60, angle: -90, state: 'form',
    path: [[0, 0]], pi: 0, t: 0, vx: 0, vy: 0, leader: null, escorts: [], escortsShot: 0, shotsLeft: 0, shotTimer: 0, targetX: 160,
    beam: null, side: 1, ...fields,
  };
  game.enemies.push(enemy);
  return enemy;
}

test('a shot hit tells `by` (the kind that fired) and `cause` shot', () => {
  for (const kind of ['bug', 'moth', 'boss']) {
    const game = arena();
    const ship = game.ships[0];
    addEnemy(game, kind, { x: 160, y: 100 });
    game.enemyShots.push({ x: ship.x, y: BB.SHIP.y - 10, vx: 0, vy: 120, kind });
    const events = [];
    for (let i = 0; i < 30; i++) events.push(...BB.step(game, [{ x: 0, fire: false }, { x: 0, fire: false }]));
    const lost = events.find((e) => e.type === 'shipLost');
    assert.equal(lost.by, kind);
    assert.equal(lost.cause, 'shot');
  }
});

test('the rules give each enemy shot its kind, and the enemyShot event says who fired', () => {
  const game = BB.createGame({ players: [true, false], rng: BB.seeded(5), stage: 6 });
  const shots = [];
  for (let i = 0; i < 60 * 40 && shots.length < 20; i++) {
    for (const e of BB.step(game, [{ x: 0, fire: false }, { x: 0, fire: false }])) if (e.type === 'enemyShot') shots.push(e);
    game.ships[0].reserve = 9;
  }
  assert.ok(shots.length > 0);
  for (const e of shots) { assert.ok(['bug', 'moth', 'boss'].includes(e.by)); assert.equal(e.cause, 'shot'); }
  assert.ok(game.enemyShots.every((s) => ['bug', 'moth', 'boss'].includes(s.kind)));
});

test('a crash tells `by` (the kind that crashed) and `cause` crash, for a ship and for a subagent', () => {
  const game = arena();
  const ship = game.ships[0];
  addEnemy(game, 'moth', { x: ship.x, y: BB.SHIP.y, state: 'dive' });
  const lost = BB.step(game, [{ x: 0, fire: false }, { x: 0, fire: false }]).find((e) => e.type === 'shipLost');
  assert.equal(lost.by, 'moth');
  assert.equal(lost.cause, 'crash');

  // Changed on purpose: the double ship is gone; a subagent is lost alone.
  const dual = arena();
  const s = dual.ships[0];
  BB.POWERUPS.addSubagents(s, s.x, BB.POWERUPS.SUB.y);
  s.subs.forEach((sub) => { sub.x = s.x + sub.side * BB.POWERUPS.SUB.gap; sub.y = BB.POWERUPS.SUB.y; });
  addEnemy(dual, 'bug', { x: s.x - BB.POWERUPS.SUB.gap, y: BB.POWERUPS.SUB.y, state: 'dive' });
  const half = BB.step(dual, [{ x: 0, fire: false }, { x: 0, fire: false }]).find((e) => e.type === 'subLost');
  assert.equal(half.by, 'bug');
  assert.equal(half.cause, 'crash');
});

// rules.js with the hook taken out again: each of these lines is the hook, and its pair is the line before it.
const UNHOOK = [
  ["vy: ENEMY_SHOT.speed, kind: enemy.kind });", 'vy: ENEMY_SHOT.speed });'],
  ["emit(game, { type: 'enemyShot', by: enemy.kind, cause: 'shot' });", "emit(game, { type: 'enemyShot' });"],
  ['function loseShip(game, ship, why, by, cause) {', 'function loseShip(game, ship, why) {'],
  ["emit(game, why === 'hit' ? { type: 'shipLost', player: ship.index, x, why, by, cause } : { type: 'shipLost', player: ship.index, x, why });", "emit(game, { type: 'shipLost', player: ship.index, x, why });"],
  ['function hitShip(game, ship, x, by, cause) {', 'function hitShip(game, ship, x) {'],
  ["loseShip(game, ship, 'hit', by, cause);", "loseShip(game, ship, 'hit');"],
  ['if (PU().shieldTakes(game, ship, x, by, cause)) return;', 'if (PU().shieldTakes(game, ship, x)) return;'],
  ["hitShip(game, ship, shot.x, shot.kind, 'shot');", 'hitShip(game, ship, shot.x);'],
  ["hitShip(game, ship, x, enemy.kind, 'crash');", 'hitShip(game, ship, x);'],
];

/** Load rules.js (changed by `edit`) and bot.js into a fresh context. */
function loadRules(edit = (source) => source) {
  const context = vm.createContext({ Math, console });
  context.globalThis = context;
  vm.runInContext(readFileSync(join(DIR, 'powerups.js'), 'utf8'), context, { filename: 'powerups.js' });
  vm.runInContext(edit(readFileSync(join(DIR, 'rules.js'), 'utf8')), context, { filename: 'rules.js' });
  vm.runInContext(readFileSync(join(DIR, 'bot.js'), 'utf8'), context, { filename: 'bot.js' });
  return context.BugBash;
}

/** A digest of 6 bot runs (3 seeds x 1 and 2 players, to game over), leaving out the hook's fields. */
function runDigest(rules) {
  const h = createHash('sha256');
  for (const players of [[true, false], [true, true]]) {
    for (const seed of [42, 7, 1234]) {
      const game = rules.createGame({ players, rng: rules.seeded(seed), stage: 1 });
      const rngs = game.ships.map((_, i) => rules.seeded(seed * 7 + i));
      for (let s = 0; s < 30000 && game.phase !== 'over'; s++) {
        const events = rules.step(game, game.ships.map((_, i) => rules.bot(game, i, rngs[i])));
        for (const e of events) { const { by, cause, ...rest } = e; h.update(JSON.stringify(rest)); }
        h.update(JSON.stringify(game.enemyShots.map(({ kind, ...r }) => r)) + game.ships.map((ship) => ship.x + ',' + ship.score).join());
      }
      h.update('|' + game.stage + '|' + game.ships.map((ship) => ship.score).join());
    }
  }
  return h.digest('hex');
}

test('the hook alone changes nothing: the same runs as rules.js with the hook taken out', () => {
  const unhooked = loadRules((source) => UNHOOK.reduce((text, [hook, plain]) => {
    assert.equal(text.split(hook).length, 2, `the hook line is in rules.js once: ${hook}`);
    return text.replace(hook, plain);
  }, source));
  assert.equal(runDigest(loadRules()), runDigest(unhooked));
});

test('the same seed gives the same run, with the hook', () => {
  assert.equal(runDigest(loadRules()), runDigest(loadRules()));
  assert.notEqual(runDigest(loadRules()), '');
});
