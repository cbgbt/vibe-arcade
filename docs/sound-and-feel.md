# Sound and feel

This document tells a game author how a sample game sounds and how it feels
to play. It gives the levels of the music and the effects, the rules for
composing for the cabinet's small speakers, the windows and limits of the
feel tools, and the API of the kit that does these things.
`just measure-audio` measures each game against the sound rules, and
`just check` tests the kit and the feel tools.

## Principles

- **The kit sets the level, not the author.** Each effect has a level class,
  and the class sets its loudness. The mixer, the limiter and the ducking are
  fixed. So all games have the same balance, and a new effect is near its
  level before anyone measures it.
- **Measure; do not trust your ears or a laptop.** The cabinet's speakers
  and amplifier are not the speakers of the computer that you compose on.
  The meter renders each sound through the real mixer and gives numbers. A
  number outside the standard fails the meter.
- **Small speakers set the limits.** The speakers do not play deep bass, and
  they can be wired as one channel. So no tone goes below A2, the master cuts
  below 80 Hz, and all sound is in the middle (mono).
- **The action comes first.** An effect tells a player what happened. The
  music goes down under important effects, and many effects at one time get
  quieter each, so a player always hears the event.
- **The same input feels the same in every game.** The kit gives the same
  hitstop, coyote time, buffers and shake to all games. A player who learns
  one game knows how the others react.
- **Fixed steps, smooth frames.** The game moves in fixed steps of 1/60 s,
  so the rules are the same on any display. The frame draws between two
  steps, so motion is smooth at 50, 60 or 120 Hz.

## The kit

The kit is the shared code of the sample games. Its one source is
`games/.kit/`. `just kit` (`scripts/sync-kit.sh`) copies it into each game
folder, because a game folder must work alone. `just check` fails when a copy
is not the same as the source. Change the kit in `games/.kit/` only.

| File | Content |
| --- | --- |
| `kit-audio.js` | `Kit.sound` and `Kit.music`: the mixer, the chip voices, the song sequencer, the effects, the standard's numbers. |
| `kit-feel.js` | `Kit.feel`: hitstop, shake, flash, squash and stretch, coyote time, buffers, easing, interpolation. |
| `kit.js` | `Kit`: the screen, the pixel font, input, the lobby, the panel map, the effects set, the loop. |
| `tests/` | Tests that `just check` runs in Node. They are not copied. |

A game folder has its own `sound.js`: its songs and effects, as data. Its
`index.html` loads the files in this order:

```html
<script src="kit-audio.js"></script>
<script src="kit-feel.js"></script>
<script src="kit.js"></script>
<script src="sound.js"></script>
<script src="game.js"></script>
```

## The standard

All loudness is K-weighted loudness of the mono sum (L + R) / 2, after
ITU-R BS.1770. A song is measured as integrated loudness over one pass. An
effect is measured as **peak loudness**: the loudness of its loudest 100 ms.
All peaks are true peaks (4 times oversampled), in dBFS. The numbers are in
`Kit.sound.STANDARD` and `Kit.feel.FEEL`; a test makes sure that this
document has the same numbers.

| Quantity | Value |
| --- | --- |
| Music loudness | -18 LUFS ± 1.5 LU |
| Music true peak | -3 dBFS or lower |
| Effect tolerance | ± 2 LU |
| Effect true peak | -2 dBFS or lower |
| Peak loudness window | 100 ms |
| Effects at one time | 6 |
| Same effect again | 30 ms or later |
| Master ceiling | -1 dBFS true peak |
| Limiter threshold | -2 dBFS |
| Worst-case limiter reduction | 6 dB or less |
| High-pass | 80 Hz |
| Lowest note | A2 (110 Hz) |
| Sub-bass | -15 dB or lower |
| Song loop | 20 to 90 s |
| Channels in a song | 6 or fewer |

### Level classes

| Class | Peak loudness | Priority | Limit | Music down | Use for |
| --- | --- | --- | --- | --- | --- |
| `ui` | -18 LUFS | 1 | 2 | 0 dB | A join, a countdown, a timer tick, a menu move. |
| `action` | -16 LUFS | 2 | 3 | 0 dB | What a player does often: a jump, a step, a throw, a hit of a ball. |
| `reward` | -14 LUFS | 3 | 3 | 0 dB | A point, a pickup, the start of a round. |
| `impact` | -13 LUFS | 4 | 2 | 3 dB | A crash, a hit that hurts, a player is out. |
| `big` | -12 LUFS | 5 | 1 | 6 dB | A win, an explosion, the end of a round. |

