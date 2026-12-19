# Sound and feel

This document tells a game author how a sample game sounds and how it feels
to play. It gives the levels of the music and the effects, the rules for
composing for the cabinet's small speakers, the song format of the kit, the
windows and limits of the feel tools, and the API of the kit.
`just measure-audio` measures each game and the menu against the sound
rules, `just render-audio` writes the songs to WAV files to listen to, and
`just check` tests the kit and the feel tools.

## Principles

- **The kit sets the level, not the author.** Each effect has a level class,
  and the class sets its loudness. The mixer, the limiter and the ducking are
  fixed. So all games have the same balance, and a new effect is near its
  level before anyone measures it.
- **Measure; do not trust your ears or a laptop.** The cabinet's speakers
  and amplifier are not the speakers of the computer that you compose on.
  The meter renders each sound through the real mixer and gives numbers. A
  number outside the standard fails the meter. The same data gives the same
  numbers in each run.
- **Small speakers set the limits.** The speakers do not play deep bass, and
  they can be wired as one channel. So the master cuts below 80 Hz, a low
  note must get its weight from its harmonics, and a song must sound right
  when its two channels play as one.
- **The action comes first.** An effect tells a player what happened. The
  music goes down under important effects, and many effects at one time get
  quieter each, so a player always hears the event.
- **The song clock is the game clock.** A count, a round clock and the
  ticks of the last seconds follow the beat of the song on the audio clock.
  So a sound that belongs on a beat is on the beat, on any display.
- **Sound design has its own fine clock.** Tables and kills count in ticks
  of 5.6 ms on the audio clock, not in rows. So a 10 ms blip is the same in a
  slow song and a fast one.
- **The same input feels the same in every game.** The kit gives the same
  hitstop, coyote time, buffers and shake to all games. A player who learns
  one game knows how the others react.
- **Fixed steps, smooth frames.** The game moves in fixed steps of 1/60 s,
  so the rules are the same on any display. The frame draws between two
  steps, so motion is smooth at 50, 60 or 120 Hz.
- **A sound failure never stops a game.** When the browser refuses a sound
  call, the kit turns the sound of the page off, logs the error once, and
  the game and its song clock go on.

## The kit

The kit is the shared code of the sample games. Its one source is
`games/.kit/`. `just kit` (`scripts/sync-kit.sh`) copies it into each game
folder, because a game folder must work alone. `just check` fails when a copy
is not the same as the source. Change the kit in `games/.kit/` only.

| File | Content |
| --- | --- |
| `kit-audio.js` | `Kit.sound` and `Kit.music`: the mixer, the chip and synth voices, the song sequencer and its clock, the effects, the standard's numbers. |
| `kit-feel.js` | `Kit.feel`: hitstop, shake, flash, squash and stretch, coyote time, buffers, easing, interpolation. |
| `kit-keys.js` | Keyboard bindings and control hints for the games and the menu. |
| `kit.js` | `Kit`: the screen, the pixel font, input, the lobby, the panel map, the effects set, the loop. |
| `tests/` | Tests that `just check` runs in Node. They are not copied. |

A game folder has its own `sound.js`: its songs and effects, as data. Its
`index.html` loads the files in this order:

```html
<script src="kit-audio.js"></script>
<script src="kit-feel.js"></script>
<script src="kit-keys.js"></script>
<script src="kit.js"></script>
<script src="sound.js"></script>
<script src="game.js"></script>
```

These are classic scripts: all of them share one global scope. A `const` or
a function at the top level of `sound.js` has the same scope as the names of
`game.js`, and two equal names stop the page with an error. So put the data
of `sound.js` inside a function, `(() => { ... })();`, or give its names a
prefix.

A game's own tests are in `games/<game>/tests/`. `just check` runs each
`*.test.mjs` file there. A test that takes more than some seconds is a slow
test: name it `*.slow.mjs`, and `just check-slow` runs it.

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
| Lowest note | A2 (110 Hz); C2 (65 Hz) for a wave with 30 % or less of its energy in the fundamental |
| Sub-bass | -15 dB or lower |
| Mono sum | 2 dB lost at most |
| Tick of sound design | 5.56 ms (180 a second) |
| Song loop | 20 to 90 s |
| Channels in a song | 6 or fewer |

### Level classes

| Class | Peak loudness | Priority | Limit | Music down | Use for |
| --- | --- | --- | --- | --- | --- |
| `texture` | -26 LUFS | 0 | 3 | 0 dB | Sound that repeats many times a second: a footstep, a paint tick. |
| `ui` | -18 LUFS | 1 | 2 | 0 dB | A join, a countdown, a timer tick, a menu move, a landing. |
| `action` | -16 LUFS | 2 | 3 | 0 dB | What a player does often: a jump, a throw, a hit of a ball. |
| `reward` | -14 LUFS | 3 | 3 | 0 dB | A point, a pickup, the start of a round. |
| `impact` | -13 LUFS | 4 | 2 | 3 dB | A crash, a hit that hurts, a big pickup with a hitstop, a player is out. |
| `big` | -12 LUFS | 5 | 1 | 6 dB | A win, the end of a round. |

