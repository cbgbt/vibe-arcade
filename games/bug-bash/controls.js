// controls.js: which keys move and fire each ship, and the key names the
// screens show for them. No drawing; game.js draws, tests/controls.test.mjs
// tests this file.
//
// One person alone at a computer may reach for the arrows or for A / D, and
// for Space, J or Enter. So in a 1-player game both key sets drive the one
// ship. With two players, or on the cabinet, each input drives its own ship.

(() => {
  const NS = (globalThis.BugBash = globalThis.BugBash || {});

  /** The keys a screen teaches: 'solo' for a 1-player game, else 0 or 1 for a player of two. */
  const KEYS = {
    solo: { move: ['←', '→'], fire: 'SPACE' },
    duo: [{ move: ['A', 'D'], fire: 'J' }, { move: ['←', '→'], fire: 'ENTER' }],
  };

  /** The keys of `who`: 'solo', 0 or 1. */
  function keysOf(who) {
    return who === 'solo' ? KEYS.solo : KEYS.duo[who];
  }

  /** The name to show for a key that fires (`code` is a KeyboardEvent code), or null. */
  function fireKeyName(code) {
    return { Space: 'SPACE', KeyJ: 'J', Enter: 'ENTER', NumpadEnter: 'ENTER', Numpad1: 'NUM 1', Digit0: '0' }[code] || null;
  }

  /**
   * The ready screen's choice for a key on a keyboard: 'solo' (Player 1's
   * fire keys) starts 1 player, 'pair' (Player 2's) starts 2. Else null.
   */
  function startChoice(code) {
    if (['Space', 'KeyJ', 'Digit0'].includes(code)) return 'solo';
    if (['Enter', 'NumpadEnter', 'Numpad1'].includes(code)) return 'pair';
    return null;
  }

  // Back from the 2-player key screen. A Mac's "delete" key sends Backspace.
  const BACK_CODES = ['Backspace', 'Delete'];
  const BACK_NAME = 'DELETE';

  /**
   * The move and fire of each ship for one step. `inputs` are Kit.inputs
   * (x, mainPressed, pad); `playing` has a boolean for each player.
   * In a 1-player game the other player's input also drives the ship, unless
   * a gamepad (the cabinet's other panel) is on that slot: a panel drives only
   * its own ship.
   */
  function shipInputs(inputs, playing) {
    const solo = playing.filter(Boolean).length === 1;
    return playing.map((isIn, i) => {
      if (!isIn) return { x: 0, fire: false };
      const own = inputs[i];
      const other = inputs[1 - i];
      if (!solo || !other || other.pad) return { x: own.x, fire: own.mainPressed };
      return { x: own.x || other.x, fire: own.mainPressed || other.mainPressed };
    });
  }

  NS.controls = { KEYS, keysOf, fireKeyName, startChoice, BACK_CODES, BACK_NAME, shipInputs };
})();