- **Priority.** When 6 effects play, a new effect takes the voice of the
  effect with the lowest priority, if that priority is not higher than its
  own. Else the new effect does not play.
- **Limit.** When this many copies of one effect play, a new copy stops the
  oldest copy.
- **Music down.** The music goes down by this much while the effect plays,
  and comes back in about 0.3 s.

### Gain structure

```
voices -> effect gain (class + trim) -> effects bus (crowd) -----------\
voices -> channel gain (layer) -> song gain (trim) -> music bus -> duck -+-> master
master -> high-pass 80 Hz -> limiter -> safety clipper -> speakers
```

- **Voice.** Every wave at volume 1 has the same RMS level, 0.25
  (-12 dBFS). The **unit voice** (a 25 % pulse at A4, volume 1) has a peak
  loudness of -11.7 LUFS. `volume` (0 to 1) sets a part's level in its sound.
- **Effect gain.** The class loudness minus the unit voice, plus the
  effect's `trim`: `ui` -6.3 dB, `action` -4.3 dB, `reward` -2.3 dB,
  `impact` -1.3 dB, `big` -0.3 dB. So the unit voice in each class is at the
  class loudness.
- **Effects bus (crowd).** With n effects playing (n above 2), the bus gain
  is the square root of 2/n: 4 effects are 3 dB quieter each, 6 effects
  4.8 dB. It goes down in about 1 ms and comes back in about 50 ms.
- **Music bus.** -6.8 dB, so that the reference song (pad-test `check`) at
  trim 0 is at the music loudness. A song's `trim` moves it to the target.
- **Duck.** The level class sets it (see the table).
- **High-pass.** Fourth-order Butterworth at 80 Hz: flat above, 24 dB for
  each octave below.
- **Limiter.** A compressor from -2 dBFS, ratio 20, attack 1 ms, release
  100 ms, then a soft clipper that is straight below -3 dBFS and stops at
  -1.3 dBFS. No sound alone reaches the limiter; it acts only when sounds pile
  up.
- **Trim.** A `trim` is in dB, from -12 to 12. The meter tells the trim that
  puts a sound at its target.

### How to measure

```
just measure-audio              # all games
just measure-audio pad-test     # one game
just measure-audio --cross-check
```

The meter renders each song and each effect through the kit's own mixer in
an `OfflineAudioContext` at 48 kHz, in a headless Chromium. For each game it
prints:

- Each effect of the game's `sound.js` (and each kit effect that it
  replaces): length, peak loudness, target, true peak, trim, result. A
  failed loudness says the trim to set.
- Each song: loudness (and at the top intensity), true peak, sub-bass, the
  loop (length, and the jump between two samples at the loop point against
  the largest jump in the song), timing (notes off the grid), and the
  loudness and true peak of each channel alone.
- The worst case: the loudest song at its top intensity with every effect
  started at one time, as many times as its limit lets it. It shows the true
  peak before and after the limiter, and the limiter's reduction.

It also prints the calibration of the mixer, the kit's own effects, the
ducking of the reference song, and a test of the scheduler on a real audio
clock while the page stops for 100 ms at a time. It exits with status 1 when
a check fails.

Requirements: Node 20 or later and Playwright with its Chromium. If Node
cannot import `playwright`, set `PLAYWRIGHT_FROM` to a folder whose
`node_modules` has it; the script tells what to install. `--cross-check`
also needs ffmpeg with the `ebur128` filter (Fedora: `dnf install
ffmpeg-free`). It measures each song and the worst case again with ffmpeg and
fails if the two differ by more than 0.5 LU or 0.5 dB.

## Composing for small speakers

- **Register.** The lead is in octaves 4 to 6 (C4 to B6). The bass is in
  octaves 2 and 3, from A2 up. A small speaker makes the bass from its
  harmonics, so a bass on a pulse or triangle wave sounds full there.
- **No sub-bass.** No tone goes below A2 (110 Hz); `Kit.sound.define()`
  refuses it, also at the end of a slide or an arpeggio. A kick drum is a
  triangle that slides down to A2, for example A4 with `slide: -24`. Noise
  is free: its note is its brightness.
- **Balance.** The lead is the loudest channel; the meter fails a channel
  that is louder alone than the lead. Good values, from the reference song:
  lead -19.7, bass -24.3, drums -28.8, arpeggio (layer 1) -29.5 LUFS alone.