- **Priority.** When 6 effects play, a new effect takes the voice of the
  effect with the lowest priority, if that priority is not higher than its
  own. Else the new effect does not play.
- **Limit.** When this many copies of one effect play, a new copy stops the
  oldest copy.
- **Music down.** The music goes down by this much while the effect plays,
  and comes back in about 0.3 s.
- **Texture.** A sound that repeats 5 to 20 times a second must be much
  quieter than a single event, or it becomes a second song. So the texture
  class is 8 dB under `ui`, has the lowest priority, and does not count in
  the crowd of the effects bus (see "Gain structure").
- **Short effects.** Peak loudness takes 100 ms, so an effect of 30 ms
  measures about 5 dB quieter than the same tone for 100 ms. That is near to
  how the ear hears a short sound, so the meter keeps the 100 ms window, and
  a short tick gets a larger trim (up to about 9 dB). Its true peak must
  still be -2 dBFS or lower.

### Gain structure

```
voices -> effect gain (class + trim) -> effects bus (crowd) ------------------------\
voices -> channel gain (layer) [-> pan] [-> pump] -> song gain (trim) -> music bus -> duck -+-> master
master -> high-pass 80 Hz -> limiter -> safety clipper -> speakers
```

- **Voice.** Every wave at volume 1 has the same RMS level, 0.25
  (-12 dBFS). The **unit voice** (a 25 % pulse at A4, volume 1) has a peak
  loudness of -11.7 LUFS. `volume` (0 to 1) sets a part's level in its sound.
- **Effect gain.** The class loudness minus the unit voice, plus the
  effect's `trim`: `texture` -14.3 dB, `ui` -6.3 dB, `action` -4.3 dB,
  `reward` -2.3 dB, `impact` -1.3 dB, `big` -0.3 dB. So the unit voice in
  each class is at the class loudness.
- **Effects bus (crowd).** With n effects playing (n above 2), the bus gain
  is the square root of 2/n: 4 effects are 3 dB quieter each, 6 effects
  4.8 dB. It goes down in about 1 ms and comes back in about 50 ms. Texture
  effects do not count.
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

### Stereo and the mono sum

The cabinet's two speakers can be wired as one channel, and a player stands
between them. So the meter measures each song on the mono sum, and fails a
song that loses more than 2 dB when its channels play as one.

- Pan is allowed in a song: a channel's `pan`, and a table's pan column (a
  "flick": left, right, middle in the first ticks of a note).
- A pair of the same line, hard left and hard right, sums well: also with a
  different pulse width on each side.
- Two different lines, hard left and hard right, lose about 3 dB in one
  speaker each. Keep such a pair quieter than the lead; the meter tells the
  loss of the song.
- Do not use phase tricks (the same wave inverted on one side): they cancel
  in one speaker.
- Effects do not pan: an effect tells an event, and the event must be heard
  from both speakers. Gamepad Test pans its speaker tones only.

### How to measure and listen

```
just measure-audio              # all games and the menu
just measure-audio pad-test     # one game
just measure-audio menu         # the menu's effects
just measure-audio --cross-check
just render-audio rooftop-dash  # the songs as WAV files in out/audio/rooftop-dash/
just render-audio --effects     # also each effect
```

The meter renders each song and each effect through the kit's own mixer in
an `OfflineAudioContext` at 48 kHz, in a headless Chromium. The random
numbers of `vary` come from a fixed seed in a render, so each run gives the
same numbers. For each game it prints:

- Each effect of the game's `sound.js` (and each kit effect that it
  replaces): length, peak loudness, target, true peak, trim, result. A
  failed loudness says the trim to set.
- Each song: loudness (and at the top intensity), true peak, the mono sum,
  sub-bass, the loop (length, and the jump between two samples at the loop
  point against the largest jump in the song), timing (each note against its
  place on the grid, with swing, steps inside a row and the tempo of each
  pattern), the most notes that sound at one time (24 at most, for the Pi),
  and the loudness and true peak of each channel alone.
- The worst case: the loudest song at its top intensity with every effect
  started at one time, as many times as its limit lets it. It shows the true
  peak before and after the limiter, and the limiter's reduction.

It also prints the calibration of the mixer, the kit's own effects, the
ducking of the reference song, a test of the scheduler on a real audio clock
while the page stops for 100 ms at a time, and the menu's effects (see
`docs/design-system.md`, "Sound"). It exits with status 1 when a check fails.

`just render-audio` renders each song through the real mixer (with the
high-pass and the limiter) into `out/audio/<game>/<song>.wav`. A song that
loops plays its intro and then its loop two times, so that the loop point is
heard. A song with layers also gives `<song>-top.wav` at its top intensity.

