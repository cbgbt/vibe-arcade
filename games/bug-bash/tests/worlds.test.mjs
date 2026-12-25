// The world effects of Bug Bash (worlds.js): a shuffled bag that never repeats back to back, the lengths
// and the end before the next ship, the soft version while a ship is alive, one at a time, a clear on a new
// stage or game, and the same run from the same seed (the effects never touch the rules).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { loadBB } from './load.mjs';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const BB = loadBB();
vm.runInContext(readFileSync(join(DIR, 'worlds.js'), 'utf8'), vm.createContext(Object.assign(Object.create(null), { globalThis: { BugBash: BB }, Math })));
const W = BB.WORLDS;
const { LIMITS } = W;
const STEP = 1 / 60;

function seededRandom(seed) {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}

test('three effects for each kind, nine in all, each with a name', () => {
  for (const kind of ['bug', 'moth', 'boss']) assert.equal(new Set(W.VARIANTS[kind]).size, 3);
  assert.equal(W.ALL.length, 9);
  for (const { variant } of W.ALL) assert.ok(W.NAMES[variant]);
});

test('the bag never plays the same effect twice in a row, and plays all three in every three', () => {
  for (let seed = 1; seed < 40; seed++) {
    const world = W.createWorld(seededRandom(seed));
    for (const kind of ['bug', 'moth', 'boss']) {
      const seen = Array.from({ length: 60 }, () => world.start(kind).variant);
      for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1], `seed ${seed} ${kind} at ${i}`);
      for (let i = 0; i < seen.length; i += 3) assert.equal(new Set(seen.slice(i, i + 3)).size, 3);
    }
  }
});