- **Density.** Four channels play most of the time: lead, bass, drums and
  one more. More channels make mud on a small speaker and leave no space for
  the effects. Use a layer for the more intense part.
- **Waves.** `pulse25` for a lead. `pulse12` is thin and bright: harmony and
  arpeggios. `pulse50` is hollow: a second lead or a soft bass. `triangle`
  for a bass and for kick drums. `noise` for snares and hats, `metal` for a
  buzzing, pitched noise.
- **Effects need space.** Effects are pulses around 500 Hz to 3 kHz.
  Leave gaps in the lead line, and do not hold a loud high note for many
  bars.
- **Tempo.** 110 to 170 beats a minute fits arcade games.

### The loop

- A game's main song loops. One pass of the loop is 20 to 90 s, so that it
  does not tire the ear in a 1-minute round and is not too long to learn.
- `loop` is an index in the order list. The patterns before it are an intro
  and play once; then the order list from `loop` to its end repeats.
- A note that sounds at the end of the loop continues into the start of the
  loop until the next note of its channel. So write the last bar to lead into
  the first bar of the loop, as a musician would.
- The meter looks for a click at the loop point. Each note has its own
  attack and release, so a loop point on a pattern edge does not click.
- A jingle (a win, a game over) is a song with `loop: null`: it plays once.

### What each game event sounds like

| Event | Class | Kind |
| --- | --- | --- |
| A player joins | `ui` | `join` (kit): two quick rising notes, one step higher for each player. |
| Countdown | `ui` | `count` (kit): one short blip each second, all on one note. |
| The round starts | `reward` | `go` (kit): a fast rising major arpeggio that ends on a held note. |
| Score, pickup | `reward` | A bright, short rising interval (a fourth or a fifth), 0.3 s or less. Use `vary` and `pitch`. |
| Hit, crash, out | `impact` | A noise burst with a falling tone, 0.4 s or less. With a hitstop and a shake. |
| Timer warning | `ui` | `warn` (kit): a high, short tick each second of the last 10 s. Set `Kit.music.intensity(1)` at the same time. |
| Lose | `impact` | A falling phrase in minor, or a falling slide. Sad, not harsh. |
| Win | `big` | `win` (kit): a short major fanfare. Or a jingle song; stop the round song first. |

A game can replace a kit effect: it defines an effect of the same name in
its `sound.js`. Keep the kind of the event, so that the cabinet stays
consistent.

## Feel

| Quantity | Value |
| --- | --- |
| Hitstop | 50 ms, 83 ms, 133 ms; 200 ms at most |
| Coyote time | 100 ms |
| Jump buffer | 120 ms |
| Input buffer | 100 ms |
| Shake | 4 px at most, half gone in 60 ms |
| Flash | 60 % opacity at most, 3 in a second at most |

- **Hitstop.** After a hit, the world stops for 3 steps (light, a ball
  hit), 5 steps (medium, a crash) or 8 steps (heavy, a player is out or the
  round ends). The effects, the shake and the music go on. Reason: the stop
  gives the hit weight and lets the eye see it.
- **Coyote time.** A ground jump still works for 100 ms (6 steps) after the
  feet leave the edge. Reason: a player presses at the edge, and the eye is
  slower than the step.
- **Jump buffer.** A jump pressed up to 120 ms (7 steps) before the feet land
  happens in the step they land. Reason: a player presses before the
  landing, and a lost press feels like a broken button.
- **Input buffer.** Any other action pressed up to 100 ms too early (for
  example while an animation ends) still happens.
- **Shake.** 4 game pixels at most; it goes away by half each 60 ms. Use
  1 to 2 px for a small hit and 3 to 4 px for a big one. Shake the world, not
  the score and the text. Reason: more shake makes the screen hard to read
  across the room.
- **Flash.** 60 % opacity at most and 3 flashes in a second at most, for
  players who are sensitive to flashing light. The kit leaves out a flash
  that comes too soon.
- **Squash and stretch.** Stretch on a jump (-0.2 to -0.3), squash on a
  landing (0.2 to 0.4). The shape keeps its area.
- **Interpolation.** Mark each moving body at the start of its step and
  draw it with `Kit.feel.drawX()` and `drawY()`, so that it moves smoothly
  on a display that is not 60 Hz.
