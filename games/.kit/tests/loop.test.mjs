// loop.test.mjs: the fixed-step loop and the input of kit.js at display rates of 60, 120 and 50 Hz.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load, STEP } from './load.mjs';

/**
 * Load the kit with a fake page: frames come when the test calls frame(ms),
 * and keys when it calls key(type, code). `pads` is what getGamepads() returns.
 */
function fakePage() {
  const listeners = {};
  let callback = null;
  const pads = [null, null, null, null];
  const sandbox = load(['kit-audio.js', 'kit-feel.js', 'arcade-keys.js', 'kit.js'], {
    navigator: { getGamepads: () => pads },
    addEventListener: (type, handler) => { listeners[type] = handler; },
    requestAnimationFrame: (next) => { callback = next; },
  });
  const steps = [];
  const alphas = [];
  sandbox.Kit.run(
    () => steps.push({ pressed: sandbox.Kit.inputs[0].mainPressed, held: sandbox.Kit.inputs[0].main }),
    (alpha) => alphas.push(alpha));
  return {
    Kit: sandbox.Kit,
    keys: sandbox.ArcadeKeys,
    pads,
    steps,
    alphas,
    /** Show one frame at time `ms`; return the number of steps it ran. */
    frame(ms) {
      const before = steps.length;
      callback(ms);
      return steps.length - before;
    },
    key(type, code) {
      listeners[type]({ type, code, repeat: false, preventDefault() {} });
    },
  };
}

/** Return the steps of each frame for frame times `times` (ms). */
function stepsPerFrame(page, times) {
  return times.map((ms) => page.frame(ms));
}

test('a 60 Hz display with jitter gets exactly one step in each frame', () => {
  const page = fakePage();
  const times = [];
  for (let i = 0; i < 600; i++) times.push(1000 + i * (1000 / 60) + ((i * 7919) % 11 - 5) * 0.15);
  const counts = stepsPerFrame(page, times);
  assert.deepEqual([...new Set(counts.slice(1))], [1]);
});

test('a 59.94 Hz display also gets one step in each frame', () => {
  const page = fakePage();
  const counts = stepsPerFrame(page, Array.from({ length: 600 }, (_, i) => 1000 + i * (1000 / 59.94)));
  assert.deepEqual([...new Set(counts.slice(1))], [1]);
});

test('a 120 Hz display runs one step every two frames, and alpha goes between', () => {
  const page = fakePage();
  const counts = stepsPerFrame(page, Array.from({ length: 240 }, (_, i) => 1000 + i * (1000 / 120)));
  const total = counts.slice(1).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - 119.5) <= 1, `${total} steps in 1 s`);
  assert.ok(counts.every((n) => n <= 1));
  assert.ok(page.alphas.some((a) => a > 0.3 && a < 0.7));
});

test('a 50 Hz display runs 60 steps a second', () => {
  const page = fakePage();
  const counts = stepsPerFrame(page, Array.from({ length: 101 }, (_, i) => 1000 + i * 20));
  const total = counts.slice(1).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - 120) <= 1, `${total} steps in 2 s`);
});

test('a long stall runs at most 5 steps, then the game goes on at the normal rate', () => {
  const page = fakePage();
  page.frame(1000);
  assert.equal(page.frame(1000 + 2000), 5);
  assert.equal(page.frame(3000 + 1000 / 60), 1);
});

test('a key pressed and released between two steps still shows as one press', () => {
  const page = fakePage();
  page.frame(1000);
  page.frame(1000 + 1000 / 60);
  page.key('keydown', 'Space');
  page.key('keyup', 'Space');
  page.frame(1000 + 2000 / 60);
  page.frame(1000 + 3000 / 60);
  const presses = page.steps.filter((step) => step.pressed).length;
  assert.equal(presses, 1);
  assert.equal(page.steps.at(-2).pressed, true);
  assert.equal(page.steps.at(-2).held, false);
});

test('a press in a frame without a step (120 Hz) shows in the next step, once', () => {
  const page = fakePage();
  page.frame(1000);
  page.frame(1000 + 1000 / 60);   // One step.
  page.key('keydown', 'Space');
  assert.equal(page.frame(1000 + 1000 / 60 + 1000 / 120), 0);   // A frame with no step.
  page.key('keyup', 'Space');
  page.frame(1000 + 2000 / 60);
  page.frame(1000 + 3000 / 60);
  assert.equal(page.steps.filter((step) => step.pressed).length, 1);
});

test('a gamepad button that is held shows as pressed in one step only', () => {
  const page = fakePage();
  const pad = { buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0] };
  page.pads[0] = pad;
  page.frame(1000);
  pad.buttons[0] = { pressed: true };
  for (let i = 1; i <= 5; i++) page.frame(1000 + (i * 1000) / 60);
  assert.deepEqual(page.steps.map((s) => s.pressed), [false, true, false, false, false, false]);
  assert.ok(page.steps.slice(1).every((s) => s.held));
});