Requirements: Node 20 or later and Playwright with its Chromium. If Node
cannot import `playwright`, set `PLAYWRIGHT_FROM` to a folder whose
`node_modules` has it; the script tells what to install. `--cross-check`
also needs ffmpeg with the `ebur128` filter (Fedora: `dnf install
ffmpeg-free`). It measures each song and the worst case again with ffmpeg and
fails if the two differ by more than 0.5 LU or 0.5 dB.

## Composing for small speakers

- **Register.** The lead is in octaves 4 to 6 (C4 to B6). The bass is in
  octaves 2 and 3.
- **Weight from harmonics.** The speakers play little below 150 Hz, and the
  master cuts below 80 Hz. A bass that sounds big on them has strong
  harmonics in 150 to 800 Hz. A triangle or a 50 % pulse has almost all its
  energy in the fundamental: it may not go below A2, and below about C3 it
  sounds thin. A 12.5 % pulse (27 % in the fundamental) or a synth wave with
  strong harmonics may go down to C2: the speaker plays its harmonics, and
  the ear hears the low note. `Kit.sound.define()` refuses a note that breaks
  this rule, also at the end of a slide, an arpeggio or a table.
  `Kit.sound.WAVE_SHARES` gives the part of each wave's energy in its
  fundamental: pulse12 27 %, pulse25 54 %, pulse50 81 %, triangle 98 %.
- **No sub-bass.** A kick is a near-sine that drops fast to A2 (about
  110 Hz) in 60 to 90 ms, with a short noise click for its attack. Noise is
  free: its note is its brightness.
- **Balance.** The lead is the loudest channel; the meter fails a channel
  that is louder alone than the lead. Good values, from the reference song:
  lead -19.7, bass -24.3, drums -28.8, arpeggio (layer 1) -29.5 LUFS alone.
  A song that is centered on its bass can have its bass near the lead.
- **Density.** Four parts play most of the time: lead, bass, drums and one
  more. More parts make mud on a small speaker and leave no space for the
  effects. Use a layer for the more intense part.
- **Waves.** `pulse25` for a lead. `pulse12` is thin and bright: harmony,
  arpeggios, a pulse bass. `pulse50` is hollow: a second lead. `triangle`
  for a soft bass and a kick. `synth` for a gritty bass and plucks. `noise`
  for snares, claps and hats; `metal` for a buzzing, pitched noise.
- **Effects need space.** Effects are pulses around 500 Hz to 3 kHz.
  Leave gaps in the lead line, and do not hold a loud high note for many
  bars.
- **Tempo.** 110 to 170 beats a minute fits arcade games.

### A bass like modern Game Boy dance music

The style is centered on the bass: a gritty wave bass on most 16ths, cut by
the kick; a thin pulse bass above it with a "bite" of pulse width; a kick
that is a fast pitch drop with a click. In this engine (Gamepad Test's song
`groove` uses all of it):

```js
tables: {
  bite: { duty: [0.125, 0.25, 0.5, 0.25], volume: [1, 0.9, 0.75, 0.6], ticks: 4 },     // 67 ms
  drop: { pitch: [26, 19, 14, 10, 7, 5, 3, 2, 1, 0], volume: [1, 1, 0.95, 0.85, 0.7, 0.55, 0.4, 0.25, 0.12, 0], ticks: 2, kill: 16 },
  zip: { transpose: [12, 0, 12, 24, 0], ticks: 2 },                                    // an octave zip of 55 ms
},
instruments: {
  // A static wave with 10 % in the fundamental: it may play F2.
  bass: { wave: 'synth', decay: 0.2, sustain: 0.7, release: 0.01,
    synth: { base: 'saw', filter: 'bandpass', cutoff: 0.55, resonance: 0.5, drive: 0.5, frames: 1 } },
  pulse: { wave: 'pulse12', table: 'bite', release: 0.01 },
  k: { wave: 'triangle', note: 'A2', table: 'drop', release: 0.005, with: 'click' },   // killed at 89 ms
  click: { wave: 'noise', note: 'C8', volume: 0.5, envelope: [[1, 0.001], [0, 0.025]] },
},
channels: {
  bass: { instrument: 'bass', role: 'bass', choke: { by: 'drums', instrument: 'k' } },  // the kick cuts the bass
  left: { instrument: 'pulse', role: 'bass', pan: -1 },
  drums: { role: 'drums' },
},
// The bass rests where the kick is, and comes back one 16th later with a fresh attack:
//   drums: 'k . h . c . k h ...'
//   bass:  '- A2 A2 A3=0.5 A2 . - C3 ...'
```

### The loop

- A game's main song loops. One pass of the loop is 20 to 90 s, so that it
  does not tire the ear in a 1-minute round and is not too long to learn.
