// controls.js: which keys move and fire each ship, and the key names the
// screens show for them. No drawing; game.js draws, tests/controls.test.mjs
// tests this file.
//
// One person alone at a computer may reach for the arrows or for A / D, and
// for Space, J or Enter. So in a 1-player game both key sets drive the one
// ship. With two players, or on the cabinet, each input drives its own ship.
//
// Two people at one laptop keyboard sit side by side: Player 1 on the left
// with A / D and Space under the thumb, Player 2 on the right with the arrow
// keys, firing with ↑. Each fires with the hand that moves, and the hands stay
// apart. Other keys people try also fire, always for the player on that side
// (EXTRA_FIRE). arcade-keys.js is shared with the other games, so the keys it
// does not bind as fire are handled here.

(() => {
  const NS = (globalThis.BugBash = globalThis.BugBash || {});

  /** The keys a screen teaches: 'solo' for a 1-player game, else 0 or 1 for a player of two. */
  const KEYS = {
    solo: { move: ['←', '→'], fire: 'SPACE' },
    duo: [{ move: ['A', 'D'], fire: 'SPACE' }, { move: ['←', '→'], fire: '↑' }],
  };

  /** The keys of `who`: 'solo', 0 or 1. */
  function keysOf(who) {
    return who === 'solo' ? KEYS.solo : KEYS.duo[who];
  }

  /**
   * Keys that also fire, by player (0 or 1), besides the kit's fire keys
   * (Space, J for Player 1; Enter for Player 2). W and ↑ are the kit's "up",
   * which Bug Bash does not use; F, / and right Shift the kit does not bind.
   */
  const EXTRA_FIRE = { KeyW: 0, KeyF: 0, ArrowUp: 1, Slash: 1, ShiftRight: 1 };
  // The extra keys the kit does not bind: their browser action (Firefox's quick find on /) is stopped here.
  const UNBOUND_EXTRA = ['KeyF', 'Slash', 'ShiftRight'];

  /**
   * The presses of the EXTRA_FIRE keys, as the kit keeps the presses of its
   * own keys: a key held down (or repeating) fires once, and take() gives each
   * player's presses since the last step and forgets them.
   */
  function extraFire() {
    const held = new Set();
    let pressed = [false, false];
    return {
      /** A keydown; return the player it fires for, or -1. */
      down(code, repeat = false) {
        const player = EXTRA_FIRE[code];
        if (player === undefined) return -1;
        if (!repeat && !held.has(code)) pressed[player] = true;
        held.add(code);
        return player;
      },
      up(code) { held.delete(code); },
      /** For each player, true while one of its extra fire keys is held down (AUTOPILOT's held fire). */
      heldBy() {
        const out = [false, false];
        for (const code of held) out[EXTRA_FIRE[code]] = true;
        return out;
      },
      clear() { held.clear(); pressed = [false, false]; },
      take() {
        const out = pressed;
        pressed = [false, false];
        return out;
      },
    };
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
   * (x, mainPressed, pad); `playing` has a boolean for each player; `extra`
   * is extraFire().take(), `extraHeld` extraFire().heldBy(). `hold` is set
   * while fire is held down (AUTOPILOT fires on its own beat while it is).
   * In a 1-player game the other player's input also drives the ship, unless
   * a gamepad (the cabinet's other panel) is on that slot: a panel drives only
   * its own ship.
   */
  function shipInputs(inputs, playing, extra = [false, false], extraHeld = [false, false]) {
    const solo = playing.filter(Boolean).length === 1;
    return playing.map((isIn, i) => {
      if (!isIn) return { x: 0, fire: false };
      const own = inputs[i];
      const other = inputs[1 - i];
      const fire = own.mainPressed || extra[i];
      const holdOwn = Boolean(own.main || extraHeld[i]);
      const hold = (held) => (held ? { hold: true } : {});
      if (!solo || !other || other.pad) return { x: own.x, fire, ...hold(holdOwn) };
      return { x: own.x || other.x, fire: fire || other.mainPressed || extra[1 - i], ...hold(holdOwn || other.main || extraHeld[1 - i]) };
    });
  }

  NS.controls = { KEYS, EXTRA_FIRE, UNBOUND_EXTRA, extraFire, keysOf, fireKeyName, startChoice, BACK_CODES, BACK_NAME, shipInputs };
})();
