// The fire hint that stays (game.js drawKeyStrip) and the ship art of Player 2 (Kiro in black): the hint fits
// the bottom of a side panel, under HI and SPRINT and under every panel note, and the ships keep their size.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const context = vm.createContext({ Math });
context.globalThis = context;
for (const file of ['notes.js', 'controls.js', 'sprites.js']) vm.runInContext(readFileSync(join(DIR, file), 'utf8'), context, { filename: file });
const { NOTES, controls: C, ART } = context.BugBash;
const GAME_JS = readFileSync(join(DIR, 'game.js'), 'utf8');
const width = (text) => text.length * NOTES.PANEL.advance - 1;   // The kit's font: 5 px and a space.
const keyWidth = (label) => width(label) + 2 * (label.length > 1 ? 1 : 2) + 2;   // game.js smallKey and its gap.

test('each player\'s fire key and FIRE fit its side panel on one line, and the solo move keys and MOVE', () => {
  for (const who of ['solo', 0, 1]) assert.ok(keyWidth(C.keysOf(who).fire) + width('FIRE') <= NOTES.PANEL.width - 2, `fire of ${who}`);
  const move = C.keysOf('solo').move.reduce((sum, key) => sum + keyWidth(key), 0) + width('MOVE');
  assert.ok(move <= NOTES.PANEL.width - 2, 'solo move keys');
});

test('the hint sits under HI and SPRINT and every panel note, inside the screen, and only in play', () => {
  const y = Number(GAME_JS.match(/function drawKeyStrip\(\) \{[\s\S]*?const y = (\d+);/)[1]);
  assert.ok(y + 9 <= 180, 'the key caps end inside the 180 px screen');
  assert.ok(y >= 150 + 14 + 2, 'under the solo SPRINT number (row 150, scale 2) and the HI number');
  assert.ok(y - 13 > NOTES.PANEL.bottom, 'the solo move row is under the lowest panel note');
  assert.ok(y - 10 >= 150 + 7 + 1, "P1's move row in a 2-player game is under HI's number (row 150, scale 1)");
  // Every player, every row: move keys and MOVE above, fire key and FIRE below, each at least 2 px from the
  // screen edge (a row centered in a 60 px panel that is at most 56 px wide).
  for (const who of ['solo', 0, 1]) {
    const keys = C.keysOf(who);
    assert.ok(keyWidth(keys.fire) + width('FIRE') <= NOTES.PANEL.width - 4, `fire row of ${who}`);
    assert.ok(keys.move.reduce((sum, key) => sum + keyWidth(key), 0) + width('MOVE') <= NOTES.PANEL.width - 4, `move row of ${who}`);
  }
  assert.match(GAME_JS, /String\(game\.stage\), stageSide \+ 30, 150, \{ color: ACCENT, align: 'center', scale: playing\.length > 1 \? 1 : 2 \}/,
    "SPRINT's number is small in a 2-player game, so P2's MOVE row fits under it");
  assert.match(GAME_JS, /row\(left, y, \[keys\.fire\], 'FIRE', color\);\n    row\(left, solo \? y - 13 : y - 10, keys\.move, 'MOVE', color\);/, 'one layout for both players');
  assert.match(GAME_JS, /function drawKeyStrip\(\) \{\n  if \(mode !== 'play' \|\| Kit\.attract\) return;/, 'hidden in the demo');
  assert.match(GAME_JS, /drawHud\(\);\n    drawKeyStrip\(\);/);
  assert.match(GAME_JS, /if \(!onKeyboard\(\)\) \{\n      hintLine\(left \+ width \/ 2, y \+ 4, \[\{ map:/, 'a gamepad shows the panel map');
});

test('the fire key comes back beside a ship that has not fired for a while in a running sprint', () => {
  assert.match(GAME_JS, /idleFire\[i\] = input\.fire \|\| game\.phase !== 'play' \? 0 : idleFire\[i\] \+ dt;/);
  assert.match(GAME_JS, /const idle = idleFire\[i\] > IDLE_FIRE_SECONDS/);
});

test('Player 2 is Kiro in black, the size of Ghosty, and there are half-size subagent ghosts', () => {
  const [p1, p2] = ART.SHIPS;
  for (const ship of [p1, p2]) {
    assert.equal(ship.rows.length, 17);
    for (const row of ship.rows) assert.equal(row.length, 14);
  }
  assert.equal(p2.name, 'KIRO');
  assert.equal(p2.palette.B, '#1d1930', 'a black body (a touch lighter than the field)');
  assert.ok(p2.rows.join('').includes('E'), 'eyes');
  assert.ok(!/[TVDH]/.test(p2.rows.join('')), 'none of the old Hook letters');
  for (const letter of new Set(p2.rows.join('').replace(/\./g, ''))) assert.ok(ART.HIJACKED[letter], `hijacked color for ${letter}`);
  assert.equal(ART.SUBAGENTS.length, 2);
  for (const sub of ART.SUBAGENTS) {
    assert.equal(sub.rows.length, 8);
    for (const row of sub.rows) assert.equal(row.length, 7);
  }
});
