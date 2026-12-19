// draw.test.mjs: the drawing tools of kit.js that the games share: sprites with x and y scale, pops, the lobby plate.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

/** Load the whole kit with a small fake page; return { Kit, rects }. */
function kitWithCanvas() {
  const rects = [];
  const ctx = { fillStyle: '', fillRect: (x, y, w, h) => rects.push([ctx.fillStyle, x, y, w, h]), save() {}, restore() {}, setTransform() {}, globalAlpha: 1 };
  const { Kit } = load(['kit-audio.js', 'kit-feel.js', 'kit-keys.js', 'kit.js'], {
    navigator: {}, addEventListener() {}, performance: { now: () => 0 }, requestAnimationFrame() {},
  });
  return { Kit, ctx, rects };
}

test('a sprite with x and y scale covers whole pixels with no gaps', () => {
  const { Kit, ctx, rects } = kitWithCanvas();
  Kit.sprite(ctx, ['##', '##'], { '#': 'red' }, 10, 20, [2.6, 1.5]);
  const xs = rects.map(([, x, , w]) => [x, x + w]);
  assert.deepEqual(xs, [[10, 13], [13, 15], [10, 13], [13, 15]], 'columns meet: 3 + 2 pixels for 2 x 2.6');
  const ys = rects.map(([, , y, , h]) => [y, y + h]);
  assert.deepEqual(ys, [[20, 22], [20, 22], [22, 23], [22, 23]], 'rows meet: 2 + 1 pixels for 2 x 1.5');
});

test('a sprite with one scale draws as before', () => {
  const { Kit, ctx, rects } = kitWithCanvas();
  Kit.sprite(ctx, ['#.', '.#'], { '#': 'red' }, 0, 0, 2, true);
  assert.deepEqual(rects.map(([, x, y, w, h]) => [x, y, w, h]), [[2, 0, 2, 2], [0, 2, 2, 2]]);
});

test('a pop can be large, and the lobby draws its own dark plate first', () => {
  const { Kit, ctx, rects } = kitWithCanvas();
  const fx = Kit.effects();
  fx.pop('GO', 160, 50, '#fff', { scale: 2 });
  fx.draw(ctx);
  const glyph = rects.filter(([color]) => color === '#fff');
  assert.ok(glyph.every(([, , , w, h]) => w === 2 && h === 2), 'each pixel of the word is 2 x 2');
  rects.length = 0;
  Kit.drawLobby(ctx, Kit.lobby(2), 100);
  const [color, x, y, w, h] = rects[0];
  assert.match(color, /rgb\(6 6 18/);
  assert.deepEqual([x, y, w, h], [84, 97, 152, 66]);
});
