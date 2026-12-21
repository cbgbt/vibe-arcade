// input.js: the controls of Kiro Bros on top of the kit's input.
//
// Each player has the stick and five buttons: attack (0), special (1), jump
// (2), shield (3) and smash (4), the first five buttons of the cabinet's
// panel. The kit reads the gamepads and the shared two-player keyboard
// layout (docs/feel.md#input): P1 J K U I O, P2 Numpad 1 2 4 5 6. This file
// adds one key each, W (Player 1) and Up (Player 2), that also press jump
// and still hold the stick up for aimed moves (up special, up air). Press
// again in the air to double jump.
(() => {
  const KB = (globalThis.KB = globalThis.KB || {});
  const ACTIONS = ['attack', 'special', 'jump', 'shield', 'smash'];
  const EXTRA_KEYS = [
    { KeyW: 2 },
    { ArrowUp: 2 },
  ];
  const down = new Set();
  const latched = new Set();     // Keys pressed since the last step, so that a tap shorter than a step still counts.
  const wasKey = [new Array(5).fill(false), new Array(5).fill(false)];
  const inputs = [KB.neutralInput(), KB.neutralInput()];

  addEventListener('keydown', (event) => {
    if (EXTRA_KEYS.some((keys) => event.code in keys)) event.preventDefault();
    if (!event.repeat) latched.add(event.code);
    down.add(event.code);
  });
  addEventListener('keyup', (event) => down.delete(event.code));
  addEventListener('blur', () => down.clear());

  /** Return the input of player `player` (0 or 1) for this step. Call it once per step, after the kit has polled. */
  function read(player) {
    const kit = Kit.inputs[player];
    const out = inputs[player];
    out.x = kit.x;
    out.y = kit.y;
    ACTIONS.forEach((name, index) => {
      const codes = Object.keys(EXTRA_KEYS[player]).filter((code) => EXTRA_KEYS[player][code] === index);
      const key = codes.some((code) => down.has(code));
      const tapped = codes.filter((code) => latched.delete(code)).length > 0;
      out.held[name] = kit.buttons[index] || key || tapped;
      out.pressed[name] = kit.pressed[index] || (key && !wasKey[player][index]) || tapped;
      wasKey[player][index] = key;
    });
    return out;
  }

  KB.input = { read, ACTIONS };
})();
