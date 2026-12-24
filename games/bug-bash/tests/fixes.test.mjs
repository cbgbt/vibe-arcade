// The four defects of the independent test of 1c6c329 (TEST-REPORT.md), each with a test that fails there:
// 1. the rescue tip lost its last line in a full panel; 2. the last ship lost while a sprint was cleared
// started the next sprint; 3. a player whose last ship was captured was told to get it back; 4. the longest
// panel words touched the panel's edges.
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
const GAME_JS = readFileSync(join(DIR, 'game.js'), 'utf8');

function loadNotes() {
  const context = vm.createContext({ Math });
  context.globalThis = context;
  vm.runInContext(readFileSync(join(DIR, 'notes.js'), 'utf8'), context, { filename: 'notes.js' });
  return context.BugBash.NOTES;
}

/** Every panel note in game.js: [text, priority name]. */
function panelNotes() {
  return [...GAME_JS.matchAll(/panelNote\([^,]+, '([^']+)', [^,]+, \{([^}]*)\}\)/g)].map((m) => [m[1], (m[2].match(/priority: NOTE\.(\w+)/) || [])[1]]);
}

/** A game in play with no waves left and no dives of its own; the test puts in the enemies. */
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

function run(game, seconds) {
  const events = [];
  for (let i = 0; i < seconds * 60 && game.phase !== 'over'; i++) events.push(...BB.step(game, game.ships.map(() => IDLE)));
  return events;
}

test('1. a full panel keeps CONTEXT HIJACKED and the whole tip; older, less important notes give way', () => {
  const NOTES = loadNotes();
  const notes = panelNotes();
  const priority = Object.fromEntries(notes.map(([text, p]) => [text, NOTES.PRIORITY[p] ?? 0]));
  const capture = notes.filter(([, p]) => p === 'capture').map(([text]) => text);
  assert.ok(capture.includes('CONTEXT HIJACKED') && capture.includes('SHOOT') && capture.includes('AS IT DIVES'), capture.join(' / '));
  // The tester's case: CONTEXT LOST in the panel, then a capture; and the worst case, every other note first.
  for (const before of [['CONTEXT LOST'], notes.map(([text]) => text).filter((text) => !capture.includes(text))]) {
    const queue = [...before, ...capture].map((text) => ({ text, priority: priority[text] }));
    const shown = NOTES.layout(queue).map((item) => item.note.text);
    for (const text of capture) assert.ok(shown.includes(text), `${text} is shown after ${before.join(', ')}`);
    for (const item of NOTES.layout(queue)) assert.ok(item.y + item.lines.length * NOTES.PANEL.line - 1 <= NOTES.PANEL.bottom);
  }
});

test('2. the last ship lost while a sprint is being cleared: no next sprint, and the game ends on that sprint', () => {
  const game = arena([true, false]);
  game.ships[0].reserve = 0;
  addEnemy(game, 'moth', { x: game.ships[0].x, y: BB.SHIP.y, state: 'dive' });   // The last enemy crashes into the last ship.
  const events = run(game, 6);
  assert.ok(events.some((e) => e.type === 'clear'));
  assert.ok(events.some((e) => e.type === 'playerOut'));
  assert.equal(events.filter((e) => e.type === 'stage').length, 0);
  assert.ok(events.some((e) => e.type === 'gameOver'));
  assert.equal(game.stage, 1);
});

// A guard, not a defect: this passes on 1c6c329 too, and must still pass.
test('2. with the other player still in, the next sprint starts as before', () => {
  const game = arena([true, true]);
  game.ships[0].reserve = 0;
  addEnemy(game, 'moth', { x: game.ships[0].x, y: BB.SHIP.y, state: 'dive' });
  const events = run(game, 4);
  assert.ok(events.some((e) => e.type === 'playerOut' && e.player === 0));
  assert.ok(events.some((e) => e.type === 'stage' && e.stage === 2));
  assert.equal(game.stage, 2);
});

test('3. a last ship taken by the beam: the capture says so, and game.js shows no tip for it', () => {
  for (const reserve of [0, 2]) {
    const game = arena([true, true]);
    const ship = game.ships[0];
    ship.reserve = reserve;
    addEnemy(game, 'boss', { x: ship.x, y: 90, state: 'beam', beam: { t: BB.BEAM.grow + 0.1, caught: null } });
    const events = run(game, 1);
    const captured = events.find((e) => e.type === 'captured');
    assert.ok(captured, 'the beam took the ship');
    assert.equal(captured.out, reserve === 0);
  }
  // game.js adds CONTEXT HIJACKED and the tip only when the capture was not the player's last ship.
  assert.match(GAME_JS, /if \(!event\.out\) panelNote\(event\.player, 'CONTEXT HIJACKED'/);
  assert.match(GAME_JS, /if \(!event\.out\) captureTip\(event\.player\);/);
  assert.doesNotMatch(GAME_JS, /\n\s+captureTip\(event\.player\);/);
});

test('4. no panel word comes within 2 px of either edge of its panel, and the words stay', () => {
  const NOTES = loadNotes();
  const texts = panelNotes().map(([text]) => text);
  assert.ok(texts.includes('REVERTED TO CHECKPOINT'));
  // game.js lays the panel notes out with notes.js, and draws each line at the panel's middle.
  assert.match(GAME_JS, /NOTES\.layout\(items\)/);
  assert.match(GAME_JS, /left \+ NOTES\.PANEL\.width \/ 2/);
  for (const text of texts) {
    const lines = NOTES.lines(text);
    assert.equal(lines.join(' ').replace(/- /g, '').replace(/-$/, ''), text.replace(/-/g, ''), `${text} keeps its words`);
    for (const line of lines) {
      // Kit.text centers at the panel's middle: its left edge is middle - round(width / 2).
      const w = NOTES.width(line);
      const left = NOTES.PANEL.width / 2 - Math.round(w / 2);
      const right = left + w - 1;
      assert.ok(left >= NOTES.PANEL.margin, `${line}: ${left} px from the left edge`);
      assert.ok(NOTES.PANEL.width - 1 - right >= NOTES.PANEL.margin, `${line}: ${NOTES.PANEL.width - 1 - right} px from the right edge`);
    }
  }
});
