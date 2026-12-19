// Keyboard bindings for the sample games and the selector. The first key for
// a button is the one shown in hints; later keys for it are alternatives.
(() => {
  const layouts = [
    { KeyW: 12, KeyA: 14, KeyS: 13, KeyD: 15,
      KeyU: 2, KeyI: 3, KeyO: 4, KeyJ: 0, KeyK: 1, KeyL: 5,
      Digit8: 8, Digit9: 9, Space: 0, Digit0: 0, Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Digit5: 5 },
    { ArrowUp: 12, ArrowLeft: 14, ArrowDown: 13, ArrowRight: 15,
      Numpad4: 2, Numpad5: 3, Numpad6: 4, Numpad1: 0, Numpad2: 1, Numpad3: 5, Enter: 0, NumpadEnter: 0 },
  ];
  const arrows = { ArrowUp: '↑', ArrowLeft: '←', ArrowDown: '↓', ArrowRight: '→' };
  const stickButtons = { left: 14, right: 15, up: 12, down: 13 };
  const sticks = { lr: [14, 15], ud: [12, 13], all: [12, 14, 13, 15] };
  const byCode = new Map();
  const labels = layouts.map((layout, index) => {
    const primary = {};
    for (const [code, button] of Object.entries(layout)) {
      byCode.set(code, { player: index + 1, button });
      primary[button] ??= arrows[code] || code.replace(/^(Key|Digit)/, '').replace('Numpad', 'Num');
    }
    return primary;
  });

  // Only the menu detects gamepad edges while a game is open. Its history
  // includes buttons held through launch, which a new game has never seen.
  const host = globalThis.frameElement?.ownerDocument;
  const hosted = Boolean(host?.defaultView?.ArcadeKeys);
  const page = hosted ? host : globalThis.document;
  const state = page?.documentElement.dataset ?? {};
  const padMasks = [];

  function useKeyboard(player) {
    if (Number(state.keyboardPlayer) !== player) state.keyboardPlayer = String(player);
  }

  /** A fresh button press or stick direction restores cabinet diagrams. A
   * connected or held pad must not switch them back after a keyboard press. */
  function observePads(pads) {
    if (hosted) return;
    const deadzone = 0.4;
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      let mask = 0;
      if (pad) {
        for (let b = 0; b < 18; b++) if (pad.buttons[b]?.pressed) mask |= 1 << b;
        const [x, y] = pad.axes;
        if (x < -deadzone) mask |= 1 << 18;
        if (x > deadzone) mask |= 1 << 19;
        if (y < -deadzone) mask |= 1 << 20;
        if (y > deadzone) mask |= 1 << 21;
      }
      if (mask & ~padMasks[i]) delete state.keyboardPlayer;
      padMasks[i] = mask;
    }
  }

  /** Primary key labels, or null for an unbound control. A single button may also show its laptop alternative. */
  function hint(player, buttons = [], stick) {
    const keys = labels[player - 1];
    if (!keys) return null;
    const dirs = Array.isArray(stick) ? stick.map((d) => stickButtons[d]) : sticks[stick] || (stick ? [stickButtons[stick]] : []);
    const names = [...dirs, ...buttons].map((b) => keys[b]);
    if (names.includes(undefined)) return null;
    const enter = byCode.get('Enter');
    if (!stick && buttons.length === 1 && player === enter?.player && buttons[0] === enter.button) names.push('Enter');
    return names;
  }

  // player selects hints only: 0 for the cabinet, 1 or 2 for a keyboard layout.
  globalThis.ArcadeKeys = { binding: (code) => byCode.get(code), hint, useKeyboard, observePads,
    get player() { return Number(state.keyboardPlayer) || 0; } };
})();
