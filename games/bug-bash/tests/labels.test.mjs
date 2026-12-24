// The label that says what hit a ship: the ready screen's name of the enemy, by the wreck, in its color;
// inside the field at both edges; two labels never meet; gone before the next ship comes; above REVERTED TO
// CHECKPOINT in the panel, where it stays when the panel is full; and every way a ship is lost says who.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { loadBB } from './load.mjs';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const BB = loadBB();
const GAME_JS = readFileSync(join(DIR, 'game.js'), 'utf8');
const IDLE = { x: 0, fire: false };

function loadNotes() {
  const context = vm.createContext({ Math });
  context.globalThis = context;
  vm.runInContext(readFileSync(join(DIR, 'notes.js'), 'utf8'), context, { filename: 'notes.js' });
  return context.BugBash.NOTES;
}
const NOTES = loadNotes();
const { LABEL } = NOTES;

function arena(players) {
  const game = BB.createGame({ players, rng: BB.seeded(1) });
  game.phase = 'play';
  game.waveIndex = game.waves.length;
  game.spawnQueue = [];
  game.diveTimer = -1e9;
  return game;
}

function addEnemy(game, kind, fields) {
  const enemy = {
    id: game.nextId++, kind, hp: BB.KINDS[kind].hp, row: 0, column: 4, wave: 1, x: 160, y: 60, angle: -90, state: 'form',
    path: [[0, 0]], pi: 0, t: 0, vx: 0, vy: 0, leader: null, escorts: [], escortsShot: 0, shotsLeft: 0, shotTimer: 0, targetX: 160,
    beam: null, side: 1, ...fields,
  };
  game.enemies.push(enemy);
  return enemy;
}

const steps = (game, n) => { const all = []; for (let i = 0; i < n; i++) all.push(...BB.step(game, game.ships.map(() => IDLE))); return all; };

