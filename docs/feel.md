# Feel

This document tells a game author how a sample game feels to play. It gives
the windows and limits of the feel tools, the loop of the kit, what the kit
gives for input, and the feel API of the kit. `just check` tests the feel
tools. [Sound](sound.md) tells how a game sounds.

## Principles

- **The same input feels the same in every game.** The kit gives the same
  hitstop, coyote time, buffers and shake to all games. A player who learns
  one game knows how the others react.
- **Fixed steps, smooth frames.** The game moves in fixed steps of 1/60 s,
  so the rules are the same on any display. The frame draws between two
  steps, so motion is smooth at 50, 60 or 120 Hz.
- **No press is lost.** The kit keeps a press that is shorter than a step,
  and a press that comes a little too early. A lost press feels like a broken
  button.
- **The screen stays easy to read.** Shake and flash have fixed limits,
  because a player reads the screen from across the room.
- **The sound of an event is part of its feel.** A sound starts in the step
  of its event, and its level class matches the size of the hitstop.

## The feel part of the kit

The kit is the shared code of the sample games.
[The game standard](game-standard.md#the-kit) tells where its source is and
how each game gets its copy.
[Sound](sound.md#the-sound-part-of-the-kit) has the sound file of the kit,
a game's `sound.js`, and the order in which a page loads the files.

| File | Content |
| --- | --- |
| `kit-feel.js` | `Kit.feel`: hitstop, shake, flash, squash and stretch, coyote time, buffers, easing, interpolation. |
| `arcade-keys.js` | Keyboard bindings and hints shared by the sample games and menu. |
| `kit.js` | `Kit`: the screen, the pixel font, input, the lobby, the panel map, the effects set, the loop. |
| `tests/` | Tests that `just check` runs in Node. They are not copied. |

A game's own tests are in `games/<game>/tests/`. `just check` runs each
`*.test.mjs` file there. A test that takes more than some seconds is a slow
test: name it `*.slow.mjs`, and `just check-slow` runs it.

## The standard

The numbers are in `Kit.feel.FEEL`. A test makes sure that this document has
the same numbers. One step is 1/60 s (16.7 ms).

| Quantity | Value |
| --- | --- |
| Hitstop | 50 ms, 83 ms, 133 ms; 200 ms at most |
| Coyote time | 100 ms |
| Jump buffer | 120 ms |
| Input buffer | 100 ms |
| Shake | 4 px at most, half gone in 60 ms |
| Flash | 60 % opacity at most, 3 in a second at most |

- **Hitstop.** After a hit, the world stops for 3 steps (light: a ball
  hit, a comet), 5 steps (medium: a crash, a big pickup) or 8 steps (heavy:
  a player is out, the round ends). Use one of the three. The effects, the
  shake, the music and the song clock go on. Reason: the stop gives the hit
  weight and lets the eye see it.
- **Coyote time.** A ground jump still works for 100 ms (6 steps) after the
  feet leave the edge. Reason: a player presses at the edge, and the eye is
  slower than the step.
- **Jump buffer.** A jump pressed up to 120 ms (7 steps) before the feet land
  starts in the step they land. Reason: a player presses before the landing,
  and a lost press feels like a broken button.
- **Input buffer.** Any other action pressed up to 100 ms too early (for
  example while an animation ends) still happens.
- **Shake.** 4 game pixels at most; it goes away by half each 60 ms. Use
  1 to 2 px for a small hit and 3 to 4 px for a big one. Shake the world, not
  the score and the text. Reason: more shake makes the screen hard to read
  across the room.
- **Flash.** 60 % opacity at most and 3 flashes in a second at most, for
  players who are sensitive to flashing light. The kit leaves out a flash
  that comes too soon. On the cabinet a flash is for the end of a round and
  the winner, not for an event that comes many times a round. The flash
  covers the whole screen, also while the world shakes.
- **Squash and stretch.** Stretch on a jump (-0.2 to -0.3), squash on a
  landing (0.2 to 0.4). The shape keeps its area, and `hit()` changes it at
  once, so that the picture that a hitstop holds is the squashed one.
- **Interpolation.** Mark each moving body at the start of its step and
  draw it with `Kit.feel.drawX()` and `drawY()`, so that it moves smoothly
  on a display that is not 60 Hz.
- **Input latency.** A press is used in the first step after it, and that
  step is drawn in the same frame: one step (16.7 ms) at most from the press
  to the picture.

## Feel and sound together

- **Sound with the action.** The sound of an event starts in the step of
  the event, also in a hitstop. The effect's
  [level class](sound.md#level-classes) matches the size of the hitstop and
  the shake: `action` with no or a light stop, `impact` with a medium or
  heavy stop and a shake, `big` with a heavy stop and a flash.
- **The round clock runs on the beat of the song.** Steps follow the frames,
  and a display of 59.94 Hz makes 60 s of steps last 60.06 s. So a round
  clock that must stay on the beat uses the song clock (`Kit.music.beat`),
  not a count of steps. [The song clock](sound.md#the-song-clock) has its
  API and an example.

## The loop of the kit

`Kit.run(update, draw)` calls `update(dt)` in fixed steps of 1/60 s and
`draw(alpha)` once a frame:

- A frame within 2 ms of a whole number of steps counts as exact, so a 60 Hz
  display gets one step in each frame, never 0 or 2.
- A 120 Hz display gets a step every second frame, a 50 Hz display one or
  two. `alpha` (0 to 1) tells how far the time is between two steps.
- A slow frame runs 5 steps at most and drops the rest of the time, so a
  slow computer does not fall further behind.

## Input

`Kit.inputs[player]` has `x` and `y` (-1, 0 or 1), `buttons[i]` (down
now), `pressed[i]` (went down; true for one step), `main` and `mainPressed`
(button 0), and `pad` (the gamepad). Two players can share a keyboard:

| Player | Move | Top row | Bottom row | Join / main action |
| --- | --- | --- | --- | --- |
| P1 | W A S D | U I O | J K L | J |
| P2 | Arrow keys | Numpad 4 5 6 | Numpad 1 2 3 | Numpad 1 or Enter |

The keys and their on-screen labels use physical US-QWERTY positions; printed
letters can differ on other layouts. A mapped key shows keyboard hints. A new
gamepad button press or stick direction restores the cabinet diagrams. Both
inputs remain active. Keys bound to the same button count as one press until
all are released.

P1 can also use Space for the main button and top-row digits 0–5, 8 and 9
for those button indices. In Gamepad Test, 8 checks the song and 9 the speakers.

The kit reads the gamepads each frame and the keyboard on each key. A button
that goes down and up between two steps is still `pressed` in the next step,
once.

## API

### Feel tools

```js
const stop = Kit.feel.hitstop();
const jump = Kit.feel.jump();               // coyote time and jump buffer
const fx = Kit.effects();                   // particles, pops, shake, flash
const body = { x: 40, y: 100, vy: 0, grounded: true };

function update(dt) {
  fx.update(dt);                            // effects move in a hitstop too
  if (stop.update(dt)) return;              // the world is stopped
  Kit.feel.mark(body);                      // before the body moves
  if (jump.update(dt, body.grounded, Kit.inputs[0].mainPressed)) takeOff();   // before the move
  const landed = moveAndCollide(body);      // sets body.grounded
  if (landed && jump.landed()) takeOff();   // a buffered press jumps in the landing step
  // on a hit:
  //   stop.start(Kit.feel.FEEL.hitstop.medium); fx.shake(3); Kit.sound.play('crash');
}

function draw(alpha) {
  const [dx, dy] = fx.offset();
  ctx.save();
  ctx.translate(dx, dy);
  drawPlayer(Kit.feel.drawX(body, alpha), Kit.feel.drawY(body, alpha));
  fx.draw(ctx);
  ctx.restore();
}

Kit.run(update, draw);
```

| Tool | Use |
| --- | --- |
| `hitstop()` | `start(seconds)`; `update(dt)` is true while stopped. |
| `jump(options)` | `update(dt, grounded, pressed)` before the move: true in the step the ground jump starts. `landed()` after the move, in a step in which the body landed: true when a buffered press starts the jump now. `buffered`: true while a press waits. `canJump`, `clearPress()`. Options: `coyote`, `buffer` in seconds. |
| `coyote(seconds)` | `observe(grounded)`, `ready`, `use()`, `update(dt)`. |
| `buffer(seconds)` | `press()`, `ready`, `take()`, `clear()`, `update(dt)`. |
| `shake()` | `add(pixels)`, `update(dt)`, `x`, `y`. `Kit.effects()` has one. |
| `flash()` | `start(color, seconds)`, `update(dt)`, `draw(ctx, w, h)`. `Kit.effects()` has one: `fx.flash(color)`. |
| `squash()` | `hit(amount)` (the shape changes at once), `update(dt)`, `x`, `y` (scale factors). |
| `mark(body)`, `drawX(body, alpha)`, `drawY(body, alpha)` | Interpolation. Mark again after a jump to a new place. |
| `ease.*` | `linear`, `inQuad`, `outQuad`, `inOutQuad`, `outCubic`, `inOutSine`, `outBack`, `outElastic`. |
| `lerp`, `clamp`, `approach` | Small math. |

### Drawing

| Tool | Use |
| --- | --- |
| `Kit.sprite(ctx, rows, palette, x, y, scale, flip)` | `scale` is a number or `[x, y]`: a squashed sprite is `[2 * squash.x, 2 * squash.y]`. Each sprite pixel covers whole game pixels, with no gaps. |
| `fx.pop(text, x, y, color, { scale })` | A word that floats up; `scale` 2 for a large one. |
| `Kit.drawLobby(ctx, lobby, y)` | The join slots, on a dark plate of its own. |

## Limits and errors to avoid

- Mark each moving body in each step. A body that is not marked in a step
  draws at its position, with no interpolation.
- Update the effects (`fx.update(dt)`) before the hitstop's `return`, or
  the shake and the particles stop too.