- `loop` is an index in the order list. The items before it are an intro
  and play once; then the order list from `loop` to its end repeats.
- A note that sounds at the end of the loop continues into the start of the
  loop until the next note of its channel. So write the last bar to lead into
  the first bar of the loop, as a musician would.
- The meter looks for a click at the loop point. Each note has its own
  attack and release, so a loop point on a pattern edge does not click.
- A jingle (a win, a game over) is a song with `loop: null`: it plays once.

## The song format

A song is plain data. `Kit.sound.define()` checks it when the page loads
and throws an error that names the field.

```js
const song = {
  tempo: 120,          // beats in a minute
  rows: 4,             // rows in a beat (4: a row is a 16th note)
  swing: 0,            // 0 to 0.5: the second row of each pair comes later by this part of a row
  trim: 0,             // dB; the meter tells it
  tables: { ... },     // named tables (see "Tables")
  instruments: { ... },
  channels: { ... },   // 6 at most
  patterns: { ... },
  order: ['intro', 'a*2', 'b/fill', 'a+5!arp'],
  loop: 1,             // index in order; null plays once
};
```

### Rows and steps

A channel of a pattern is a string of rows. `|` is only for the eye. All
channels of a pattern have the same number of rows; a channel that is not in
a pattern does nothing in it (a note that sounds goes on).