test('the label uses the ready screen\'s name and color for each kind', () => {
  const ready = GAME_JS.match(/const rows = (\[\['boss'[^\n]+\]);/);
  assert.ok(ready, 'the ready screen lists the enemies');
  const rows = JSON.parse(ready[1].replace(/'/g, '"'));
  for (const [kind, name, , color] of rows) {
    assert.equal(NOTES.NAMES[kind].name, name);
    assert.equal(NOTES.NAMES[kind].color, color);
    const label = NOTES.placeLabel([], kind, 160, BB.FIELD);
    assert.equal(label.text, name);
    assert.equal(label.color, color);
  }
});

test('every way to lose a ship tells game.js who did it, and game.js says it', () => {
  const cases = [];
  for (const kind of ['bug', 'moth', 'boss']) {
    // A shot.
    let game = arena([true, false]);
    game.enemyShots.push({ x: game.ships[0].x, y: BB.SHIP.y - 10, vx: 0, vy: 120, kind });
    cases.push([kind, 'shot', steps(game, 20).find((e) => e.type === 'shipLost')]);
    // A crash.
    game = arena([true, false]);
    addEnemy(game, kind, { x: game.ships[0].x, y: BB.SHIP.y, state: 'dive' });
    cases.push([kind, 'crash', steps(game, 1).find((e) => e.type === 'shipLost')]);
    // Half of a dual fighter.
    game = arena([true, false]);
    Object.assign(game.ships[0], { dual: true, partner: 0, partnerSide: 1 });
    game.enemyShots.push({ x: game.ships[0].x - BB.SHIP.width / 2, y: BB.SHIP.y - 10, vx: 0, vy: 120, kind });
    cases.push([kind, 'shot', steps(game, 20).find((e) => e.type === 'halfLost')]);
    // The last ship.
    game = arena([true, false]);
    game.ships[0].reserve = 0;
    game.enemyShots.push({ x: game.ships[0].x, y: BB.SHIP.y - 10, vx: 0, vy: 120, kind });
    const last = steps(game, 20);
    assert.ok(last.some((e) => e.type === 'playerOut'));
    cases.push([kind, 'shot', last.find((e) => e.type === 'shipLost')]);
  }
  for (const [kind, cause, event] of cases) {
    assert.ok(event, `${kind} ${cause}`);
    assert.equal(event.by, kind);
    assert.equal(event.cause, cause);
  }
  // game.js says the cause for a hit, a lost half and a capture (by a hallucination: only its beam takes a ship).
  assert.match(GAME_JS, /type === 'shipLost' && event\.why === 'hit'\) \{[\s\S]*?sayCause\(event\.player, attacker\(event\), event\.x\);/);
  assert.match(GAME_JS, /type === 'halfLost'\) \{[\s\S]*?sayCause\(event\.player, attacker\(event\), event\.x\);/);
  assert.match(GAME_JS, /type === 'captured'\) \{[\s\S]*?sayCause\(event\.player, 'boss', event\.x, 'BY'\);/);
});

test('the label stays inside the field at both edges', () => {
  for (const kind of ['bug', 'moth', 'boss']) {
    for (const [x, tag] of [BB.FIELD.left, BB.FIELD.left + 7, BB.FIELD.center, BB.FIELD.right - 7, BB.FIELD.right].flatMap((x) => [[x, ''], [x, 'P2']])) {
      const label = NOTES.placeLabel([], kind, x, BB.FIELD, tag);
      assert.ok(label.left >= BB.FIELD.left + LABEL.margin, `${kind} at ${x}: left ${label.left}`);
      assert.ok(label.right <= BB.FIELD.right - 1 - LABEL.margin, `${kind} at ${x}: right ${label.right}`);
    }
  }
});

test('two labels never meet, and no label covers the ships\' row', () => {
  const shipTop = BB.SHIP.y - 8;   // The ships' sprites are 17 px tall, centered on SHIP.y.
  for (const a of ['bug', 'moth', 'boss']) {
    for (const b of ['bug', 'moth', 'boss']) {
      for (const gap of [0, 14, 28, 40, 80]) {
        const first = NOTES.placeLabel([], a, 130, BB.FIELD, 'P1');
        const second = NOTES.placeLabel([first], b, 130 + gap, BB.FIELD, 'P2');
        const apart = second.row !== first.row || second.left > first.right + 1 || first.left > second.right + 1;
        assert.ok(apart, `${a} and ${b}, ${gap} px apart`);
        for (const label of [first, second]) assert.ok(label.y + LABEL.height + 1 <= shipTop, `bottom ${label.y + LABEL.height}`);
      }
    }
  }
});

test('the label is gone before the next ship comes in', () => {
  // The rules bring the next ship 2 s after a hit at the soonest; a respawn also takes the label away.
  const game = arena([true, false]);
  addEnemy(game, 'bug', { x: 100, y: 60 });   // One enemy in the formation, so the stage goes on.
  game.enemyShots.push({ x: game.ships[0].x, y: BB.SHIP.y - 10, vx: 0, vy: 120, kind: 'boss' });
  let hitAt = -1;
  let respawnAt = -1;
  for (let i = 0; i < 60 * 8 && respawnAt < 0; i++) {
    for (const e of BB.step(game, [IDLE, IDLE])) {
      if (e.type === 'shipLost') hitAt = i;
      if (e.type === 'respawn') respawnAt = i;
    }
  }
  assert.ok(hitAt >= 0 && respawnAt > hitAt);
  assert.ok(LABEL.seconds < (respawnAt - hitAt) / 60, `label ${LABEL.seconds} s, respawn after ${(respawnAt - hitAt) / 60} s`);
  assert.ok(LABEL.seconds >= 1.2, 'long enough to read');
  assert.match(GAME_JS, /type === 'respawn'\) \{[\s\S]*?labels = labels\.filter\(\(item\) => item\.player !== event\.player\);/);
});

test('in a full panel, HIT BY and the sprite stay, above REVERTED TO CHECKPOINT', () => {
  const p = NOTES.PRIORITY;
  const queue = [
    { text: 'CONTEXT LOST', priority: p.minor },
    { text: 'SUBAGENT ONLINE', priority: p.news },
    { text: 'SUBAGENT LOST', priority: p.lost },
    { text: 'CONTEXT RESTORED', priority: p.news },
    { text: 'HIT BY', priority: p.cause, icon: 'boss', height: 11 },
    { text: 'REVERTED TO CHECKPOINT', priority: p.lost },
  ];
  const shown = NOTES.layout(queue).map((item) => item.note.text);
  assert.ok(shown.includes('HIT BY'));
  const placed = NOTES.layout(queue.slice(4));
  assert.deepEqual([...placed].map((item) => item.note.text), ['HIT BY', 'REVERTED TO CHECKPOINT']);
  assert.ok(placed[1].y >= placed[0].y + 11);
  // In game.js the cause comes before REVERTED TO CHECKPOINT, so it is laid out above it.
  const hit = GAME_JS.slice(GAME_JS.indexOf("type === 'shipLost' && event.why === 'hit'"));
  assert.ok(hit.indexOf('sayCause(') < hit.indexOf("'REVERTED TO CHECKPOINT'"));
});

test('a capture fits whole: CONTEXT HIJACKED, BY and the sprite, and the tip', () => {
  const p = NOTES.PRIORITY;
  const queue = [
    { text: 'CONTEXT LOST', priority: p.minor },
    { text: 'CONTEXT HIJACKED', priority: p.capture },
    { text: 'BY', priority: p.cause, icon: 'boss', height: 11 },
    ...[...GAME_JS.matchAll(/panelNote\(player, '([^']+)'[^\n]*?priority: NOTE\.(\w+)[^\n]*\);/g)].map((m) => ({ text: m[1], priority: p[m[2]], ...(/icon: 'boss'/.test(m[0]) ? { icon: 'boss', height: 11 } : {}) })),
  ];
  const shown = [...NOTES.layout(queue)].map((item) => item.note.text);
  assert.deepEqual(shown, ['CONTEXT HIJACKED', 'BY', 'SHOOT', 'AS IT DIVES']);
  // Once CONTEXT HIJACKED and BY are gone (2 s), DO NOT HIT YOUR SHIP has room.
  const later = [...NOTES.layout(queue.filter((n) => n.text !== 'CONTEXT HIJACKED' && n.text !== 'BY'))].map((item) => item.note.text);
  assert.ok(later.includes('DO NOT HIT YOUR SHIP'), later.join(' / '));
});