for (const [player, first, alias] of [[1, 'KeyJ', 'Space'], [2, 'Numpad1', 'Enter']]) {
  test(`P${player}: overlapping main-button keys count as one press`, () => {
    const page = fakePage();
    const input = page.Kit.inputs[player - 1];
    let time = 0;
    function expectStep(held, pressed) {
      page.frame(time += STEP * 1000);
      assert.equal(input.main, held, 'main button held');
      assert.equal(input.mainPressed, pressed, 'new main-button press');
    }
    page.key('keydown', first);
    expectStep(true, true);
    page.key('keydown', alias);
    expectStep(true, false);
    page.key('keyup', first);
    expectStep(true, false);
    page.key('keyup', alias);
    // A full release and a short tap can both happen before the next step.
    page.key('keydown', first);
    page.key('keyup', first);
    expectStep(false, true);
    expectStep(false, false);
  });
}

test('a keyboard press does not retrigger a held gamepad button', () => {
  const page = fakePage();
  const button = { pressed: true };
  page.pads[0] = { buttons: [button], axes: [0, 0] };
  page.frame(0);
  page.key('keydown', 'KeyJ');
  page.frame(STEP * 1000);
  button.pressed = false;
  page.frame(2 * STEP * 1000);
  page.key('keyup', 'KeyJ');
  page.frame(3 * STEP * 1000);
  assert.deepEqual(page.steps, [
    { pressed: true, held: true }, { pressed: false, held: true },
    { pressed: false, held: true }, { pressed: false, held: false },
  ]);
});

test('the digit keys are the buttons of Player 1', () => {
  const page = fakePage();
  page.frame(1000);
  page.key('keydown', 'Digit4');
  page.frame(1000 + 1000 / 60);
  assert.equal(page.Kit.inputs[0].pressed[4], true);
  assert.equal(page.Kit.inputs[0].buttons[4], true);
});

test('both keyboard layouts drive the matching panel positions independently', () => {
  const page = fakePage();
  let time = 1000;
  page.frame(time);
  const frame = () => page.frame(time += 1000 / 60);
  const [p1, p2] = page.Kit.inputs;
  for (const [left, right, index] of [
    ['KeyW', 'ArrowUp', 12], ['KeyA', 'ArrowLeft', 14], ['KeyS', 'ArrowDown', 13], ['KeyD', 'ArrowRight', 15],
    ['KeyU', 'Numpad4', 2], ['KeyI', 'Numpad5', 3], ['KeyO', 'Numpad6', 4],
    ['KeyJ', 'Numpad1', 0], ['KeyK', 'Numpad2', 1], ['KeyL', 'Numpad3', 5], ['KeyJ', 'Enter', 0],
  ]) {
    page.key('keydown', left);
    frame();
    assert.ok(p1.pressed[index] && !p2.buttons[index], left);
    page.key('keydown', right);
    frame();
    assert.ok(p1.buttons[index] && !p1.pressed[index] && p2.pressed[index], right);
    page.key('keyup', left);
    frame();
    assert.ok(p2.buttons[index] && !p1.buttons[index], left);
    page.key('keyup', right);
    frame();
    assert.ok(!p1.buttons[index] && !p2.buttons[index]);
  }
});

test('only new mapped input switches hints; both players keep their cabinet controls', () => {
  const page = fakePage();
  const { keys } = page;
  const pad = { buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0] };
  page.pads[1] = pad;
  let time = 1000;
  const frame = () => page.frame(time += 1000 / 60);
  frame();
  assert.equal(keys.player, 0);
  page.key('keydown', 'Tab');
  assert.equal(keys.player, 0);
  page.key('keydown', 'KeyA');
  frame();
  assert.equal(keys.player, 1);
  assert.equal(page.Kit.inputs[0].x, -1);
  pad.axes[0] = 1;
  frame();
  assert.equal(keys.player, 0);
  assert.equal(page.Kit.inputs[1].x, 1);
  page.key('keydown', 'Enter');
  frame();
  assert.equal(keys.player, 2, 'a held stick does not take back the hints');
  assert.ok(page.Kit.inputs[1].main && !page.Kit.inputs[0].main);
  pad.buttons[2].pressed = true;
  frame();
  assert.equal(keys.player, 0);
  assert.ok(page.Kit.inputs[1].pressed[2] && !page.Kit.inputs[0].buttons[2]);
  assert.equal(page.Kit.inputs[0].x, -1, 'P1 keyboard stays active alongside the P2 pad');
});

test('a held gamepad does not take back keyboard hints when a game opens', () => {
  const menuDocument = { documentElement: { dataset: {} } };
  const { ArcadeKeys: menu } = load(['arcade-keys.js'], { document: menuDocument });
  menuDocument.defaultView = { ArcadeKeys: menu };
  const pad = { buttons: [{ pressed: true }], axes: [0, 0] };
  menu.observePads([pad]);
  menu.useKeyboard(1);
  const { ArcadeKeys: game } = load(['arcade-keys.js'], { frameElement: { ownerDocument: menuDocument } });
  game.observePads([pad]);
  assert.equal(game.player, 1);
  game.useKeyboard(2);
  menu.observePads([pad]);
  assert.equal(menu.player, 2);
  pad.axes[0] = -1;
  menu.observePads([pad]);
  assert.equal(game.player, 0);
});
