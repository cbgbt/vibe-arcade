// The fix round for the combined test of c8e3965 (TEST-COMBINED.md): each test fails at c8e3965.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { loadBB } from './load.mjs';

const BB = loadBB();
const PU = BB.POWERUPS;
const DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const GAME_JS = readFileSync(join(DIR, 'game.js'), 'utf8');
const IDLE = { x: 0, fire: false };
const has = (type) => (events) => events.some((event) => event.type === type);

function arena(players = [true, false]) {
  const game = BB.createGame({ players, rng: BB.seeded(1) });
  game.phase = 'play';
  game.waveIndex = game.waves.length;
  game.spawnQueue = [];
  game.diveTimer = -1e9;
  game.enemies.push(enemy(game, 'bug', { row: 0, column: 9 }));   // Keeps the stage going.
  return game;
}

function enemy(game, kind, fields = {}) {
  return {
    id: game.nextId++, kind, hp: BB.KINDS[kind].hp, row: 3, column: 4, wave: 1, x: 160, y: 60, angle: -90, state: 'form',
    path: [[0, 0]], pi: 0, t: 0, vx: 0, vy: 0, leader: null, escorts: [], escortsShot: 0, shotsLeft: 0, shotTimer: 0, targetX: 160,
    beam: null, side: 1, ...fields,
  };
}

/** The least distance between a subagent's middle and its ship's shown middle, over the next `n` steps of `inputs`. */
function closest(game, inputs, n) {
  let least = Infinity;
  for (let i = 0; i < n; i++) {
    BB.step(game, inputs);
    for (const ship of game.ships) for (const sub of ship.subs) least = Math.min(least, Math.abs(sub.x - BB.shownX(ship)));
  }
  return least;
}

test('major 1: a subagent never comes over its own ship, at full speed either way', () => {
  const game = arena();
  game.ships[0].x = 160;
  PU.addSubagents(game.ships[0], 160, PU.SUB.y);
  assert.ok(closest(game, [IDLE], 60) >= PU.SUB.clear);
  assert.ok(closest(game, [{ x: 1, fire: false }], 40) >= PU.SUB.clear, 'right');
  assert.ok(closest(game, [{ x: -1, fire: false }], 80) >= PU.SUB.clear, 'left');
  // The ship's 14 px sprite and the subagent's 7 px one never share a pixel.
  assert.ok(PU.SUB.clear >= BB.SHIP.width / 2 + 3.5);
});

test('major 1: a shot on the leading subagent of a moving ship takes only that subagent', () => {
  for (const dir of [1, -1]) {
    for (const off of [-2, -1, 0, 1, 2]) {
      const game = arena();
      const ship = game.ships[0];
      ship.x = 160;
      PU.addSubagents(ship, 160, PU.SUB.y);
      for (let i = 0; i < 60; i++) BB.step(game, [IDLE]);
      for (let i = 0; i < 25; i++) BB.step(game, [{ x: dir, fire: false }]);
      const lead = ship.subs.find((sub) => sub.side === dir);
      // On the subagent where it is drawn in the step the shot lands (it moves 1.6 px a step with its ship).
      game.enemyShots.push({ x: lead.x + dir * BB.SHIP.speed * BB.DT + off, y: lead.y - 3, vx: 0, vy: 120, kind: 'bug' });
      const events = [];
      for (let i = 0; i < 6; i++) events.push(...BB.step(game, [{ x: dir, fire: false }]));
      assert.ok(!events.some((e) => e.type === 'shipLost'), `dir ${dir} off ${off}: the ship is not lost`);
      assert.ok(events.some((e) => e.type === 'subLost'), `dir ${dir} off ${off}: the subagent is`);
    }
  }
});

test('major 1: at each wall the ship keeps room for its subagent, which stays in the field and clear of the ship', () => {
  for (const dir of [-1, 1]) {
    const game = arena();
    const ship = game.ships[0];
    PU.addSubagents(ship, ship.x, PU.SUB.y);
    const least = closest(game, [{ x: dir, fire: false }], 200);
    assert.ok(least >= PU.SUB.clear, `wall ${dir}: ${least}`);
    for (const sub of ship.subs) assert.ok(sub.x >= BB.FIELD.left + PU.SUB.wall - 1e-9 && sub.x <= BB.FIELD.right - PU.SUB.wall + 1e-9);
    // A ship that takes the pair while it stands at a wall steps in to make room.
    const at = arena();
    at.ships[0].x = dir < 0 ? BB.FIELD.left + 7 : BB.FIELD.right - 7;
    PU.addSubagents(at.ships[0], at.ships[0].x, PU.SUB.y);
    assert.ok(closest(at, [{ x: dir, fire: false }], 30) >= PU.SUB.clear);
  }
});

test('major 1: a freed ship that docks turns into a pair already clear of the ship (no three-ghost blob)', () => {
  const game = arena();
  const ship = game.ships[0];
  game.captive = { owner: 0, x: ship.x + 2, y: BB.SHIP.y - 3, state: 'freed', spin: 0, captor: -1 };
  let docked = false;
  for (let i = 0; i < 30 && !docked; i++) docked = BB.step(game, [IDLE]).some((e) => e.type === 'subagents');
  assert.ok(docked);
  for (const sub of ship.subs) assert.ok(Math.abs(sub.x - BB.shownX(ship)) >= PU.SUB.clear);
});

