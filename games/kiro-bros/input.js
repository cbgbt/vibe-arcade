// input.js: the controls of Kiro Bros on top of the kit's input.
//
// Each player has the stick and five buttons: attack (0), special (1), jump
// (2), shield (3) and smash (4), the first five buttons of the cabinet's
// panel. The kit reads the gamepads and the shared two-player keyboard
// layout (docs/feel.md#input): P1 J K U I O, P2 Numpad 1 2 4 5 6.
//
// Pressing up also jumps, from the stick, the d-pad, W (Player 1) and Up
// (Player 2). The kit reports all of them as input.y < 0, so one rule covers
// them: a fresh up press jumps, and a held up does not jump again. Up still
// aims moves (up tilt, up smash, up special, up air). An up press on the same
// step as attack, special or smash is an aim, not a jump. Press again in the
// air to double jump.
(() => {
  const KB = (globalThis.KB = globalThis.KB || {});
  const ACTIONS = ['attack', 'special', 'jump', 'shield', 'smash'];
  const UP = 12;                 // The kit's index for the d-pad up button, also bound to W and Up.
  const wasUp = [false, false];
  const upJumping = [false, false];   // Up jumped and is still held: it holds jump for a full hop.
  const inputs = [KB.neutralInput(), KB.neutralInput()];

  /** Return the input of player `player` (0 or 1) for this step. Call it once per step, after the kit has polled. */
  function read(player) {
    const kit = Kit.inputs[player];
    const out = inputs[player];
    out.x = kit.x;
    out.y = kit.y;
    const up = kit.y < 0;
    const aiming = [0, 1, 4].some((index) => kit.pressed[index]);
    const upJump = (kit.pressed[UP] || (up && !wasUp[player])) && !aiming;
    wasUp[player] = up;
    upJumping[player] = upJump || (up && upJumping[player]);
    ACTIONS.forEach((name, index) => {
      const jump = index === 2 && upJumping[player];
      out.held[name] = kit.buttons[index] || jump;
      out.pressed[name] = kit.pressed[index] || (index === 2 && upJump);
    });
    return out;
  }

  KB.input = { read, ACTIONS };
})();