| Row | Meaning |
| --- | --- |
| `.` | Nothing: a note that sounds goes on. |
| `-` | The note stops. |
| `C4` | A note with the channel's instrument. `C#4`, `Bb3`. |
| `C4:bass` | A note with another instrument. |
| `k` | An instrument at its own note (a drum). |
| `C4>E4` | A note that slides to E4 (over the instrument's `glide`, or one row). |
| `~E4` | Legato: the note that sounds goes to E4, with no new attack (over `glide`). |
| `C5,D5,E5` | Steps that share the row equally: grace notes, runs, rolls (`s,s`), a cut (`C5,-`). |

After the note or the instrument, marks change one note:

| Mark | Meaning | Example |
| --- | --- | --- |
| `+chord` | Play a chord as a fast arpeggio (the instrument's `arpRate` and `arpMode`). | `A4+m7` |
| `@table` | Use this table for this note: also a pan for one note. | `A2@zip` |
| `%n` | Volume in percent of the instrument's (0 to 200): an accent or a ghost note. | `A3%40` |
| `=n` | Length in rows (staccato, or longer than the next step). | `C5=0.5` |
| `=nt` | Kill: the note stops after n ticks (5.6 ms each). | `A2=12t` |
| `^n` | Bend into the note from n semitones below (negative: above). The pitch moves fast at first and settles in about 90 ms. | `D5^2` |
| `_n` | Fall n semitones off the end of the note. The fall starts slow, speeds up, and goes on while the note fades (a release of 180 ms or more), so the note never rests on the low pitch. | `G5_5` |
| `*` | Vibrato on this note. | `E5*` |

Chords: `maj`, `min`, `dim`, `aug`, `sus2`, `sus4`, `5`, `oct`, `6`, `m6`,
`7`, `maj7`, `m7`, `m7b5`, `dim7`, `9`, `maj9`, `m9`, `add9`, `trill` (a
whole tone), `mtrill` (a semitone).

### Instruments

An instrument (and a part of an effect) has these fields:

| Field | Default | Meaning |
| --- | --- | --- |
| `wave` | (needed) | `pulse12`, `pulse25`, `pulse50`, `triangle`, `noise`, `metal`, `synth`. |
| `note` | | `'C#5'` or a frequency in Hz. Needed in an effect and in a drum. |
| `volume` | 1 | 0 to 1. |
| `attack`, `decay`, `release` | 0.002, 0, 0.02 | Seconds. A release of 0 is a hard gate of 1 ms. |
| `sustain` | 1 | The level after the decay, 0 to 1. A value below 1 needs a `decay`. With 0 the note stops after the decay. |
| `envelope` | | Stages `[[level, seconds], ...]` from 0, in place of attack, decay and sustain. A clap: `[[1, 0.001], [0.35, 0.02], [0, 0.18]]`. |
| `table` | | A table (see "Tables"), or the name of one of the song's tables. |
| `slide` | 0 | Semitones to slide (negative is down). |
| `slideTime` | the note | Seconds of the slide. |
| `glide` | 0 | Seconds of a slide in a row (`>`), of a legato step (`~`) and of a bend (`^`). |
| `arp` | | Semitones of an arpeggio, for example `[0, 4, 7]`. |
| `arpRate` | 30 | Notes of the arpeggio (and of a `+chord`) in a second. |
| `arpMode` | `up` | `up`, `down` or `updown`. |
| `vibrato` | | `[depth in semitones, rate in Hz]`, for example `[0.15, 6]`. |
| `vibratoDelay` | 0 | Seconds before the vibrato starts. |
| `synth` | | The synth wave of `wave: 'synth'` (see "Synth waves"). |
| `waves` | | Own waves of `wave: 'synth'`: lists of 32 values from 0 to 15. |
| `with` | | Song instruments only: another instrument that sounds with each note (a kick's click). |
| `at`, `length` | | Effect parts only: the start and the length in seconds. A part starts where the part before it stops, unless it gives `at`. |

### Tables

A table is a short sequence of values that a note steps through, as the
table of a tracker. One mechanism gives arpeggios, octave blips at the
attack, kick pitch drops, pulse-width "bites" and sweeps, volume plucks and
pan flicks. A table counts in **ticks** of 1/180 s (5.6 ms) on the audio
clock: the same in any song, at any tempo.

| Field | Default | Meaning |
| --- | --- | --- |
| `transpose` | | Whole semitones for each step: `[12, 0]` is an octave blip. |
| `pitch` | | Semitones (with fractions) for each step: a pitch drop, a bend, a vibrato. |
| `volume` | | 0 to 1 for each step: a pluck, a ghost, a swell. It replaces the envelope. |
| `duty` | | The pulse width for each step, 0.05 to 0.5 (pulse waves only). A thinner pulse is quieter, as on a chip. |
| `wave` | | The index of a synth wave for each step (synth only). |
| `pan` | | -1 (left) to 1 (right) for each step. |
| `ticks` | 3 | Ticks of one step: 1 is 5.6 ms, 3 is 17 ms, 6 is 33 ms. |
| `loop` | null | The step that the columns go back to after their end: a number for all columns, or `{ column: step }`, so that columns loop at different lengths. null holds the last value. |
| `kill` | | The note stops this many ticks after its start. |

The values of all columns change together at each step. A column that ends
holds its last value. Examples:

```js
zip: { transpose: [12, 0, 12, 24, 0], ticks: 2 },            // an octave zip of 55 ms
bite: { duty: [0.125, 0.25, 0.5, 0.25], ticks: 4 },          // a pulse-width bite of 67 ms, then 25 %
shimmer: { transpose: [0, 3], ticks: 6, loop: 0 },           // a minor-third trill at 15 Hz
flick: { pan: [-0.6, 0.6, 0], ticks: 1 },                    // left, right, middle in 17 ms
swell: { volume: [0, 0, 0.3, 0.7, 1], ticks: 4 },            // a note that grows after the kick
```

### Synth waves

`wave: 'synth'` plays single-cycle waves of 32 samples, as the wave channel
of the Game Boy does. The kit makes the waves once, when the song is
defined, and renders each note into one buffer, so that a note is one audio
node however much it changes.

The waves come from `waves` (lists of 32 values from 0 to 15), or from a
small generator in `synth`. Each generator value is a number, or a pair
`[start, end]` that changes over the waves:

| Field | Default | Meaning |
| --- | --- | --- |
| `base` | `saw` | `saw`, `square`, `triangle` or `sine`. |
| `filter` | `lowpass` | `lowpass`, `bandpass` or `highpass`: a resonant filter. |
| `cutoff` | 1 | 0 (dark) to 1 (open). |
| `resonance` | 0 | 0 to 1. |
| `drive` | 0 | 0 to 1: clips the wave (more harmonics). |
| `shift` | 0 | -1 to 1: moves the wave up or down before the clip (even harmonics). |
| `fold` | 0 | 0 to 1: folds the wave over itself (bright, hollow). |
| `phase` | 0 | 0 to 1: compresses the start of the cycle. |
| `level` | 1 | 0 to 1. |
| `frames` | 16 | The number of waves. |
| `bits` | 4 | Steps of the values: 4 is the grit of the Game Boy; null is smooth. |
| `time` | 0.25 | Seconds from the first wave to the last over a note. |
| `loop` | `hold` | `hold`, `loop` or `pingpong`. |

A note plays the waves from the first to the last in `time` seconds, unless
its table has a wave column. A stepped wave plays stepped while 32 times its
note is below 12 kHz (up to about F#5), and smooth above, so that its steps
do not fold back into noise on high notes.

- A gritty static bass: `{ base: 'saw', filter: 'bandpass', cutoff: 0.55, resonance: 0.5, drive: 0.5, frames: 1 }` (10 % in the fundamental).
- A pluck: `{ base: 'square', filter: 'lowpass', cutoff: [0.95, 0.2], resonance: 0.7, drive: 0.5, time: 0.1 }`, with a decay to 0.
- A swell: `{ base: 'saw', cutoff: [0.15, 0.9], time: 0.3 }`, with a table volume that grows.

### Channels

| Field | Meaning |
| --- | --- |
| `instrument` | The instrument of a note with no `:name`. |
| `role` | `lead`, `harmony`, `bass` or `drums`. A key change does not move `drums`. |
| `layer` | 0 by default. The channel plays at this intensity and higher. |
| `pan` | -1 (left) to 1 (right). See "Stereo and the mono sum". |
| `echo` | `{ from, rows, volume }`: the channel plays the notes of channel `from`, `rows` later (0 for a pair at the same time), at `volume`. With an `instrument`, in that instrument. It has no rows of its own. |
| `choke` | `{ by, instrument }`: a note of channel `by` (of that instrument only, when given) cuts the note of this channel that sounds. A hard gate: the next note starts fresh. The kick and the bass of the Game Boy style. |
| `pump` | `{ by, instrument, depth, hold, release }`: a note of channel `by` lowers this channel by `depth` (0 to 1; 1 is silence) for `hold` seconds, and it comes back in `release` seconds. A smooth duck: the note goes on. |

### Patterns and the order

A pattern has the rows of its channels, and two fields of its own: `rows`
(rows in a beat in this pattern: 3 or 6 gives triplets in a song of 4) and
`tempo` (beats in a minute in this pattern: a tempo change inside a song).

An item of the order list is a pattern name with marks:

| Item | Meaning |
| --- | --- |
| `a` | The pattern `a`. |
| `a*2` | Two times. |
| `a/fill` | `a`, with the channels of the pattern `fill` over its last rows (a drum fill). |
| `a+5`, `a-12` | `a`, 5 semitones up, 12 down. Drum channels do not move. |
| `a!bass` | `a` with the channel `bass` silent (more: `a!bass!arp`). |

The marks go in this order: `a*2/fill+5!bass`.

### A worked example

Four bars in D minor that use most of the format. The bass rests where the
kick is (the choke), the stab plays chords from one note, the lead has a run
of 32nd notes, a legato turn, a bend and a fall, and its echo comes in at
the top intensity.

```js
const example = {
  tempo: 124,
  swing: 0.08,
  tables: {
    blip: { transpose: [12, 0], ticks: 2 },                            // 11 ms an octave up at the attack
    pluck: { volume: [1, 0.7, 0.45, 0.3, 0.2, 0], ticks: 3 },
    drop: { pitch: [24, 16, 10, 6, 3, 1, 0], volume: [1, 1, 0.8, 0.6, 0.4, 0.2, 0], ticks: 2, kill: 14 },
  },
  instruments: {
    lead: { wave: 'pulse25', decay: 0.15, sustain: 0.7, glide: 0.03, vibrato: [0.15, 6], vibratoDelay: 0.2 },
    bass: { wave: 'synth', table: 'blip', decay: 0.2, sustain: 0.6, release: 0.01,
      synth: { base: 'saw', filter: 'bandpass', cutoff: 0.5, resonance: 0.5, drive: 0.6, frames: 1 } },
    stab: { wave: 'pulse12', table: 'pluck', arpRate: 50 },
    k: { wave: 'triangle', note: 'A2', table: 'drop', with: 'click' },
    click: { wave: 'noise', note: 'C8', volume: 0.5, envelope: [[1, 0.001], [0, 0.02]] },
    s: { wave: 'noise', note: 'A6', envelope: [[1, 0.001], [0.3, 0.02], [0, 0.15]] },
    h: { wave: 'noise', note: 'C8', volume: 0.3, envelope: [[1, 0.001], [0, 0.03]] },
  },
  channels: {
    lead: { instrument: 'lead', role: 'lead' },
    echo: { role: 'harmony', layer: 1, echo: { from: 'lead', rows: 3, volume: 0.3 } },
    bass: { instrument: 'bass', role: 'bass', choke: { by: 'drums', instrument: 'k' } },
    stab: { instrument: 'stab', role: 'harmony' },
    drums: { role: 'drums' },
  },
  patterns: {
    a: {
      lead: 'D5 . F5 . A5 . . G5,A5 C6 . A5 . G5 ~F5 . . | E5 . . D5 . . C#5 . E5^2 . . . - . . . | F5 . A5 . D6 . . C6,D6 C6 . A5 . F5 . G5 . | A5 . . . G5_5 . . . - . F5,G5,A5 . . . . .',
      bass: '- D3 D3 D4=0.5 D3 . - F3 - D3 D3 A3 D3 D4=0.5 - C3 | - A2 A2 A3=0.5 A2 . - C#3 - A2 A2 E3 A2 A3=0.5 - A2 | - Bb2 Bb2 Bb3=0.5 Bb2 . - D3 - Bb2 Bb2 F3 Bb2 Bb3=0.5 - G2 | - A2 A2 A3=0.5 A2 . - E3 - A2 A2 E3 A2%50 A2%50 - A2>D3',
      stab: '. . D4+m7 . . . D4+m7=0.5 . . . D4+m7 . . . . . | . . A4+7 . . . A4+7=0.5 . . . A4+7 . . . . . | . . Bb4+maj7 . . . Bb4+maj7=0.5 . . . Bb4+maj7 . . . . . | . . A4+sus4 . . . A4+7 . . . A4+7 . . . . .',
      drums: 'k . h . s . k h k . h . s . k h | k . h . s . k h k . h . s . k h | k . h . s . k h k . h . s . k h | k . h . s . k h k . s,s . s s s,s s,s',
    },
  },
  order: ['a'],
  loop: 0,
};
```

## What each game event sounds like

| Event | Class | Kind |
| --- | --- | --- |
| A player joins | `ui` | `join` (kit): two quick rising notes, one step higher for each player. |
| Countdown | `ui` | `count` (kit): one short blip on each beat of the count, all on one note. |
| The round starts | `reward` | `go` (kit): a fast rising major arpeggio that ends on a held note, on the downbeat. |
| Footsteps, paint | `texture` | A short soft tick, 30 to 80 ms, under the music. |
| Landing, a knock | `ui` | A short low thump: a falling triangle with a little noise. |
| Jump | `action` | A quick rising pulse, from C5 to C6 or above, so that it is above the lead. |
| Score, pickup | `reward` | A bright, short rising interval (a fourth or a fifth), 0.3 s or less. Use `vary` and `pitch`. |
| Hit, crash, out | `impact` | A noise burst with a falling tone, 0.4 s or less. With a medium or heavy hitstop and a shake. |
| Timer warning | `ui` | `warn` (kit): a high, short tick on the beat of each second of the last 10 s. Set `Kit.music.intensity(1)` at the same time. |
| Lose | `impact` | A falling phrase in minor, or a falling slide. Sad, not harsh. |
| Win, end of a round | `big` | `win` (kit): a short major fanfare. Or a jingle song; stop the round song first. |
| Back to the lobby | `ui` | `select` (kit): two quick rising notes. |

A game can replace a kit effect: it defines an effect of the same name in
its `sound.js`. Keep the kind of the event, so that the cabinet stays
consistent. Use the same name for the same event in all games.

## The sound of the cabinet

All sample games, so that a reader sees the whole cabinet's sound in one
place.

| Game | Key | Tempo | Main loop | Songs | Effects |
| --- | --- | --- | --- | --- | --- |
| Moon Volley | F major, with jazz chords | 108, with a light swing | 80 s | main, lobby (92), kickoff, victory, defeat (84) | join, count, serve, touchdown, wall, bounce, matchPoint, select (`ui`); jump, hit, net (`action`); point (`reward`); spike, ground (`impact`) |
| Rooftop Dash | F# minor | 156, faster with the run (to 172) | 74 s (67 s at the top tempo), after a 2-bar intro | main, lobby, countin, win, over | step (`texture`); land, select (`ui`); jump, airjump, near (`action`); go, milestone, best (`reward`); fall, vent (`impact`) |
| Paint Panic | B-flat major | 120 | 48 s (after a count-in bar) | main, lobby, win, lose, draw | paint (`texture`); join, count, warn, star, tally (`ui`); go, lead (`reward`); splat (`impact`); end, crown (`big`) |
| Gamepad Test | D minor, A minor | 150, 118 | 26 s, 26 s | check (the reference), groove (the song format) | one for each class, and a speaker tone |

What each game's music is:

- **Moon Volley** is the lounge track. Its lead is sparse: a note on beats 1
  and 2, silence, and two pickups into the next bar, for three bars; the
  fourth bar drives. The bass walks, and the kick only pushes it down (a
  `pump`), because a walking bass must go on.
- **Rooftop Dash** is the bass track. The bass is the melody: a riff of five
  static, dirty wavetable voices that change from note to note, cut hard by
  the kick (kick and bass share one channel). The other voices are parts of
  the same line: short answers, and one or two square notes that join two
  bass sounds. The high voices mostly drive; a high lead sings in one
  section only.
- **Paint Panic** is the party track: a call and an answer between two
  voices, a funk bass with the kick gate (`choke`), chord stabs on the
  off-beats, and a rush in the last 10 seconds that lands on the end
  whistle's beat.

The menu has its own effects (`docs/design-system.md`, "Sound"), at the `ui`
level, so that going from the menu into a game is not a jump in loudness.

## Feel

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
- **Sound with the action.** The sound of an event starts in the step of
  the event, also in a hitstop. The effect's class matches the size of the
  hitstop and the shake: `action` with no or a light stop, `impact` with a
  medium or heavy stop and a shake, `big` with a heavy stop and a flash.
- **Input latency.** A press is used in the first step after it, and that
  step is drawn in the same frame: one step (16.7 ms) at most from the press
  to the picture.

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
- Steps follow the frames, and a display of 59.94 Hz makes 60 s of steps
  last 60.06 s. So a round clock that must stay on the beat uses the song
  clock (`Kit.music.beat`), not a count of steps.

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
Kit.sound.play('count', { quantize: 1 });              // on the next beat of the song that plays
Kit.music.play('main');          // from its start; the song that plays fades out in 0.3 s
Kit.music.play('main');          // the same song again: it goes on
Kit.music.play('main', { quantize: 4 });   // on the next bar (4 beats) of the song that plays
Kit.music.intensity(1);          // the channels of layer 1 come in
Kit.music.tempo(1.1);            // 10 % faster, from the next row that is not yet on the clock
Kit.music.beat;                  // the song's position in beats, on the audio clock
Kit.music.stop(0.5);             // fade out over 0.5 s
Kit.music.playing;               // 'main', or null
```

`Kit.sound.play(name, options)`: `pitch` (semitones), `pan` (-1 left to 1
right; games do not pan, see "Stereo and the mono sum"), `quantize` (beats:
start on the next whole multiple of this many beats of the song that plays).
An unknown name throws an error.

`Kit.music.play(name, options)`: `fade` (seconds of the fade of the song
that plays, 0.3 by default), `quantize` (beats: start on the next whole
multiple of this many beats of the song that plays, and stop that song
there). A new song plays at tempo 1. From the call on, `Kit.music.playing` is
the new song and `Kit.music.beat` is its beat, below 0 until it starts.

**The song clock.** `Kit.music.beat` is the position of the song that plays,
in beats from its first row, on the audio clock that the kit schedules the
notes on. It is below 0 before the song starts, it does not go back at the
loop, and it is null when no song plays. A song that plays once ends at the
end of its last row. In a demo the songs are silent, but their clock runs on
the page's clock, so a demo can use the beat too. To put a sound on a beat:

- In the step in which the beat passes one beat before the target, call
  `Kit.sound.play(name, { quantize: n })` or `Kit.music.play(name, {
  quantize: n })`: the sound is exactly on the beat.
- Start game events (the round, "GO!") in the step in which the beat passes
  the target. That step is late by one step (16.7 ms) at most, which the eye
  does not see.

```js
// A count of 3 beats, then the main song and the round on the next beat.
function updateCount() {
  const beat = Kit.music.beat;
  if (!queued && beat >= 2) {
    queued = true;
    Kit.music.play('main', { quantize: 1 });
    Kit.sound.play('go', { quantize: 1 });
  }
  if (Kit.music.playing === 'main' && Kit.music.beat >= 0) startRound();
}
```

**Tempo.** `Kit.music.tempo(scale)` sets the tempo of the song that plays to
`scale` times its own (0.5 to 2). The rows that are already on the clock (the
look-ahead, 150 ms) keep their time; the next rows come at the new tempo.
Tables and kills count in ticks and do not change. Change the tempo in small
steps (1 %), not in each game step.

`Kit.sound.off` is true after a sound call failed: the page has no sound,
and the game and the song clock go on.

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

### Input

`Kit.inputs[player]` has `x` and `y` (-1, 0 or 1), `buttons[i]` (down
now), `pressed[i]` (went down; true for one step), `main` and `mainPressed`
(button 0), and `pad` (the gamepad). The [keyboard layout](../README.md#play-on-a-keyboard) mirrors
both rows of cabinet buttons. Space and the top-row digits 0–5, 8 and 9
also work for P1. Use 8 and 9 for the song and speaker checks in Gamepad Test.
Keyboard input and gamepad input can drive the same player.

## Limits and errors to avoid

- `Kit.sound.define()` checks the data when the page loads, and throws an
  error that names the field. Look at the console after each change.
- No sound plays before the first key or button press on a computer: the
  browser needs an input. The kiosk plays at once. In a demo
  (`navigator.arcade.attract`) the kit makes no audio context, and the songs
  are silent with a running clock.
- Do not play an effect in each step for a sound that goes on. The same
  effect starts at most once in 30 ms, and copies over its limit stop the
  oldest. Use a long effect, a song channel, or the texture class.
- For four players, give each one a `pitch` instead of a new effect name.
- Noise has a high true peak for its loudness. Watch the true peak of
  `impact` and `big` effects with noise.
- A song plays on the audio clock, 150 ms ahead of time. A change of
  intensity or a stop comes at once; a note that is already on the clock
  still plays, quietly.
- Do not make an `AudioContext` or audio nodes in a game. All sound goes
  through the kit, so that the mixer and the meter see it.
- The kit uses only the Web Audio calls that Chromium and Firefox both have
  (no `cancelAndHoldAtTime`), so a game works in both. `just smoke` opens
  each game in both browsers.
- Mark each moving body in each step. A body that is not marked in a step
  draws at its position, with no interpolation.
- Update the effects (`fx.update(dt)`) before the hitstop's `return`, or
  the shake and the particles stop too.
- Notes cost the Pi: each note is one to four audio nodes. Fast arpeggios
  and tables cost no nodes (they change a value on the clock); a synth note
  is one node; an echo channel doubles the notes of its source. The meter
  fails a song with more than 24 notes at one time.
