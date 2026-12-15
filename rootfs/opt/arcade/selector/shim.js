// shim.js: gives a page navigator.getGamepads() in player order.
//
// The server adds this script to every game page, and the selector loads it
// too. On the kiosk the server reads the gamepads and knows which USB port
// each one is in (see arcade_pads.py). The shim receives that state and
// replaces navigator.getGamepads(): index 0 is always Player 1, index 1 is
// Player 2, and all gamepads have the "standard" mapping. A page does not
// have to wait for a button press to see a gamepad.
//
// On a computer where the server does not read gamepads (just dev without
// python3-evdev), the shim leaves the browser's own gamepads in use.
(() => {
  if (navigator.arcadeShim) return;
  navigator.arcadeShim = true;
  const native = navigator.getGamepads.bind(navigator);
  const pads = [null, null, null, null];
  let managed = false;

  /** Make or update the Gamepad-like object of one player from a server message. */
  function update(index, data) {
    const before = pads[index];
    if (!data) {
      pads[index] = null;
      if (before) announce('gamepaddisconnected', { ...before, connected: false });
      return;
    }
    const pad = before || {
      index, connected: true, mapping: 'standard',
      buttons: data.b.map(() => ({ pressed: false, touched: false, value: 0 })),
      axes: [], vibrationActuator: null, hapticActuators: [],
    };
    pad.id = data.id;
    pad.timestamp = performance.now();
    data.b.forEach((value, i) => {
      pad.buttons[i] = { pressed: value > 0.5, touched: value > 0, value };
    });
    pad.axes = data.a;
    pads[index] = pad;
    if (!before) announce('gamepadconnected', pad);
  }

  function announce(type, gamepad) {
    const event = new Event(type);
    event.gamepad = gamepad;
    dispatchEvent(event);
  }

  const stream = new EventSource('/api/pads/stream');
  stream.onmessage = (message) => {
    const state = JSON.parse(message.data);
    if (!state.managed) { stream.close(); return; }
    managed = true;
    state.pads.forEach((data, index) => update(index, data));
  };

  navigator.getGamepads = () => (managed ? pads.slice() : native());

  // The parts below are for game pages only.
  if (!location.pathname.startsWith('/games/')) return;

  // Hide the pointer over everything the game draws.
  const style = document.createElement('style');
  style.textContent = '*, *::before, *::after { cursor: none !important; }';
  document.documentElement.appendChild(style);

  if (window.parent !== window) {
    // Inside the selector: Escape on a keyboard asks the selector to close the game.
    addEventListener('keydown', (event) => {
      if (event.key === 'Escape') parent.postMessage('arcade-exit', location.origin);
    });
    return;
  }

  // Opened as a full page: the game page must find the exit chord itself.
  let heldSince = 0;
  (function watch(now) {
    const held = navigator.getGamepads().some(
      (pad) => pad && pad.buttons[8]?.pressed && pad.buttons[9]?.pressed);
    if (!held) heldSince = 0;
    else if (!heldSince) heldSince = now;
    else if (now - heldSince > 2000) { location.href = '/'; return; }
    requestAnimationFrame(watch);
  })(performance.now());
})();