test('the full version ends at least 0.3 s before the next ship can come (2 s); the soft one within 0.8 s', () => {
  assert.ok(LIMITS.fullSeconds + LIMITS.respawnGap <= 2);   // rules.js RESPAWN.wait is 2 s.
  assert.match(readFileSync(join(DIR, 'rules.js'), 'utf8'), /const RESPAWN = \{ wait: 2,/);
  assert.ok(LIMITS.fullSeconds >= 1.2 && LIMITS.fullSeconds <= 1.7);   // Changed on purpose: 1.6 s now (was 1.4).
  for (const soft of [false, true]) {
    const world = W.createWorld();
    world.start('boss', { soft });
    let t = 0;
    while (world.now) { world.update(STEP, false); t += STEP; assert.ok(t < 3); }
    assert.ok(t <= (soft ? 0.8 : 1.7) + 1e-6, `${soft} ${t}`);
    assert.equal(world.amount(), 0);
  }
});

test('a ship that comes during a full effect fades it out within 0.2 s, never brighter on the way', () => {
  const world = W.createWorld();
  world.start('moth', {});
  for (let i = 0; i < 30; i++) world.update(STEP, false);
  const before = world.amount();
  assert.ok(before > 0.9);
  let t = 0;
  let last = before;
  while (world.now) { world.update(STEP, true); t += STEP; assert.ok(world.amount() <= last + 1e-9); last = world.amount(); }
  assert.ok(t <= LIMITS.fadeSeconds + STEP + 1e-6, String(t));
});

test('with a ship alive, the soft version: weaker and shorter; a capture is the strongest', () => {
  const world = W.createWorld();
  const soft = world.start('bug', { soft: true });
  assert.equal(soft.seconds, LIMITS.softSeconds);
  assert.ok(soft.seconds <= 0.8 && soft.strength <= 0.5);
  for (let i = 0; i < 20; i++) world.update(STEP, true);   // A living ship does not cut the soft one short.
  assert.ok(world.now && world.amount() <= LIMITS.softStrength + 1e-9);
  const capture = world.start('boss', { capture: true });
  assert.ok(capture.strength > LIMITS.fullStrength && capture.strength <= 1.8);   // Changed on purpose: was over 1, at most 1.2.
});

test('the envelope is smooth: no step of more than 15 % between frames (no strobe)', () => {
  for (const soft of [false, true]) {
    const world = W.createWorld();
    world.start('bug', { soft, capture: !soft });
    let last = 0;
    while (world.now) { world.update(STEP, false); const a = world.amount(); assert.ok(Math.abs(a - last) < 0.15, `${a} ${last}`); last = a; }
  }
});

test('one world effect at a time: a second hit replaces the first; clear forgets it', () => {
  const world = W.createWorld();
  world.start('bug', {});
  world.start('moth', { soft: true });
  assert.equal(world.now.kind, 'moth');
  assert.equal(world.now.t, 0);
  world.clear();
  assert.equal(world.now, null);
  assert.equal(world.amount(), 0);
});

test('game.js clears the world on a new stage, a new game and the ready screen, and starts it on each hit', () => {
  const src = readFileSync(join(DIR, 'game.js'), 'utf8');
  assert.equal((src.match(/world\.clear\(\)/g) || []).length, 3);
  assert.match(src, /type === 'stage'\) \{\n\s+look\.clear\(\);\n\s+world\.clear\(\);/);
  assert.match(src, /world\.start\('boss', \{ soft: worldSoft\(\), capture: true \}\)/);
  assert.match(src, /world\.start\(attacker\(event\), \{ soft: worldSoft\(\) \}\)/);
  // Changed on purpose (2026-12-25): a lost subagent plays the 'solo' size with no partner flying, else soft.
  assert.match(src, /world\.start\(attacker\(event\), \{ level: subLostLevel\(event\.player\) \}\)/);
  assert.match(src, /const subLostLevel = \(index\) => \(Kit\.attract \|\| game\.ships\.some\(\(ship, i\) => i !== index && ship\.state === 'alive'\) \? 'soft' : 'solo'\)/);
  assert.match(src, /const worldSoft = \(\) => Kit\.attract \|\| game\.ships\.some\(\(ship\) => ship\.state === 'alive'\)/);
  for (const part of ['drawEnemies(alpha, true)', 'drawCaptive(alpha)', 'drawShips(alpha)', 'drawShots(alpha)']) assert.ok(src.includes(`(alpha) => ${part}`), part);
  assert.match(src, /params\.get\('show'\) === 'effects' && !Kit\.attract/);   // The preview only by its own address.
});

test('the world effects use no rules rng: the same seed gives the same run with or without them', () => {
  assert.doesNotMatch(readFileSync(join(DIR, 'worlds.js'), 'utf8'), /\brng\(|BB\.step|seeded\(/);
  const play = (withWorld) => {
    const game = BB.createGame({ players: [true, true], rng: BB.seeded(42), stage: 4 });
    const world = W.createWorld(seededRandom(3));
    const log = [];
    const rngs = [BB.seeded(1), BB.seeded(2)];
    for (let i = 0; i < 60 * 40 && game.phase !== 'over'; i++) {
      for (const e of BB.step(game, game.ships.map((_, p) => BB.bot(game, p, rngs[p])))) {
        if (withWorld && (e.type === 'shipLost' || e.type === 'captured')) world.start(e.by || 'boss', { soft: game.ships.some((s) => s.state === 'alive') });
        log.push(e.type);
      }
      if (withWorld) world.update(STEP, game.ships.some((s) => s.state === 'alive'));
    }
    return JSON.stringify([log, game.ships.map((s) => [s.score, s.x, s.state]), game.stage]);
  };
  assert.equal(play(true), play(false));
});

test('a hit by any kind starts that kind’s effect; an unknown kind counts as a syntax bug', () => {
  const world = W.createWorld();
  for (const kind of ['bug', 'moth', 'boss']) assert.ok(W.VARIANTS[kind].includes(world.start(kind).variant));
  assert.equal(world.start('nope').kind, 'bug');
});

// New 2026-12-25: the three sizes, so that a solo player sees the world react.
test('the three sizes: full is clearly bigger, solo between soft and full, soft unchanged', () => {
  const world = W.createWorld();
  const peak = (options) => {
    world.start('moth', options);
    let top = 0;
    let t = 0;
    while (world.now) { world.update(STEP, options.level === 'solo' || options.soft); top = Math.max(top, world.amount()); t += STEP; }
    return { top, t };
  };
  const full = peak({});
  const solo = peak({ level: 'solo' });
  const soft = peak({ soft: true });
  assert.ok(Math.abs(full.top - 1.6) < 0.01 && Math.abs(full.t - 1.6) < 0.05, JSON.stringify(full));
  assert.ok(Math.abs(solo.top - 0.8) < 0.01 && Math.abs(solo.t - 1.0) < 0.05, JSON.stringify(solo));
  assert.ok(Math.abs(soft.top - 0.4) < 0.01 && Math.abs(soft.t - 0.8) < 0.05, JSON.stringify(soft));
  assert.ok(LIMITS.softStrength < LIMITS.soloStrength && LIMITS.soloStrength < LIMITS.fullStrength);
  assert.ok(LIMITS.maxShift >= 10 && LIMITS.maxShift <= 12);
  assert.ok(LIMITS.tintMax <= 0.25, 'far under the 60 % flash limit');
  // A living ship does not cut the solo one short: its own ship is the one flying on.
  world.start('bug', { level: 'solo' });
  for (let i = 0; i < 30; i++) world.update(STEP, true);
  assert.ok(world.now && world.amount() > 0.5);
});

test('game.js: a lost subagent with one player plays solo, with a partner flying soft', () => {
  const src = readFileSync(join(DIR, 'game.js'), 'utf8');
  const body = src.match(/const subLostLevel = (\(index\) => .*);/)[1];
  const level = (ships, attract = false) => new Function('Kit', 'game', `return (${body})`)({ attract }, { ships })(0);
  assert.equal(level([{ state: 'alive' }]), 'solo');
  assert.equal(level([{ state: 'alive' }, { state: 'out' }]), 'solo');
  assert.equal(level([{ state: 'alive' }, { state: 'waiting' }]), 'solo');
  assert.equal(level([{ state: 'alive' }, { state: 'alive' }]), 'soft');
  assert.equal(level([{ state: 'alive' }], true), 'soft');
});

test('the full version moves further (boost 1.5 at its peak); soft and solo moves are unchanged (boost 1)', () => {
  const world = W.createWorld();
  for (const [options, want] of [[{}, 1.5], [{ level: 'solo' }, 1], [{ soft: true }, 1]]) {
    world.start('moth', options);
    let top = 0;
    while (world.now) { world.update(STEP, false); top = Math.max(top, world.boost()); }
    assert.ok(Math.abs(top - want) < 0.01, `${JSON.stringify(options)} ${top}`);
  }
});
