// The keys of Bug Bash: one person alone drives the ship with either key set;
// two players, and the cabinet's gamepads, each drive only their own ship.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

function load(files) {
  const context = vm.createContext({ Math, console });
  context.globalThis = context;
  for (const file of files) vm.runInContext(readFileSync(join(DIR, file), 'utf8'), context, { filename: file });
  return context;
}

const { BugBash: BB, ArcadeKeys } = load(['arcade-keys.js', 'powerups.js', 'rules.js', 'controls.js']);
const C = BB.controls;
// Values made in the vm context have its prototypes; compare them as plain data.
const plain = (value) => JSON.parse(JSON.stringify(value));
const shipInputs = (...args) => plain(C.shipInputs(...args));

/** Kit.inputs for two slots: `keys` lists the bound codes held or pressed this step, `pads` which slots have a gamepad. */
function inputsFor(keys, pads = [false, false]) {
  const inputs = [0, 1].map((i) => ({ x: 0, mainPressed: false, pad: pads[i] ? { buttons: [], axes: [0, 0] } : null }));
  for (const code of keys) {
    const { player, button } = ArcadeKeys.binding(code);
    const input = inputs[player - 1];
    if (button === 14) input.x = -1;
    if (button === 15) input.x = 1;
    if (button === 0) input.mainPressed = true;
  }
  return inputs;
}

test('the keys the screens teach are the keys the kit binds, or this game\'s own fire keys', () => {
  const button = (code) => ArcadeKeys.binding(code);
  const codes = { '←': 'ArrowLeft', '→': 'ArrowRight', '↑': 'ArrowUp', A: 'KeyA', D: 'KeyD', SPACE: 'Space', J: 'KeyJ', ENTER: 'Enter' };
  /** The player (0 or 1) a key fires for: the kit's fire button, or EXTRA_FIRE. */
  const firesFor = (code) => (button(code)?.button === 0 ? button(code).player - 1 : C.EXTRA_FIRE[code]);
  assert.deepEqual(plain(C.KEYS.solo.move.map((k) => button(codes[k]).button)), [14, 15]);
  assert.equal(firesFor(codes[C.KEYS.solo.fire]), 0);
  C.KEYS.duo.forEach((keys, i) => {
    assert.deepEqual(plain(keys.move.map((k) => [button(codes[k]).player, button(codes[k]).button])), [[i + 1, 14], [i + 1, 15]]);
    assert.equal(firesFor(codes[keys.fire]), i, keys.fire);
  });
  assert.deepEqual(plain(C.KEYS.duo.map((keys) => keys.fire)), ['SPACE', '↑']);
});

test('alone (joined as P1), the arrows, A / D, Space, J and Enter all drive the one ship', () => {
  const solo = [true, false];
  assert.deepEqual(shipInputs(inputsFor(['ArrowLeft']), solo)[0], { x: -1, fire: false });
  assert.deepEqual(shipInputs(inputsFor(['ArrowRight']), solo)[0], { x: 1, fire: false });
  assert.deepEqual(shipInputs(inputsFor(['KeyA']), solo)[0], { x: -1, fire: false });
  assert.deepEqual(shipInputs(inputsFor(['KeyD']), solo)[0], { x: 1, fire: false });
  for (const fire of ['Space', 'KeyJ', 'Enter']) assert.equal(shipInputs(inputsFor([fire]), solo)[0].fire, true, fire);
  assert.deepEqual(shipInputs(inputsFor(['ArrowLeft']), solo)[1], { x: 0, fire: false });
});

test('alone after pressing Enter first (joined as P2), both key sets drive the ship, in a real game', () => {
  const solo = [false, true];
  for (const [codes, x, fire] of [[['ArrowLeft'], -1, false], [['KeyA'], -1, false], [['Space'], 0, true], [['Enter'], 0, true], [['KeyJ'], 0, true]]) {
    assert.deepEqual(shipInputs(inputsFor(codes), solo)[1], { x, fire }, codes.join());
  }
  const game = BB.createGame({ players: solo, rng: BB.seeded(7), stage: 1 });
  const start = game.ships[1].x;
  for (let i = 0; i < 30; i++) BB.step(game, shipInputs(inputsFor(['KeyA']), solo));
  assert.ok(game.ships[1].x < start, 'A moved P2 left');
  BB.step(game, shipInputs(inputsFor(['Space']), solo));
  assert.ok(game.shots.some((shot) => shot.owner === 1), 'Space fired for P2');
});

