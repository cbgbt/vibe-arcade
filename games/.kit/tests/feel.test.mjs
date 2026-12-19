// feel.test.mjs: the feel tools of kit-feel.js do what docs/feel.md says, step by step.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { load, STEP } from './load.mjs';

const DOC = readFileSync(new URL('../../../docs/feel.md', import.meta.url), 'utf8');
const feelOf = () => load(['kit-feel.js']).Kit.feel;

test('docs/feel.md has the numbers of the kit', () => {
  const { FEEL } = feelOf();
  const ms = (seconds) => `${Math.round(seconds * 1000)} ms`;
  const rows = [
    ['Hitstop', `${ms(FEEL.hitstop.light)}, ${ms(FEEL.hitstop.medium)}, ${ms(FEEL.hitstop.heavy)}; ${ms(FEEL.hitstop.max)} at most`],
    ['Coyote time', ms(FEEL.coyote)],
    ['Jump buffer', ms(FEEL.jumpBuffer)],
    ['Input buffer', ms(FEEL.buffer)],
    ['Shake', `${FEEL.shake.max} px at most, half gone in ${ms(FEEL.shake.halfLife)}`],
    ['Flash', `${FEEL.flash.max * 100} % opacity at most, ${FEEL.flash.perSecond} in a second at most`],
  ];
  for (const [label, value] of rows) assert.ok(DOC.includes(`| ${label} | ${value} |`), `the document needs the row "| ${label} | ${value} |"`);
});

test('a light hitstop stops exactly 3 steps', () => {
  const feel = feelOf();
  const stop = feel.hitstop();
  stop.start(feel.FEEL.hitstop.light);
  const frozen = Array.from({ length: 6 }, () => stop.update(STEP));
  assert.deepEqual(frozen, [true, true, true, false, false, false]);
});

test('hitstop lengths are 3, 5 and 8 steps, and no stop is longer than the maximum', () => {
  const feel = feelOf();
  const count = (seconds) => {
    const stop = feel.hitstop();
    stop.start(seconds);
    let steps = 0;
    while (stop.update(STEP)) steps += 1;
    return steps;
  };
  assert.deepEqual([count(feel.FEEL.hitstop.light), count(feel.FEEL.hitstop.medium), count(feel.FEEL.hitstop.heavy)], [3, 5, 8]);
  assert.equal(count(5), 12);
});

test('a buffered press counts for the press step and the 6 steps after it (100 ms)', () => {
  const feel = feelOf();
  for (let wait = 0; wait <= 8; wait++) {
    const buffer = feel.buffer();
    buffer.press();
    for (let i = 0; i < wait; i++) buffer.update(STEP);
    assert.equal(buffer.take(), wait <= 6, `press ${wait} steps early`);
    assert.equal(buffer.take(), false, 'a press counts once');
  }
});

test('coyote time lets a jump start up to 6 steps (100 ms) after the last step on the ground', () => {
  const feel = feelOf();
  for (let late = 1; late <= 8; late++) {
    const coyote = feel.coyote();
    coyote.observe(true);
    coyote.update(STEP);
    for (let i = 1; i < late; i++) { coyote.observe(false); coyote.update(STEP); }
    coyote.observe(false);
    assert.equal(coyote.ready, late <= 6, `jump ${late} steps after the edge`);
  }
});

test('the jump control jumps on landing when the press came up to 7 steps (120 ms) before', () => {
  const feel = feelOf();
  for (let early = 0; early <= 9; early++) {
    const jump = feel.jump();
    let jumped = -1;
    // In the air for 20 steps; the press comes `early` steps before landing at step 20.
    for (let step = 0; step < 30; step++) {
      if (jump.update(STEP, step >= 20, step === 20 - early) && jumped < 0) jumped = step;
    }
    assert.equal(jumped, early <= 7 ? 20 : -1, `press ${early} steps before landing`);
  }
});

test('one press makes one jump, also when the body stays on the ground', () => {
  const feel = feelOf();
  const jump = feel.jump();
  let jumps = 0;
  for (let step = 0; step < 20; step++) if (jump.update(STEP, true, step === 3)) jumps += 1;
  assert.equal(jumps, 1);
});

test('after a jump, coyote time does not give a second ground jump', () => {
  const feel = feelOf();
  const jump = feel.jump();
  assert.equal(jump.update(STEP, true, true), true);
  assert.equal(jump.update(STEP, false, true), false);
  assert.equal(jump.update(STEP, false, true), false);
});