test('major 1: two overlapping ships with subagents: the ship that is seen hit is the one lost', () => {
  const game = arena([true, true]);
  const [a, b] = game.ships;
  a.x = 158; b.x = 162;
  PU.addSubagents(a, 158, PU.SUB.y);
  PU.addSubagents(b, 162, PU.SUB.y);
  for (let i = 0; i < 60; i++) BB.step(game, [IDLE, IDLE]);
  game.enemyShots.push({ x: BB.shownX(b), y: BB.SHIP.y - 6, vx: 0, vy: 120, kind: 'moth' });
  const events = [];
  for (let i = 0; i < 6; i++) events.push(...BB.step(game, [IDLE, IDLE]));
  const lost = events.find((e) => e.type === 'shipLost');
  assert.equal(lost && lost.player, 1);
});

test('major 2: the capsule of stage 1 is always SUBAGENTS; a game started later drops as before', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const game = BB.createGame({ players: [true, seed % 2 === 0], rng: BB.seeded(seed), dropRng: BB.seeded(seed + 7) });
    const rng = BB.seeded(seed);
    let drop = null;
    for (let i = 0; i < 60 * 90 && !drop && game.stage === 1; i++) {
      drop = BB.step(game, game.ships.map((_, j) => BB.bot(game, j, rng))).find((e) => e.type === 'drop');
    }
    assert.ok(drop, `seed ${seed}: a drop in stage 1`);
    assert.equal(drop.kind, 'subagents', `seed ${seed}`);
  }
  const kinds = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const game = BB.createGame({ players: [true, false], rng: BB.seeded(seed), dropRng: BB.seeded(seed + 7), stage: 4 });
    game.ships[0].reserve = 99;
    const rng = BB.seeded(seed);
    for (let i = 0; i < 60 * 90 && game.stage === 4; i++) for (const e of BB.step(game, [BB.bot(game, 0, rng)])) if (e.type === 'drop') kinds.add(e.kind);
  }
  assert.ok(kinds.size >= 3, [...kinds].join());
});

test('minor 1: a rescue takes the capture\'s cause note (BY and the sprite) out of the owner\'s panel', () => {
  assert.match(GAME_JS, /type === 'freed'\) \{[\s\S]*?\['tip', 'tip2', 'p' \+ event\.owner, 'c' \+ event\.owner\]/);
});

test('minor 2: a shot (also one AUTOPILOT fires on a held key) resets the "press fire" hint', () => {
  assert.match(GAME_JS, /for \(const event of events\) if \(event\.type === 'shot'\) idleFire\[event\.player\] = 0;/);
  // And AUTOPILOT does fire shot events while held, with no new press.
  const game = arena();
  game.ships[0].power = { kind: 'autopilot', time: 8 };
  let shots = 0;
  for (let i = 0; i < 120; i++) shots += BB.step(game, [{ x: 0, fire: false, hold: true }]).filter((e) => e.type === 'shot').length;
  assert.ok(shots >= 8);
});

test('minor 3: a hit label near a ship hides that ship\'s key hints', () => {
  assert.match(GAME_JS, /if \(labels\.some\(\(item\) => item\.right >= near - HINT_CLEAR && item\.left <= near \+ HINT_CLEAR\)\) return;/);
  // A label is at most as wide as "P2 RACE CONDITION"; HINT_CLEAR covers the widest key box (SPACE) around the ship.
  assert.ok(Number(GAME_JS.match(/const HINT_CLEAR = (\d+);/)[1]) >= 20);
});

function loadNotes() {
  const context = vm.createContext({ Math });
  context.globalThis = context;
  vm.runInContext(readFileSync(join(DIR, 'notes.js'), 'utf8'), context, { filename: 'notes.js' });
  return context.BugBash.NOTES;
}

test('minor 4: the held icons always sit at y 69, and a pickup\'s name shows over a full capture panel', () => {
  assert.match(GAME_JS, /puLook\.drawHeld\(ship, left, 69\);/);
  assert.match(GAME_JS, /const icons = ship\.reserve > 3 \? 2 : ship\.reserve;/);
  const NOTES = loadNotes();
  const p = NOTES.PRIORITY;
  const priority = (name) => p[GAME_JS.match(new RegExp(`panelNote\\(event\\.player, kind\\.name, kind\\.color, \\{[^}]*priority: NOTE\\.(\\w+)`))[1]];
  const queue = [
    { text: 'CAPTURED', priority: p.capture },
    { text: 'BY', priority: p.cause, icon: 'boss', height: 11 },
    { text: 'SHOOT', priority: p.capture, icon: 'boss', height: 11 },
    { text: 'TO FREE YOUR SHIP', priority: p.capture },
    { text: 'STEERING', priority: priority('name') },
    { text: 'SHOTS FOLLOW BUGS', priority: p.news },
  ];
  const shown = [...NOTES.layout(queue)].map((item) => item.note.text);
  assert.ok(shown.includes('STEERING'), shown.join(' / '));
  for (const text of ['CAPTURED', 'BY', 'SHOOT', 'TO FREE YOUR SHIP']) assert.ok(shown.includes(text), shown.join(' / '));
});
