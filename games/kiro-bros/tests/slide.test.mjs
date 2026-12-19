// Tests of the slide-dash (fighter.js): shield, jump, then down.
import assert from 'node:assert/strict';
import test from 'node:test';
import { input, loadKB, run } from './load.mjs';

const KB = loadKB();
const world = () => KB.createWorld(KB.STAGES[0], [KB.ROSTER[1], KB.ROSTER[3]]);

/** Shield, jump out of it, then hold `x` and down from frame `downAt` on. Return what happened. */
function shieldJump(downAt, x = 0, down = true) {
  const w = world();
  const f = w.fighters[0];
  f.x = 160;
  run(KB, w, 10, input(KB, 0, 0, ['shield']));
  const start = f.x;
  let invincible = 0;
  let slid = false;
  for (let i = 0; i < 90; i++) {
    const hold = down && i >= downAt;
    KB.stepWorld(w, [input(KB, hold ? x : 0, hold ? 1 : 0, [], i === 0 ? ['jump'] : []), KB.neutralInput()]);
    if (f.state === 'slide') { slid = true; if (f.dodgeInv) invincible += 1; }
  }
  return { f, w, slid, invincible, dist: f.x - start };
}

test('jumping out of shield needs only the jump press', () => {
  const w = world();
  const f = w.fighters[0];
  run(KB, w, 10, input(KB, 0, 0, ['shield']));
  assert.equal(f.state, 'shield');
  KB.stepWorld(w, [input(KB, 0, 0, ['shield'], ['jump']), KB.neutralInput()]);
  assert.equal(f.state, 'jumpsquat');
});

test('without down the shield jump is a normal jump', () => {
  const r = shieldJump(0, 1, false);
  assert.ok(!r.slid);
  assert.ok(Math.abs(r.dist) < 3);
});

test('down after the shield jump slides with invincibility, with and without a direction', () => {
  for (const [downAt, x] of [[1, 1], [1, -1], [1, 0], [8, 1], [8, -1]]) {
    const r = shieldJump(downAt, x);
    assert.ok(r.slid, `no slide at ${downAt} with ${x}`);
    assert.ok(r.invincible >= 8, `${r.invincible} invincible frames`);
  }
  const forward = shieldJump(1, 1);
  const back = shieldJump(1, -1);
  const none = shieldJump(1, 0);
  assert.ok(forward.dist > 12 && back.dist < -12, `${forward.dist} ${back.dist}`);
  assert.ok(none.dist > 12, `${none.dist}`);
});

test('a late down press is only a jump, and a slide cannot be chained', () => {
  assert.ok(!shieldJump(30, 1).slid);
  const w = world();
  const f = w.fighters[0];
  run(KB, w, 10, input(KB, 0, 0, ['shield']));
  KB.stepWorld(w, [input(KB, 1, 1, ['shield'], ['jump']), KB.neutralInput()]);
  run(KB, w, 33, input(KB, 1, 1));
  assert.ok(f.slideCd > 0);
  run(KB, w, 1, input(KB, 0, 0, ['shield']));
  let again = 0;
  for (let i = 0; i < 14; i++) {
    KB.stepWorld(w, [input(KB, 1, 1, i === 0 ? ['shield'] : [], i === 2 ? ['jump'] : []), KB.neutralInput()]);
    if (f.state === 'slide') again += 1;
  }
  assert.equal(again, 0);
});
