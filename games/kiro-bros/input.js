// input.js: the controls of Kiro Bros on top of the kit's input.
//
// Each player has the stick and five buttons: attack (0), special (1), jump
// (2), shield (3) and smash (4), the first five buttons of the cabinet's
// panel. The kit already reads the gamepads and a keyboard for tests; this
// file adds the extra keys that a fighter needs on a keyboard:
//   Player 1: arrows, then . / , M N for buttons 0 to 4 (Space is button 0 too).
//   Player 2: W A S D, then F G H R T for buttons 0 to 4.
// The cabinet never shows these keys; the game shows the panel map.
(() => {
  const KB = (globalThis.KB = globalThis.KB || {});
  const ACTIONS = ['attack', 'special', 'jump', 'shield', 'smash'];
  const EXTRA_KEYS = [
    { Period: 0, Slash: 1, Comma: 2, KeyM: 3, KeyN: 4 },
    { KeyF: 0, KeyG: 1, KeyH: 2, KeyR: 3, KeyT: 4 },
  ];
  const down = new Set();
  const wasKey = [new Array(5).fill(false), new Array(5).fill(false)];
  const inputs = [KB.neutralInput(), KB.neutralInput()];

  addEventListener('keydown', (event) => {
    if (EXTRA_KEYS.some((keys) => event.code in keys)) event.preventDefault();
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
      const key = Object.keys(EXTRA_KEYS[player]).some((code) => EXTRA_KEYS[player][code] === index && down.has(code));
      out.held[name] = kit.buttons[index] || key;
      out.pressed[name] = kit.pressed[index] || (key && !wasKey[player][index]);
      wasKey[player][index] = key;
    });
    return out;
  }

  KB.input = { read, ACTIONS };
})();