- **Sound with the action.** The sound of an event starts in the step of
  the event, also in a hitstop. The effect's class matches the size of the
  hitstop and the shake: `action` with no or a light stop, `impact` with a
  medium or heavy stop and a shake, `big` with a heavy stop and a flash.

### The loop of the kit

`Kit.run(update, draw)` calls `update(dt)` in fixed steps of 1/60 s and
`draw(alpha)` once a frame:

- A frame within 2 ms of a whole number of steps counts as exact, so a 60 Hz
  display gets one step in each frame, never 0 or 2.
- A 120 Hz display gets a step every second frame, a 50 Hz display one or
  two. `alpha` (0 to 1) tells how far the time is between two steps.
- A slow frame runs 5 steps at most and drops the rest of the time, so a
  slow computer does not fall further behind.
- The kit reads the gamepads each frame and the keyboard on each key. A
  button that goes down and up between two steps is still `pressed` in the
  next step, once.

## API

### Sound

```js
// sound.js of the game
Kit.sound.define({
  effects: {
    jump: { level: 'action', vary: 0.2, wave: 'pulse25', note: 'C5', slide: 12, length: 0.12, decay: 0.12, sustain: 0.4 },
    crash: { level: 'impact', trim: -1, parts: [
      { wave: 'noise', note: 'C7', length: 0.25, decay: 0.25, sustain: 0 },
      { wave: 'pulse25', note: 'E4', at: 0, length: 0.25, slide: -19, decay: 0.25, sustain: 0 },
    ] },
  },
  songs: { main: song },
});

// game.js
Kit.sound.play('jump', { pitch: 2 * player.index });   // pitch in semitones
Kit.music.play('main');          // from its start; the song that plays fades out in 0.3 s
Kit.music.play('main');          // the same song again: it goes on
Kit.music.intensity(1);          // the channels of layer 1 come in
Kit.music.stop(0.5);             // fade out over 0.5 s
Kit.music.playing;               // 'main', or null
```

`Kit.sound.play(name, options)`: `pitch` (semitones), `pan` (-1 left to 1
right). Games do not pan: the cabinet can have one speaker. An unknown name
throws an error.

**A part** (an instrument, or a part of an effect) has these fields:

| Field | Default | Meaning |
| --- | --- | --- |
| `wave` | (needed) | `pulse12`, `pulse25`, `pulse50`, `triangle`, `noise`, `metal`. |
| `note` | | `'C#5'` or a frequency in Hz. Needed in an effect and in a drum. |
| `volume` | 1 | 0 to 1. |
| `attack`, `decay`, `release` | 0.002, 0, 0.02 | Seconds. |
| `sustain` | 1 | The level after the decay, 0 to 1. A value below 1 needs a `decay`. With 0 the note stops after the decay. |
| `slide` | 0 | Semitones to slide (negative is down). |
| `slideTime` | the note | Seconds of the slide. |
| `arp` | | Semitones of an arpeggio, for example `[0, 4, 7]`. |
| `arpRate` | 30 | Notes of the arpeggio in a second. |
| `vibrato` | | `[depth in semitones, rate in Hz]`, for example `[0.15, 6]`. |
| `vibratoDelay` | 0 | Seconds before the vibrato starts. |
| `at`, `length` | | Effect parts only: the start and the length in seconds. A part starts where the part before it stops, unless it gives `at`. |

**An effect** has the fields of one part, or a list of `parts`, and:
`level` (needed: a class), `trim` (dB), `vary` (semitones of random pitch,
up to 1), `priority`, `limit` and `gap` (seconds; these three come from the
class and the standard).

**A song:**

```js
const song = {
  tempo: 150,          // beats in a minute
  rows: 4,             // rows in a beat (4: a row is a 16th note)
  trim: 0,             // dB; the meter tells it
  instruments: {
    lead: { wave: 'pulse25', decay: 0.3, sustain: 0.75, vibrato: [0.15, 6], vibratoDelay: 0.2 },
    bass: { wave: 'triangle', volume: 0.5 },
    k: { wave: 'triangle', note: 'A4', slide: -24, slideTime: 0.08, decay: 0.09, sustain: 0 },
    h: { wave: 'noise', note: 'C8', volume: 0.35, decay: 0.03, sustain: 0 },
  },
  channels: {
    lead: { instrument: 'lead', role: 'lead' },
    bass: { instrument: 'bass', role: 'bass' },
    drums: { role: 'drums' },
    fast: { role: 'drums', layer: 1 },   // plays at intensity 1 and higher
  },
  patterns: {
    a: {
      lead: 'A4 . . . D5 . . . | F5 . E5 . D5 . . -',
      bass: 'D3 . D4 . D3 . D4 . | D3 . D4 . D3 . D4 .',
      drums: 'k . h . k . h . | k . h . k . h h',
      fast: 'h h h h h h h h | h h h h h h h h',
    },
  },
  order: ['a', 'a'],
  loop: 0,             // index in order; null plays once
};
```

