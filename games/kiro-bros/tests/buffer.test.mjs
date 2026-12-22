// Tests of the up-to-jump rule (input.js) and the input buffer (fighter.js).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';
import { input, loadKB, run } from './load.mjs';

const KB = loadKB();
const world = () => KB.createWorld(KB.STAGES[0], [KB.ROSTER[0], KB.ROSTER[3]]);
const idle = () => KB.neutralInput();
const press = (name) => input(KB, 0, 0, [], [name]);

/** Put fighter 0 in landing lag for `lag` frames. */
const inLandlag = (w, lag = 8) => {
  const f = w.fighters[0];
  f.state = 'landlag';
  f.t = 0;
  f.lag = lag;
  return f;
};

/** Load input.js against a fake Kit that is fed the way kit.js feeds it. */
function loadInput() {
  const kit = { inputs: [0, 1].map(() => ({ x: 0, y: 0, buttons: Array(18).fill(false), pressed: Array(18).fill(false) })) };
  const context = vm.createContext({ KB: { neutralInput: KB.neutralInput }, Kit: kit, addEventListener() {} });
  context.globalThis = context;
  vm.runInContext(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'input.js'), 'utf8'), context);
  return (player, { y = 0, pressed = [] } = {}) => {
    const k = kit.inputs[player];
    k.y = y;
    k.buttons.fill(false);
    k.pressed.fill(false);
    pressed.forEach((b) => { k.pressed[b] = true; k.buttons[b] = true; });
    const out = context.KB.input.read(player);
    return { jump: out.pressed.jump, held: out.held.jump, attack: out.pressed.attack };
  };
}

test('stick up jumps once on a fresh press for both players, holding does not repeat', () => {
  for (const player of [0, 1]) {
    const step = loadInput();
    assert.equal(step(player, { y: 0 }).jump, false);
    assert.deepEqual(step(player, { y: -1 }), { jump: true, held: true, attack: false });
    assert.equal(step(player, { y: -1 }).jump, false);
    assert.equal(step(player, { y: -1 }).held, true);
    assert.equal(step(player, { y: 0 }).held, false);
    assert.equal(step(player, { y: -1 }).jump, true);
  }
});

test('up pressed on the same step as attack aims instead of jumping; up held before an attack does not jump', () => {
  const step = loadInput();
  assert.deepEqual(step(0, { y: -1, pressed: [0] }), { jump: false, held: false, attack: true });
  step(0, { y: 0 });
  step(0, { y: -1 });
  assert.equal(step(0, { y: -1, pressed: [0] }).jump, false);
});

test('a stick up press makes the fighter jump in the world', () => {
  const step = loadInput();
  const w = world();
  const f = w.fighters[0];
  const states = [];
  for (let i = 0; i < 12; i++) {
    const y = i >= 1 ? -1 : 0;
    const out = step(0, { y });
    const inp = idle();
    inp.y = y;
    inp.pressed.jump = out.jump;
    inp.held.jump = out.held;
    KB.stepWorld(w, [inp, idle()]);
    states.push(f.state);
  }
  assert.ok(states.includes('jumpsquat'), states.join());
  assert.equal(f.state, 'air');
  assert.ok(f.vy < 0);
});

test('a jump pressed during landing lag fires on the first actionable frame', () => {
  const w = world();
  const f = inLandlag(w, 8);
  run(KB, w, 3, idle());
  run(KB, w, 1, press('jump'));
  const states = [];
  for (let i = 0; i < 6; i++) { KB.stepWorld(w, [idle(), idle()]); states.push(f.state); }
  const squat = states.indexOf('jumpsquat');
  assert.ok(squat > 0, states.join());
  assert.ok(states.slice(0, squat).every((s) => s === 'landlag' || s === 'idle'));
  assert.equal(states[squat - 1], 'idle');
});

test('a press older than the window is dropped', () => {
  const w = world();
  const f = inLandlag(w, 20);
  run(KB, w, 1, press('jump'));
  run(KB, w, 25, idle());
  assert.equal(f.state, 'idle');
});

test('a held button does not refill the buffer', () => {
  const w = world();
  const f = inLandlag(w, 20);
  run(KB, w, 1, press('jump'));
  run(KB, w, 25, input(KB, 0, 0, ['jump']));
  assert.equal(f.state, 'idle');
});

test('an attack pressed during attack recovery fires when the move ends', () => {
  const w = world();
  const f = w.fighters[0];
  run(KB, w, 1, press('attack'));
  assert.equal(f.state, 'attack');
  run(KB, w, f.move.len - 4, idle());
  run(KB, w, 1, press('attack'));
  let again = false;
  for (let i = 0; i < 8 && !again; i++) { KB.stepWorld(w, [idle(), idle()]); again = f.state === 'attack' && f.mt <= 2; }
  assert.ok(again);
});

test('a jump pressed just before landing fires on landing', () => {
  const w = world();
  const f = w.fighters[0];
  f.jumps = 0;
  f.grounded = false;
  f.state = 'air';
  f.y = 128 - 6;
  f.vy = 2;
  run(KB, w, 1, press('jump'));
  let squat = false;
  for (let i = 0; i < 8; i++) { KB.stepWorld(w, [idle(), idle()]); squat = squat || f.state === 'jumpsquat'; }
  assert.ok(squat);
});

test('the buffer is cleared by the start of hitstun and by a KO', () => {
  const w = world();
  const f = w.fighters[0];
  run(KB, w, 1, press('attack'));
  f.state = 'hitstun';
  f.t = 0;
  f.hitstun = 10;
  run(KB, w, 1, idle());
  assert.ok(Object.values(f.buf).every((n) => n === 0));
  f.buf.jump = 5;
  f.state = 'dead';
  f.dead = 50;
  run(KB, w, 1, idle());
  assert.equal(f.buf.jump, 0);
});
