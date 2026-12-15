// input.js: turns gamepads and the keyboard into the menu's few commands.
//
// Commands are names: up, down, left, right, a, b, l, r. A held direction
// repeats. Start + Select held on one gamepad is the exit chord; this module
// measures the hold and the menu decides what the chord does.

const HOLD_MS = 2000;          // How long the exit chord is held.
const REPEAT_FIRST_MS = 360;   // Delay before a held direction repeats.
const REPEAT_NEXT_MS = 130;    // Delay between repeats.
const BUTTON = { a: 0, b: 1, l: 4, r: 5, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };
const REPEATS = new Set(['up', 'down', 'left', 'right']);

// A keyboard does the same things, for an admin.
const KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  Enter: 'a', ' ': 'a', Backspace: 'b', PageUp: 'l', PageDown: 'r',
};

/**
 * Start to read input. `handlers` has:
 *   press(name, player)   a command; `player` is the gamepad's player index
 *   anyButton()           true while each button counts as "a" (the wake screen)
 *   chordLabel()          the text of the hold bar, or null when the chord does nothing now
 *   chordProgress(part, label)   the chord is held; part goes from 0 to 1
 *   chordEnd()            the chord was released or completed
 *   chord()               the chord was held for the full time
 *   escape(), settingsKey()      Escape and F1 on a keyboard
 */
export function startInput(handlers) {
  const held = new Map();   // "player:name" -> time of the next repeat
  let chordSince = 0;
  let chordUsed = false;
  let chordShown = false;

  function readPads(now) {
    let chordHeld = false;
    for (const pad of navigator.getGamepads()) {
      if (!pad) continue;
      const down = {
        a: pad.buttons[BUTTON.a]?.pressed,
        b: pad.buttons[BUTTON.b]?.pressed,
        l: pad.buttons[BUTTON.l]?.pressed,
        r: pad.buttons[BUTTON.r]?.pressed,
        up: pad.buttons[BUTTON.up]?.pressed || pad.axes[1] < -0.5,
        down: pad.buttons[BUTTON.down]?.pressed || pad.axes[1] > 0.5,
        left: pad.buttons[BUTTON.left]?.pressed || pad.axes[0] < -0.5,
        right: pad.buttons[BUTTON.right]?.pressed || pad.axes[0] > 0.5,
      };
      if (handlers.anyButton() && pad.buttons.some((b) => b.pressed)) down.a = true;
      if (pad.buttons[BUTTON.select]?.pressed && pad.buttons[BUTTON.start]?.pressed) chordHeld = true;
      for (const [name, isDown] of Object.entries(down)) {
        const key = `${pad.index}:${name}`;
        if (!isDown) { held.delete(key); continue; }
        if (!held.has(key)) {
          held.set(key, now + REPEAT_FIRST_MS);
          handlers.press(name, pad.index);
        } else if (REPEATS.has(name) && now >= held.get(key)) {
          held.set(key, now + REPEAT_NEXT_MS);
          handlers.press(name, pad.index);
        }
      }
    }
    readChord(chordHeld, now);
    requestAnimationFrame(readPads);
  }

  function readChord(chordHeld, now) {
    const label = chordHeld && !chordUsed ? handlers.chordLabel() : null;
    if (!label) {
      if (!chordHeld) chordUsed = false;
      chordSince = 0;
      if (chordShown) { chordShown = false; handlers.chordEnd(); }
      return;
    }
    if (!chordSince) chordSince = now;
    const part = Math.min(1, (now - chordSince) / HOLD_MS);
    chordShown = true;
    handlers.chordProgress(part, label);
    if (part >= 1) {
      chordUsed = true;
      chordShown = false;
      handlers.chordEnd();
      handlers.chord();
    }
  }

  addEventListener('keydown', (event) => {
    if (event.key === 'Escape') handlers.escape();
    else if (event.key === 'F1') handlers.settingsKey();
    else if (KEYS[event.key]) handlers.press(KEYS[event.key], 0);
    else return;
    event.preventDefault();
  });

  requestAnimationFrame(readPads);
}