Row tokens: `C4` a note with the channel's instrument, `C4:bass` a note
with another instrument, `C4>E4` a note that slides to E4 in one row, `k`
an instrument at its own note (a drum), `.` nothing (a note goes on), `-`
the note stops. `|` is only for the eye. All channels of a pattern have the
same number of rows; a channel that is not in a pattern does nothing in it.
`role` is `lead`, `harmony`, `bass` or `drums`.

### Feel

```js
const stop = Kit.feel.hitstop();
const jump = Kit.feel.jump();               // coyote time and jump buffer
const fx = Kit.effects();                   // particles, pops, shake, flash
const body = { x: 40, y: 100, vy: 0, grounded: true };

function update(dt) {
  fx.update(dt);                            // effects move in a hitstop too
  if (stop.update(dt)) return;              // the world is stopped
  Kit.feel.mark(body);                      // before the body moves
  if (jump.update(dt, body.grounded, Kit.inputs[0].mainPressed)) {
    body.vy = -JUMP_SPEED;
    Kit.sound.play('jump');
  }
  // ... move the body; on a hit:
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
| `jump(options)` | `update(dt, grounded, pressed)` is true in the step the ground jump starts. Options: `coyote`, `buffer` in seconds. |
| `coyote(seconds)` | `observe(grounded)`, `ready`, `use()`, `update(dt)`. |
| `buffer(seconds)` | `press()`, `ready`, `take()`, `clear()`, `update(dt)`. |
| `shake()` | `add(pixels)`, `update(dt)`, `x`, `y`. `Kit.effects()` has one. |
| `flash()` | `start(color, seconds)`, `update(dt)`, `draw(ctx, w, h)`. `Kit.effects()` has one: `fx.flash(color)`. |
| `squash()` | `hit(amount)`, `update(dt)`, `x`, `y` (scale factors). |
| `mark(body)`, `drawX(body, alpha)`, `drawY(body, alpha)` | Interpolation. Mark again after a jump to a new place. |
| `ease.*` | `linear`, `inQuad`, `outQuad`, `inOutQuad`, `outCubic`, `inOutSine`, `outBack`, `outElastic`. |
| `lerp`, `clamp`, `approach` | Small math. |

### Input

`Kit.inputs[player]` has `x` and `y` (-1, 0 or 1), `buttons[i]` (down
now), `pressed[i]` (went down; true for one step), `main` and `mainPressed`
(button 0), and `pad` (the gamepad). On a computer, Player 1 has the arrows,
Space for button 0 and the digit keys for the button of that index; Player
2 has W, A, S, D, F (button 0) and G (button 1).

## Limits and errors to avoid

- `Kit.sound.define()` checks the data when the page loads, and throws an
  error that names the field. Look at the console after each change.
- No sound plays before the first key or button press on a computer: the
  browser needs an input. The kiosk plays at once. In a demo
  (`navigator.arcade.attract`) all sound calls do nothing and the kit makes
  no audio context.
- Do not play an effect in each step for a sound that goes on. The same
  effect starts at most once in 30 ms, and copies over its limit stop the
  oldest. Use a long effect or a song channel.
- For four players, give each one a `pitch` instead of a new effect name.
- An effect shorter than 100 ms measures quieter, because peak loudness is
  over 100 ms. Make it 80 ms or longer, or set the trim that the meter tells.
- Noise has a high true peak for its loudness. Watch the true peak of
  `impact` and `big` effects with noise.
- A song plays on the audio clock, 150 ms ahead of time. A change of
  intensity or a stop comes at once; a note that is already on the clock
  still plays, quietly.
- Do not make an `AudioContext` or audio nodes in a game. All sound goes
  through the kit, so that the mixer and the meter see it.
- Mark each moving body in each step. A body that is not marked in a step
  draws at its position, with no interpolation.
- Update the effects (`fx.update(dt)`) before the hitstop's `return`, or
  the shake and the particles stop too.
