// shim.js: gives a page navigator.getGamepads() in player order.
//
// The server adds this script to every game page, and the selector loads it
// too. On the kiosk the server reads the gamepads and knows which USB port
// each one is in (see arcade_pads.py). The shim receives that state and
// replaces navigator.getGamepads(): index 0 is always Player 1, index 1 is
// Player 2, and all gamepads have the "standard" mapping. A page does not
// have to wait for a button press to see a gamepad.
//
// The shim also sets navigator.arcade.attract: true when the menu shows the
// game as a demo, false in play.
//
// On a computer where the server does not read gamepads (just dev without
// python3-evdev), the shim leaves the browser's own gamepads in use.
(() => {
  if (navigator.arcadeShim) return;
  navigator.arcadeShim = true;

  // A demo on the menu: the menu loads the game with ?attract=1 and the game
  // plays itself (docs/game-standard.md). The kiosk gives a demo no gamepads
  // and no sound, so that a demo cannot take input or make noise.
  const inGame = location.pathname.startsWith('/games/');
  const attract = inGame && new URLSearchParams(location.search).has('attract');
  navigator.arcade = Object.freeze({ ...navigator.arcade, attract });
  if (attract) {
    navigator.getGamepads = () => [null, null, null, null];
    for (const name of ['AudioContext', 'webkitAudioContext']) {
      const Real = window[name];
      if (!Real) continue;
      window[name] = class extends Real {
        constructor(...args) { super(...args); super.suspend(); }
        resume() { return Promise.resolve(); }
      };
    }
    addEventListener('play', (event) => { event.target.muted = true; }, true);
    return;
  }

  const native = navigator.getGamepads.bind(navigator);
  const pads = [null, null, null, null];
  // For each player, the buttons that went down since the page last read the gamepads.
  const taps = pads.map(() => new Set());
  let managed = false;

  /** Make or update the Gamepad-like object of one player from a server message. */
  function update(index, data) {
    const before = pads[index];
    if (!data) {
      pads[index] = null;
      taps[index].clear();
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
      const pressed = value > 0.5;
      if (pressed && !pad.buttons[i]?.pressed) taps[index].add(i);
      pad.buttons[i] = { pressed, touched: value > 0, value };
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

  const DOWN = Object.freeze({ pressed: true, touched: true, value: 1 });

  /**
   * Return the gamepads in player order. A button that went down and up again
   * since the last call shows as pressed in this call, so a page that draws
   * slowly does not lose a short press.
   */
  function read() {
    return pads.map((pad, index) => {
      if (!pad || !taps[index].size) return pad;
      const buttons = pad.buttons.map((button, i) => (taps[index].has(i) && !button.pressed ? DOWN : button));
      taps[index].clear();
      return { ...pad, buttons };
    });
  }

  navigator.getGamepads = () => (managed ? read() : native());

  // The parts below are for game pages only.
  if (!inGame) return;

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