test('with two players each key set drives only its own ship', () => {
  const both = [true, true];
  assert.deepEqual(shipInputs(inputsFor(['ArrowLeft', 'Enter']), both), [{ x: 0, fire: false }, { x: -1, fire: true }]);
  assert.deepEqual(shipInputs(inputsFor(['KeyD', 'KeyJ']), both), [{ x: 1, fire: true }, { x: 0, fire: false }]);
  assert.deepEqual(shipInputs(inputsFor(['Space']), both), [{ x: 0, fire: true }, { x: 0, fire: false }]);
});

test('on the cabinet (a gamepad on each slot) the other panel does not drive a lone ship', () => {
  const pads = [true, true];
  const other = [{ x: 0, mainPressed: false, pad: {} }, { x: -1, mainPressed: true, pad: {} }];
  assert.deepEqual(shipInputs(other, [true, false])[0], { x: 0, fire: false });
  assert.deepEqual(shipInputs(inputsFor([], pads), [true, false])[0], { x: 0, fire: false });
  const own = [{ x: 1, mainPressed: true, pad: {} }, { x: 0, mainPressed: false, pad: {} }];
  assert.deepEqual(shipInputs(own, [true, false])[0], { x: 1, fire: true });
});

test('the fire key a player pressed has a name to show', () => {
  assert.equal(C.fireKeyName('Space'), 'SPACE');
  assert.equal(C.fireKeyName('KeyJ'), 'J');
  assert.equal(C.fireKeyName('Enter'), 'ENTER');
  assert.equal(C.fireKeyName('KeyA'), null);
});

test('on a keyboard, Player 1 fire keys start 1 player and Player 2 fire keys start 2', () => {
  for (const code of ['Space', 'KeyJ', 'Digit0']) {
    assert.equal(C.startChoice(code), 'solo', code);
    assert.deepEqual(plain(ArcadeKeys.binding(code)), { player: 1, button: 0 }, code);
  }
  for (const code of ['Enter', 'NumpadEnter', 'Numpad1']) {
    assert.equal(C.startChoice(code), 'pair', code);
    assert.deepEqual(plain(ArcadeKeys.binding(code)), { player: 2, button: 0 }, code);
  }
  for (const code of ['ArrowLeft', 'KeyA', 'Backspace', 'Escape']) assert.equal(C.startChoice(code), null, code);
});

test('the back keys of the 2-player screen are not bound to any player', () => {
  for (const code of C.BACK_CODES) assert.equal(ArcadeKeys.binding(code), undefined, code);
  assert.ok(!C.BACK_CODES.includes('Escape'), 'Escape is the kiosk key that closes the game');
});

// ---- The extra fire keys (controls.js EXTRA_FIRE): what people try also fires, for the right player only.

/** One step: `keys` the kit's keys held or pressed, `extras` the extra keys pressed (through extraFire). */
function step(keys, extras, playing) {
  const tracker = C.extraFire();
  for (const code of extras) tracker.down(code);
  return shipInputs(inputsFor(keys), playing, tracker.take());
}

test('each fire key fires for its own player only, with two players', () => {
  const both = [true, true];
  for (const code of ['Space', 'KeyJ']) assert.deepEqual(step([code], [], both).map((s) => s.fire), [true, false], code);
  for (const code of ['KeyW', 'KeyF']) assert.deepEqual(step([], [code], both).map((s) => s.fire), [true, false], code);
  assert.deepEqual(step(['Enter'], [], both).map((s) => s.fire), [false, true], 'Enter');
  for (const code of ['ArrowUp', 'Slash', 'ShiftRight']) assert.deepEqual(step([], [code], both).map((s) => s.fire), [false, true], code);
  // No extra key is the kit's fire key of the other player, and none moves a ship.
  for (const [code, player] of Object.entries(C.EXTRA_FIRE)) {
    const bound = ArcadeKeys.binding(code);
    if (bound) assert.equal(bound.player - 1, player, code);
    assert.ok(!bound || ![14, 15, 0].includes(bound.button), `${code} is not a move or kit fire key`);
  }
});

