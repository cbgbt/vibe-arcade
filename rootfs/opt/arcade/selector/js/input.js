// input.js: turns gamepads and the keyboard into the menu's few commands.
//
// Commands are names: up, down, left, right, a, b, l, r. "a" is the main
// button (index 0) and "b" is the button next to it. A held direction repeats.
//
// The two buttons above the stick (indexes 8 and 9), held together on one
// gamepad, are the meta pair. While a player holds the pair, that gamepad
// gives no commands. This module measures the hold; the menu decides what a
// hold does, and whether it also needs the stick pulled down
// (docs/design-system.md, "The meta pair").

const REPEAT_FIRST_MS = 360;   // Delay before a held direction repeats.
const REPEAT_NEXT_MS = 130;    // Delay between repeats.
const BUTTON = { a: 0, b: 1, l: 4, r: 5, pairLeft: 8, pairRight: 9, up: 12, down: 13, left: 14, right: 15 };
const REPEATS = new Set(['up', 'down', 'left', 'right']);

const MENU_KEYS = { Backspace: 'b', PageUp: 'l', PageDown: 'r' };
const COMMAND = Object.fromEntries(['a', 'b', 'l', 'r', ...REPEATS].map((name) => [BUTTON[name], name]));

/**
 * Start to read input. `handlers` has:
 *   press(name, player)   a command; `player` is the gamepad index, absent for keys
 *   anyButton()           true while each button counts as "a" (the wake screen)
 *   chordFor(stickDown)   what a hold of the meta pair does now: { id, label, ms, stick },
 *                         or null when it does nothing. `stickDown` is true when the
 *                         player also pulls the stick down.
 *   chordProgress(part, chord)   the chord is held; part goes from 0 to 1
 *   chordEnd()            the chord was released or completed
 *   chord(chord)          the chord was held for its full time
 *   escape(), settingsKey()      Escape and F1 on a keyboard
 */
export function startInput(handlers) {
  const held = new Map();   // "player:name" -> time of the next repeat
  let chordId = null;       // The chord that is being held, and since when.
  let chordSince = 0;
  let chordUsed = false;
  let chordShown = false;

  function readPads(now) {
    let pairHeld = false;
    let pairWithDown = false;
    const pads = navigator.getGamepads();
    ArcadeKeys.observePads(pads);
    for (const pad of pads) {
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
      const pair = Boolean(pad.buttons[BUTTON.pairLeft]?.pressed && pad.buttons[BUTTON.pairRight]?.pressed);
      if (pair) {
        pairHeld = true;
        if (down.down) pairWithDown = true;
      }
      if (handlers.anyButton() && pad.buttons.some((b) => b.pressed)) down.a = true;
      for (const [name, isDown] of Object.entries(down)) {
        const key = `${pad.index}:${name}`;
        if (!isDown) { held.delete(key); continue; }
        if (pair && !handlers.anyButton()) {
          // The pair is held: this is part of a chord, not a command. It also
          // gives no command when the player lets go of the pair first.
          held.set(key, Infinity);
        } else if (!held.has(key)) {
          held.set(key, now + REPEAT_FIRST_MS);
          handlers.press(name, pad.index);
        } else if (REPEATS.has(name) && now >= held.get(key)) {
          held.set(key, now + REPEAT_NEXT_MS);
          handlers.press(name, pad.index);
        }
      }
    }
    readChord(pairHeld, pairWithDown, now);
    requestAnimationFrame(readPads);
  }

  function readChord(pairHeld, pairWithDown, now) {
    const chord = pairHeld && !chordUsed ? handlers.chordFor(pairWithDown) : null;
    if (!chord) {
      if (!pairHeld) chordUsed = false;
      chordId = null;
      if (chordShown) { chordShown = false; handlers.chordEnd(); }
      return;
    }
    if (chord.id !== chordId) {
      chordId = chord.id;
      chordSince = now;
    }
    const part = Math.min(1, (now - chordSince) / chord.ms);
    chordShown = true;
    handlers.chordProgress(part, chord);
    if (part >= 1) {
      chordUsed = true;
      chordShown = false;
      chordId = null;
      handlers.chordEnd();
      handlers.chord(chord);
    }
  }

  addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = ArcadeKeys.binding(event.code);
    const command = MENU_KEYS[event.code] || (key && (COMMAND[key.button] || (handlers.anyButton() ? 'a' : null)));
    if (!key && !command && event.code !== 'Escape' && event.code !== 'F1') return;
    event.preventDefault();
    if (!event.repeat) ArcadeKeys.useKeyboard(key?.player || ArcadeKeys.player || 1);
    if (event.code === 'Escape') handlers.escape();
    else if (event.code === 'F1') handlers.settingsKey();
    else if (command) handlers.press(command);
  });

  requestAnimationFrame(readPads);
}