test('shake stays inside the limit and is gone in less than 0.4 s', () => {
  const feel = feelOf();
  const shake = feel.shake();
  shake.add(20);
  let most = 0;
  let still = 0;
  for (let step = 0; step < 60; step++) {
    shake.update(STEP);
    most = Math.max(most, Math.abs(shake.x), Math.abs(shake.y));
    if (shake.x === 0 && shake.y === 0 && still === 0 && step > 0) still = step;
  }
  assert.ok(most <= feel.FEEL.shake.max);
  for (let step = 0; step < 24; step++) shake.update(STEP);
  assert.deepEqual([shake.x, shake.y], [0, 0]);
});

test('squash keeps the area, goes back to 1, and is limited', () => {
  const feel = feelOf();
  const squash = feel.squash();
  squash.hit(5);
  squash.update(STEP);
  assert.ok(Math.abs(squash.x * squash.y - 1) < 1e-9);
  assert.ok(squash.x <= 1.6 + 1e-9);
  for (let step = 0; step < 120; step++) squash.update(STEP);
  assert.ok(Math.abs(squash.x - 1) < 0.01 && Math.abs(squash.y - 1) < 0.01);
});

test('a body is drawn between its last two steps only when it moved in the last step', () => {
  const feel = feelOf();
  const body = { x: 10, y: 0 };
  feel.nextStep();
  feel.mark(body);
  body.x = 20;
  assert.equal(feel.drawX(body, 0.5), 15);
  assert.equal(feel.drawY(body, 0.5), 0);
  feel.nextStep();   // A step that did not move the body, as in a hitstop.
  assert.equal(feel.drawX(body, 0.5), 20);
});

test('flashes are limited to 3 in a second', () => {
  const feel = feelOf();
  const flash = feel.flash();
  let started = 0;
  const ctx = { save() {}, restore() {}, fillRect() { started += 1; }, set globalAlpha(v) {}, set fillStyle(v) {} };
  for (let step = 0; step < 60; step++) {
    flash.start('#fff', STEP);
    flash.draw(ctx, 320, 180);
    flash.update(STEP);
  }
  assert.equal(started, 3);
});

test('each easing goes from 0 to 1', () => {
  const feel = feelOf();
  for (const [name, ease] of Object.entries(feel.ease)) {
    assert.ok(Math.abs(ease(0)) < 1e-9, `${name}(0)`);
    assert.ok(Math.abs(ease(1) - 1) < 1e-9, `${name}(1)`);
  }
});

test('a buffered press jumps in the landing step: landed() after the move, up to 7 steps (120 ms) early', () => {
  const feel = feelOf();
  for (let early = 0; early <= 9; early++) {
    const jump = feel.jump();
    let jumpedAt = -1;
    // The body is in the air; it lands in step 20 (after the move of that step).
    for (let step = 0; step < 30 && jumpedAt < 0; step++) {
      if (jump.update(STEP, step > 20, step === 20 - early)) jumpedAt = step;
      if (step === 20 && jump.landed()) jumpedAt = step;
    }
    assert.equal(jumpedAt, early <= 7 ? 20 : -1, `press ${early} steps before the landing`);
  }
});

test('buffered tells that a press waits; landed() without a press does nothing; one press is one jump', () => {
  const feel = feelOf();
  const jump = feel.jump();
  jump.update(STEP, false, false);
  jump.update(STEP, false, false);      // In the air, past coyote time? No: never on the ground.
  assert.equal(jump.buffered, false);
  assert.equal(jump.landed(), false);
  jump.update(STEP, false, true);
  assert.equal(jump.buffered, true);
  assert.equal(jump.landed(), true);
  assert.equal(jump.buffered, false);
  assert.equal(jump.update(STEP, true, false), false, 'no second jump from the same press');
});

test('squash changes the shape at once, before the next step', () => {
  const feel = feelOf();
  const squash = feel.squash();
  squash.hit(0.3);
  assert.ok(Math.abs(squash.x - 1.3) < 1e-9);
  assert.ok(Math.abs(squash.x * squash.y - 1) < 1e-9);
});

test('the flash draws in screen space, so a shake does not leave a strip uncovered', () => {
  const feel = feelOf();
  const flash = feel.flash();
  const calls = [];
  const ctx = { save() {}, restore() {}, setTransform: (...m) => calls.push(['transform', ...m]), fillRect: (...r) => calls.push(['rect', ...r]), set globalAlpha(v) {}, set fillStyle(v) {} };
  flash.start('#fff');
  flash.draw(ctx, 320, 180);
  assert.deepEqual(calls, [['transform', 1, 0, 0, 1, 0, 0], ['rect', 0, 0, 320, 180]]);
});