test('both players moving and firing at once: each ship gets its own', () => {
  const both = [true, true];
  assert.deepEqual(step(['KeyA', 'Space', 'ArrowRight'], ['ArrowUp'], both), [{ x: -1, fire: true }, { x: 1, fire: true }]);
  assert.deepEqual(step(['KeyD', 'ArrowLeft'], ['KeyW', 'ShiftRight'], both), [{ x: 1, fire: true }, { x: -1, fire: true }]);
  assert.deepEqual(step(['KeyD', 'ArrowLeft', 'Enter'], ['KeyF'], both), [{ x: 1, fire: true }, { x: -1, fire: true }]);
  assert.deepEqual(step(['KeyA', 'ArrowLeft'], [], both), [{ x: -1, fire: false }, { x: -1, fire: false }]);
});

test('alone, every fire key of both sides fires the one ship', () => {
  for (const playing of [[true, false], [false, true]]) {
    const me = playing.indexOf(true);
    for (const code of Object.keys(C.EXTRA_FIRE)) assert.equal(step([], [code], playing)[me].fire, true, `${code} as P${me + 1}`);
    for (const code of ['Space', 'KeyJ', 'Enter']) assert.equal(step([code], [], playing)[me].fire, true, code);
  }
});

test('an extra key held down fires once; a key repeat and a second keydown do not fire again', () => {
  const t = C.extraFire();
  assert.equal(t.down('ShiftRight'), 1);
  assert.deepEqual(plain(t.take()), [false, true]);
  t.down('ShiftRight', true);
  t.down('ShiftRight');
  assert.deepEqual(plain(t.take()), [false, false], 'held: no new press');
  t.up('ShiftRight');
  t.down('ShiftRight');
  assert.deepEqual(plain(t.take()), [false, true], 'pressed again after release');
  assert.equal(t.down('KeyQ'), -1, 'other keys are not fire keys');
  t.down('Slash');
  t.clear();
  assert.deepEqual(plain(t.take()), [false, false], 'blur forgets');
});

test('no extra fire key starts a game; the start keys stay Space (1 player) and Return (2 players)', () => {
  for (const code of Object.keys(C.EXTRA_FIRE)) assert.equal(C.startChoice(code), null, code);
  assert.equal(C.startChoice('Space'), 'solo');
  assert.equal(C.startChoice('Enter'), 'pair');
  assert.deepEqual(plain(C.UNBOUND_EXTRA.filter((code) => ArcadeKeys.binding(code))), [], 'the kit binds none of the keys whose browser action is stopped');
});

test('held fire (for AUTOPILOT): the kit\'s fire keys and the extra fire keys, for each player and alone; a blur clears it', () => {
  const extra = C.extraFire();
  extra.down('ArrowUp');
  const two = [true, true];
  assert.equal(shipInputs(inputsFor([]), two, [false, false], plain(extra.heldBy()))[1].hold, true, 'up arrow holds for Player 2');
  assert.equal(shipInputs(inputsFor([]), two, [false, false], plain(extra.heldBy()))[0].hold, undefined);
  assert.equal(shipInputs(inputsFor([]), [true, false], [false, false], plain(extra.heldBy()))[0].hold, true, 'alone, any fire key holds');
  extra.up('ArrowUp');
  assert.deepEqual(plain(extra.heldBy()), [false, false]);
  for (const code of ['KeyW', 'KeyF']) { extra.down(code); assert.deepEqual(plain(extra.heldBy()), [true, false], code); extra.up(code); }
  extra.down('ShiftRight');
  extra.clear();   // The page's blur.
  assert.deepEqual(plain(extra.heldBy()), [false, false]);
  const inputs = inputsFor([]);
  inputs[0].main = true;
  assert.equal(shipInputs(inputs, two)[0].hold, true, 'the kit\'s held fire');
});
