// Tests of the wavedash (fighter.js): a downward air dodge that touches the ground keeps its sideways speed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { input, loadKB } from './load.mjs';

const KB = loadKB();
const world = () => KB.createWorld(KB.STAGES[0], [KB.ROSTER[1], KB.ROSTER[3]]);
const none = () => KB.neutralInput();

/** Jump, wait `gap` frames, then air dodge toward (x, y) and play it out. */
function wavedash(x, y, gap = 0) {
  const w = world();
  const f = w.fighters[0];
  KB.stepWorld(w, [input(KB, 0, 0, ['jump'], ['jump']), none()]);
  while (f.state === 'jumpsquat') KB.stepWorld(w, [input(KB, 0, 0), none()]);
  for (let i = 0; i < gap; i++) KB.stepWorld(w, [input(KB, 0, 0), none()]);
  const start = f.x;
  KB.stepWorld(w, [input(KB, x, y, ['shield'], ['shield']), none()]);
  const states = new Set();
  for (let i = 0; i < 80; i++) {
    KB.stepWorld(w, [input(KB, x, y), none()]);
    states.add(f.state);
    if (f.state === 'idle' && f.grounded) break;
  }
  return { f, w, dist: f.x - start, states };
}

test('jump then a diagonal-down air dodge slides far, either way, with no shield held first', () => {
  const plain = wavedash(0, 0, 40);
  const right = wavedash(1, 1);
  const left = wavedash(-1, 1);
  assert.ok(right.states.has('wavedash') && left.states.has('wavedash'));
  assert.ok(right.dist > 18 && right.dist < 45, `${right.dist}`);
  assert.ok(left.dist < -18 && left.dist > -45, `${left.dist}`);
  assert.ok(Math.abs(right.dist) > 3 * Math.abs(plain.dist) + 10, `${right.dist} vs ${plain.dist}`);
});

test('straight down barely moves', () => {
  const r = wavedash(0, 1);
  assert.ok(r.states.has('wavedash'));
  assert.ok(Math.abs(r.dist) < 3, `${r.dist}`);
});

test('a sideways air dodge does not wavedash', () => {
  assert.ok(!wavedash(1, 0, 30).states.has('wavedash'));
});

test('the fighter can act out of the slide', () => {
  const { w, f } = wavedash(1, 1);
  f.state = 'wavedash';
  f.t = 0;
  f.grounded = true;
  for (let i = 0; i < 5; i++) KB.stepWorld(w, [input(KB, 0, 0), none()]);
  KB.stepWorld(w, [input(KB, 0, 0, ['jump'], ['jump']), none()]);
  assert.equal(f.state, 'jumpsquat');
});

test('wavelanding on a platform slides on it', () => {
  const w = world();
  const p = w.stage.platforms[0];
  const f = w.fighters[0];
  f.x = p.x0 + 8;
  f.y = p.y - 24;
  f.grounded = false;
  f.vy = 0;
  f.state = 'air';
  KB.stepWorld(w, [input(KB, 1, 1, ['shield'], ['shield']), none()]);
  const start = f.x;
  let wave = false;
  for (let i = 0; i < 60; i++) {
    KB.stepWorld(w, [input(KB, 1, 1), none()]);
    if (f.state === 'wavedash') { wave = true; assert.equal(f.plat, p); }
  }
  assert.ok(wave);
  assert.ok(f.x - start > 12, `${f.x - start}`);
});
