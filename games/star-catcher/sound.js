// sound.js: the songs and effects of Star Catcher, as data for Kit.sound.define().
// docs/sound-and-feel.md tells the format, the level classes and the targets;
// scripts/measure-audio.mjs measures each of them.
//
// The songs are in E major at 120 beats a minute, so one beat is half a
// second and each second of the round clock falls on a beat (game.js:
// BEATS_PER_SECOND = 2). The main song is 30 bars of 4 beats: exactly one
// 60-second round of 120 beats. Its climax is the last 5 bars (10 s, from
// beat 100), when the game sets the intensity to 1; its last bar resolves to
// E on its last beat, and the chime at 0 falls on beat 120, where the loop
// would start again.
//
// The motif of the game is "a falling star that is caught": two quick notes
// that climb to a high held note (the star), a fall of 32nd notes down the
// chord (its trail), and a landing on a syncopated, accented note (the catch).
//
// - main: 30 bars, one round. A (bars 1-8): the motif, its answer, the motif
//   in sequence, and a climb to a half cadence; offbeat bass and a light kit
//   first, then the full groove and the pulse bass. A' (9-16): the motif
//   with a new end, a counter-melody in its gaps, ii-V movement and a fall
//   from the high point; a turnaround that resolves deceptively. B (17-22):
//   C-sharp minor and a Neapolitan D; the bass leads while the lead speaks in
//   fragments of the motif; then the motif in minor. Lift (23-25): bVI and
//   bVII, the motif in rising sequence, a snare riser and an 8th of silence.
//   Climax (26-30): the motif at full height with a counter in thirds and
//   sixths and a dotted-8th echo (layer 1), 16th hats, the busiest bass; the
//   last bar quotes the motif and lands on E on beat 4.
// - lobby: 12 bars (24 s), the calm relative: the motif in long notes,
//   half-time drums, a soft bass, slow sparkles. It goes from the tonic to a
//   dreamy bVI (C major) and back.
// - countdown: 1.5 bars (3 s) on the dominant, under the count; a run that
//   leads into the first note of the main song.
// - win, draw: the motif's climb over IV and V; the win lands on E, the draw
//   stays on a suspended B as a question.
(() => {
  const ROWS_IN_BAR = 16;       // 16th notes: rows 0 to 15 of a bar.

  /** Return the 16 tokens of a bar string; throw when it does not have 16. */
  function barTokens(where, text) {
    const tokens = text.split(/\s+/).filter(Boolean);
    if (tokens.length !== ROWS_IN_BAR) throw new Error(`sound.js: ${where} has ${tokens.length} rows, not ${ROWS_IN_BAR}`);
    return tokens;
  }

  // Rhythms of the sparkle part: x is the chord of the bar (or of its half),
  // X the chord with an accent, g the chord as a ghost.
  const SPARKLE = {
    lilt: 'x . . x . . x . . x . . x . x .',
    air: '. . x . . x . . . . x . . x . .',
    eights: 'x . x . x . x . x . x . x . X .',
    top: 'X . x x . x . x X . x . x x . g',
    stop: 'x . g . x . g . x . x g x g - .',
    lobby: '. . x . . . g . . . x . . . g .',
  };
  const ACCENT = { x: '', X: '%115', g: '%55' };

  /** Return one bar of the sparkle part: `rhythm` (a name in SPARKLE) with one chord, or one for each half bar. */
  function sparkle(rhythm, first, second = first) {
    return barTokens(`sparkle '${rhythm}'`, SPARKLE[rhythm])
      .map((token, row) => (ACCENT[token] === undefined ? token : `${row < 8 ? first : second}${ACCENT[token]}`))
      .join(' ');
  }

  // One bar of drums for each name. k: a kick (it cuts the bass), c: a clap,
  // h: a closed hat (ghosts at 35-45 %), o: an open hat, kx: a kick with a
  // crash (it does not cut the bass).
  const DRUMS = {
    light: 'k . h . c%45 . h h%30 k . h . c%45 . h h%30',
    groove: 'k . h h%40 c . h h%35 k . h h%40 c . o h%35',
    broken: 'k . h h%40 c . h k%85 . . k h%40 c . o h%35',
    fillA: 'k . h h%40 c . h h%40 k . h h%40 c c%60,c%70 c%80 c,c',
    fillB: 'k . h h%40 c . h h%40 k . c%60 h c c,c c%70,c%85 c,c',
    fillC: 'k . h h%40 c . h h%40 k . h h%40 c,c c%60 c%70,c%80 c%90',
    lift: 'k . h h%40 c . h h%40 k . h h%40 c h%50 c%60 h%60',
    riser: 'k . c%30 . c%40 . c%45 . c%55 c%55 c%65 c%65 c%75,c%80 c%85,c%90 - .',
    top: 'kx h%45 h h%45 c h%45 h h%45 k h%45 h k%85 c h%45 o h%45',
    drive: 'k h%45 h h%45 c h%45 h h%45 k h%45 h k%85 c h%45 o h%45',
    land: 'k . h h%40 c . h h%40 k . c%70 c%80,c%90 kx . . .',
    half: 'k . . . . . h%40 . c%60 . . . . . h%40 .',
    halfEnd: 'k . . . . . h%40 . c%60 . . . c%50 . c%60,c%70 c%80',
  };

  /**
   * Build a pattern from bars. `parts` maps a channel to its bars: a list of
   * 16-row strings; `drums` is a list of names in DRUMS. Every channel must
   * have the same number of bars.
   */
  function pattern(parts) {
    const result = {};
    for (const [channel, bars] of Object.entries(parts)) {
      result[channel] = bars
        .map((bar) => (channel === 'drums' ? DRUMS[bar] : bar))
        .map((bar, index) => barTokens(`bar ${index + 1} of ${channel}`, bar).join(' '))
        .join(' | ');
    }
    return result;
  }

  /** The tables of all songs. Ticks are 1/180 s. */
  const TABLES = {
    blip: { transpose: [12, 0], ticks: 2 },                                    // An octave blip of 11 ms at the attack of a bass note.
    zip: { transpose: [12, 0, 12, 24, 0], ticks: 2 },                          // An octave zip of 55 ms.
    bite: { duty: [0.125, 0.25, 0.5, 0.25], volume: [1, 0.9, 0.75, 0.6], ticks: 4 },   // A pulse-width bite of 67 ms.
    glint: { duty: [0.125, 0.18, 0.25], ticks: 3 },                            // The lead opens from thin to 25 % in 33 ms.
    drop: { pitch: [26, 19, 14, 10, 7, 5, 3, 2, 1, 0], volume: [1, 1, 0.95, 0.85, 0.7, 0.55, 0.4, 0.25, 0.12, 0], ticks: 2, kill: 16 },
    flick: { pan: [-0.6, 0.6, 0], ticks: 1 },                                  // Left, right, middle in 17 ms.
  };

  /** The drums of every song: a kick that drops fast to A2 with a click, a clap, hats, a crash. */
  const DRUM_KIT = {
    k: { wave: 'triangle', note: 'A2', volume: 0.75, table: 'drop', release: 0.005, with: 'click' },
    kx: { wave: 'triangle', note: 'A2', volume: 0.75, table: 'drop', release: 0.005, with: 'crash' },
    click: { wave: 'noise', note: 'C8', volume: 0.5, envelope: [[1, 0.001], [0, 0.025]] },
    crash: { wave: 'noise', note: 'A7', volume: 0.25, envelope: [[1, 0.001], [0.4, 0.05], [0, 0.6]] },
    c: { wave: 'noise', note: 'A6', volume: 0.7, table: 'flick', envelope: [[1, 0.001], [0.35, 0.02], [0, 0.16]] },
    h: { wave: 'noise', note: 'C8', volume: 0.3, envelope: [[1, 0.001], [0, 0.03]] },
    o: { wave: 'noise', note: 'C8', volume: 0.28, envelope: [[1, 0.001], [0.4, 0.03], [0, 0.12]] },
  };

  /** The voices of the main song. */
  const BAND = {
    lead: { wave: 'pulse25', table: 'glint', decay: 0.25, sustain: 0.65, release: 0.02, glide: 0.03, vibrato: [0.12, 5.5], vibratoDelay: 0.22 },
    counter: { wave: 'pulse50', volume: 0.5, decay: 0.2, sustain: 0.55, release: 0.04 },
    sparkle: { wave: 'pulse12', volume: 0.5, arpRate: 40, decay: 0.12, sustain: 0.25, release: 0.04 },
    echo: { wave: 'pulse12', decay: 0.2, sustain: 0.5, release: 0.04 },
    // The gritty bass: a static wave with little fundamental, so it may play E2.
    bass: { wave: 'synth', volume: 0.65, table: 'blip', decay: 0.2, sustain: 0.7, release: 0.01, glide: 0.03,
      synth: { base: 'saw', filter: 'bandpass', cutoff: 0.55, resonance: 0.5, drive: 0.5, frames: 1 } },
    // A hollow bass, for chord tones above the root.
    bh: { wave: 'synth', volume: 0.65, decay: 0.15, sustain: 0.6, release: 0.01,
      synth: { base: 'square', filter: 'bandpass', cutoff: 0.6, resonance: 0.6, drive: 0.3, frames: 1 } },
    // A pluck that closes and dies.
    bp: { wave: 'synth', volume: 0.65, decay: 0.14, sustain: 0, release: 0.01,
      synth: { base: 'square', filter: 'lowpass', cutoff: [0.95, 0.2], resonance: 0.7, drive: 0.5, frames: 16, time: 0.1 } },
    // A thin pulse bass with a bite, an octave over the bass.
    pb: { wave: 'pulse12', volume: 0.55, table: 'bite', release: 0.01 },
    ...DRUM_KIT,
  };

  // The main song. Each pattern names its chords bar by bar.
  const MAIN_PATTERNS = {
    // A, bars 1-4: Emaj9 | C#m9 | Amaj7 | B7sus4 B7. The motif, its answer
    // (it climbs and stops on the 9th), the motif a third lower (with the
    // Lydian D#), an answer that leads back.
    a1: pattern({
      lead: [
        'G#5 . B5 . D#6* . . . C#6,B5 G#5,F#5 E5%115 . . . D#5 E5',
        '- . C#5 . E5 . G#5* . . . A5,G#5 F#5,E5 D#5 . . -',
        'E5 . G#5 . B5* . . . A5,G#5 E5,D#5 C#5%115 . . . B4 C#5',
        '- . E5 . F#5 . A5 . G#5,A5 B5 . A5 . F#5 D#5,E5 F#5',
      ],
      counter: [
        '- . . . . . . . . . . . . . . .',
        '. . . . . . . . . . . . . . . .',
        '. . . . . . . . . . . . . . . .',
        '. . . . . . . . . . . . . . . .',
      ],
      sparkle: [
        sparkle('lilt', 'E4+maj9'),
        sparkle('lilt', 'C#4+m9'),
        sparkle('lilt', 'A3+maj7'),
        sparkle('lilt', 'B3+sus4', 'B3+7'),
      ],
      bass: [
        '. . E3 . E2 . E3 . . . E3 . B2 . D#3 .',
        '. . C#3 . G#2 . C#3 . . . C#3 . E3 . B2 .',
        '. . A2 . A3 . A2 . . . E3 . A2 . G#2 .',
        '. . B2 . B3 . E3 . . . B2 . D#3 . A2>B2 .',
      ],
      drums: ['light', 'light', 'light', 'light'],
    }),
    // A, bars 5-8: Emaj9 | G#7 | C#m7 F#9 | Am6 B7(b9). The motif flies
    // higher (to the 9th) and falls further; the blue B over G#7; a climb to
    // the high point E6; the borrowed iv and a half cadence.
    a2: pattern({
      lead: [
        'G#5 . B5 . F#6* . . . D#6,C#6 B5,A5 G#5,F#5 E5%120 . . G#5 B5',
        'C6* . . . B5,C6 D#6 . C6 . G#5 . A5,G#5 F#5 . E5 .',
        'D#5 E5 . G#5 . B5 . C#6,D#6 E6 . . C#6 . A#5 . F#5',
        'A5 . . G#5,A5 C6 . A5 . F#5 . . D#5 . F#5 A5 .',
      ],
      counter: [
        '. . E3:pb=2 . . . E3:pb=2 . . . E3:pb=2 . . . D#3:pb=2 .',
        '. . G#3:pb=2 . . . G#3:pb=2 . . . F#3:pb=2 . . . D#3:pb=2 .',
        '. . C#4:pb=2 . . . B3:pb=2 . . . F#3:pb=2 . . . A#3:pb=2 .',
        '. . A3:pb=2 . . . C4:pb=2 . . . B3:pb=2 . . . D#4:pb=2 .',
      ],
      sparkle: [
        sparkle('lilt', 'E4+maj9'),
        sparkle('lilt', 'G#3+7'),
        sparkle('lilt', 'C#4+m7', 'F#3+9'),
        sparkle('lilt', 'A3+m6', 'D#4+dim7'),
      ],
      bass: [
        '. E2 E3 E2 B2 . E2 D#3:bh . E2 E3>E2=0.5 E2 G#2:bh . F#2 G#2',
        '. G#2 G#3 G#2 C3:bh . G#2 F#3 . G#2 G#3>G#2=0.5 D#3 C3:bh . B2 C3',
        '. C#3 C#4=0.5 C#3 E3:bh . G#2 B2 . F#2 F#3>F#2=0.5 F#2 A#2:bh . F#2 G#2',
        '. A2 A3=0.5 A2 C3:bh . E3 F#2 . B2 B3>B2=0.5 B2 D#3:bh . A2 B2>E2',
      ],
      drums: ['groove', 'groove', 'groove', 'fillA'],
    }),
    // A', bars 9-12: Emaj9 | C#m9 | Amaj7 A#m7b5 | G#m7 C#7. The motif with
    // a delayed fall; its inversion from below; a chromatic climb through
    // A#m7b5; ii-V of F#m. The counter answers in the gaps.
    a3: pattern({
      lead: [
        'G#5 . B5 . D#6* . . E6 D#6,C#6 B5,G#5 E5%115 . . . . -',
        '- . G#4 . B4 . C#5,D#5 E5 . G#5* . . . F#5 E5,D#5 C#5',
        'E5 . A5 . C#6 . . B5,C#6 E6 . D#6 . C#6 . A#5 .',
        'B5 . . G#5 . D#5 . F#5 F5 . G#5 . B5 . . G#5,A5',
      ],
      counter: [
        '- . . . B4 . . A4 G#4 . . . E4 F#4 G#4 B4',
        '- . . . . . . . . . . . G#4 . A4 .',
        'C#5 . . . B4 . A4 . G#4 . . . E4 . . .',
        'D#4 . . . F#4 . . . F4 . . . G#4 . B4 .',
      ],
      sparkle: [
        sparkle('lilt', 'E4+maj9'),
        sparkle('lilt', 'C#4+m9'),
        sparkle('lilt', 'A3+maj7', 'A#3+m7b5'),
        sparkle('lilt', 'G#3+m7', 'C#4+7'),
      ],
      bass: [
        '. E2 E2 E3>E2=0.5 B2 . E2 D#3:bh . E2 B2 E3 G#3:bp . F#3 E3',
        '. C#3 C#3 C#4>C#3=0.5 G#2 . C#3 B2:bh . C#3 G#3:bp C#3 E3:bh . C#3 B2',
        '. A2 A2 A3=0.5 E3 . A2 G#2:bh . A#2 A#2 A#3>A#2=0.5 E3:bh . A#2 A2',
        '. G#2 G#3=0.5 G#2 D#3:bh . G#2 . C#3 C#4>C#3=0.5 . C#3 F3:bh . G#2 G2',
      ],
      drums: ['groove', 'groove', 'groove', 'broken'],
    }),
    // A', bars 13-16: F#m9 | B9sus B7 | G#m7 C#7(b9) | F#m7 B7. The motif in
    // sequence on F#m, a climb to F#6, a fall of a whole bar, parallel
    // sixths into a turnaround that resolves to C#m instead of E.
    a4: pattern({
      lead: [
        'A5 . C#6 . E6* . . . D#6,C#6 B5,A5 G#5%115 . . . F#5 G#5',
        'A5 . . . - . F#5,G#5 A5 B5 . C#6 . D#6 . F#6 .',
        'F#6 . . D#6 . B5 . . G#5 . F5 . D5 . F5 .',
        'E5 . F#5 . A5 . C#6 . B5,C#6 B5 A5 . F#5 . D#5 .',
      ],
      counter: [
        'A4 . . . C#5 . . . . . . . B4 A4 G#4 F#4',
        'E4 . . . F#4 G#4 A4 . . . . . D#4 . . .',
        'D#4 . . . F#4 . . . G#4 . . . B4 . . .',
        'C#5 . . . . . . . D#5 . C#5 . A4 . F#4 .',
      ],
      sparkle: [
        sparkle('lilt', 'F#3+m9'),
        sparkle('lilt', 'A3+add9', 'B3+7'),
        sparkle('lilt', 'G#3+m7', 'F4+dim7'),
        sparkle('lilt', 'F#3+m7', 'B3+7'),
      ],
      bass: [
        '. F#2 F#3>F#2=0.5 F#2 C#3:bh . F#2 E3 . F#2 A2:bp F#2 G#2 . A2 A#2',
        '. B2 B3=0.5 B2 E3:bh . B2 A2 . B2 B3>B2=0.5 B2 D#3:bh . F#2 G2',
        '. G#2 G#3=0.5 G#2 B2:bh . D#3 G#2 . C#3 C#4>C#3=0.5 C#3 B2:bh . G#2 G2',
        '. F#2 F#3=0.5 F#2 A2:bh . C#3 E3 . B2 B3>B2=0.5 B2 A2:bh . B2>C#3 .',
      ],
      drums: ['groove', 'groove', 'groove', 'fillB'],
    }),
    // B, bars 17-20: C#m9 | Amaj9 | Dmaj7 (the Neapolitan of C#m) | G#7sus
    // G#7. The bass leads with octave jumps, zips and three voices; the lead
    // speaks in fragments: the climb, then the fall, then a glint of the #11.
    b1: pattern({
      lead: [
        '- . . . . . . . G#5 . B5 . D#6* . . -',
        '- . . . C#6,B5 G#5,F#5 E5%115 . . . - . . . . .',
        '- . . . . . . . A5 . C#6 . E6 . C#6,A5 G#5',
        'C#6* . . . . . . . C6 . D#6 . F#6 . D#6,C6 G#5',
      ],
      counter: [
        '. . C#4:pb=2 . . . E4:pb=2 . . . C#4:pb=2 . . . B3:pb=2 .',
        '. . A3:pb=2 . . . C#4:pb=2 . . . A3:pb=2 . . . E4:pb=2 .',
        '. . D4:pb=2 . . . F#4:pb=2 . . . D4:pb=2 . . . A3:pb=2 .',
        '. . G#3:pb=2 . . . C#4:pb=2 . . . C4:pb=2 . . . D#4:pb=2 .',
      ],
      sparkle: [
        sparkle('air', 'C#4+m9'),
        sparkle('air', 'A3+maj9'),
        sparkle('air', 'D4+maj7'),
        sparkle('air', 'G#3+sus4', 'G#3+7'),
      ],
      bass: [
        '. C#3 C#4=0.5 C#3@zip G#2:bh C#3 E3 . C#3:bp B2 . C#3 E3:bh C#4>C#3=0.5 G#2 B2',
        '. A2 A3=0.5 A2 E3:bh A2 G#2 . A2:bp C#3 . A2 E3:bh A3>A2=0.5 B2 C#3',
        '. D3 D4>D3=0.5 D3 A2:bh D3 F#3 . D3:bp C#3 . D3 A2:bh D3@zip F#2 G2',
        '. G#2 G#3=0.5 G#2 C#3:bh G#2 D#3 . G#3:bp C3 . G#2 D#3:bh G#3>G#2=0.5 F#3 D#3',
      ],
      drums: ['broken', 'broken', 'broken', 'broken'],
    }),
    // B, bars 21-22: C#m9 C#m/B | F#m7 G7. The motif in minor, then a climb
    // in thirds over G7, the dominant of the C major that follows.
    b2: pattern({
      lead: [
        'E5 . G#5 . B5* . . . A5,G#5 F#5,E5 D#5%115 . . . C#5 D#5',
        'E5 . F#5 . A5 . C#6 . B5 . D6 . F6 . E6 .',
      ],
      counter: [
        'C#5 . E5 . G#5 . . . . . . B4 . . A4 .',
        'C#5 . A4 . C#5 . E5 . G5 . B5 . D6 . C6 .',
      ],
      sparkle: [
        sparkle('lilt', 'C#4+m9', 'C#4+m7'),
        sparkle('lilt', 'F#3+m7', 'G3+7'),
      ],
      bass: [
        '. C#3 C#4=0.5 C#3 G#2:bh . C#3 E3 . B2 B3>B2=0.5 B2 F#2:bh . A2 G#2',
        '. F#2 F#3=0.5 F#2 C#3:bh . A2 F#2 . G2 G3>G2=0.5 G2 B2:bh . D3 B2',
      ],
      drums: ['groove', 'fillC'],
    }),
    // Lift, bars 23-25: Cmaj7 | D9 | B7sus4 B7. The motif climbs a step a
    // bar over bVI and bVII; on the dominant the snare rises, and all stops
    // for the last 8th before the climax.
    lift: pattern({
      lead: [
        'G5 . B5 . E6* . . . D6,C6 B5,G5 A5 . B5 . . .',
        'A5 . C6 . F#6* . . . E6,D6 C6,A5 B5 . C6 . D6 .',
        'E6* . . . . . . D#6 . . B5,C#6 D#6,E6 F#6 . - .',
      ],
      counter: [
        'E5 . . . . G4 A4 B4 . . . . C5 D5 E5 G5',
        'F#5 . . . . A4 B4 C5 . . . . A4 . B4 .',
        'B4 . . . C#5 . E5 . D#5 . F#5 . A5 . - .',
      ],
      sparkle: [
        sparkle('eights', 'C4+maj7'),
        sparkle('eights', 'D4+9'),
        sparkle('stop', 'B3+sus4', 'B3+7'),
      ],
      bass: [
        '. C3 C4=0.5 C3 G2:bh C3 E3 C3 . C3 C4>C3=0.5 C3 G2:bh B2 C3 C#3',
        '. D3 D4=0.5 D3 A2:bh D3 F#3 D3 . D3 D4>D3=0.5 D3 A2:bh C3 D3 C3',
        '. B2 B2 B3=0.5 B2 B2 B3=0.5 B2 B2 B2 B3>B2=0.5 B2 B2@zip B3 - .',
      ],
      drums: ['lift', 'lift', 'riser'],
    }),
    // Climax, bars 26-29: Emaj9 | C#m9 G#7 | Amaj7 Am6 | G#m7 C#7. The
    // motif at full height; the trail shoots back up to G#6; the peak on
    // Amaj7 and the borrowed iv; a fall in thirds into the last bar.
    top: pattern({
      lead: [
        'G#5 . B5 . D#6* . . . C#6,B5 G#5,F#5 E5%120 . G#5,A5 B5 C#6 D#6',
        'E6* . . . D#6,C#6 B5,G#5 B5 . C6 . D#6 . F#6 . E6,D#6 C6',
        'C#6 . E6 . G#6* . . . F#6,E6 C#6,B5 C6* . . . A5,B5 C6',
        'B5 . D#6 . F#6 . . E6,D#6 B5 . G#5 . F5 . G#5,A5 B5',
      ],
      counter: [
        'E5 . G#5 . B5 . . . . . . G#4 . . . .',
        'B5 . . . . . G#5 . D#5 . F#5 . A5 . . D#5',
        'E5 . G#5 . B5 . . . . . E5 . . . C5 E5',
        'D#5 . F#5 . B5 . . . G#5 . F5 . C#5 . . G#5',
      ],
      sparkle: [
        sparkle('top', 'E4+maj9'),
        sparkle('top', 'C#4+m9', 'G#3+7'),
        sparkle('top', 'A3+maj7', 'A3+m6'),
        sparkle('top', 'G#3+m7', 'C#4+7'),
      ],
      bass: [
        '. E2 E3=0.5 E2 B2:bh E2 E3 D#3 . E2 E3:bp . G#2:bh E3>E2=0.5 F#2 B2',
        '. C#3 C#4=0.5 C#3 G#2:bh C#3 E3 B2 . G#2 G#3:bp . C3:bh G#3>G#2=0.5 G#2 G#2@zip',
        '. A2 A3=0.5 A2 E3:bh A2 C#3 E3 . A2 A3:bp . C3:bh A3>A2=0.5 F#2 A2',
        '. G#2 G#3=0.5 G#2 D#3:bh G#2 B2 D#3 . C#3 C#4:bp . F3:bh C#4>C#3=0.5 G#2 G2',
      ],
      drums: ['top', 'drive', 'drive', 'drive'],
    }),
    // Climax, bar 30: F#m7 (beat 1), B7(b9) (beats 2-3), E (beat 4). The
    // motif once more: it climbs, falls to the leading tone and is caught on
    // E on the last beat; the chime at 0 comes one beat later.
    land: pattern({
      lead: ['A5 . C#6 . F#6 . . . D#6,C6 B5,A5 F#5,D#5 . E5%130 . . .'],
      counter: ['F#5 . A5 . D#5 . . . . . . B4 G#4%120 . . .'],
      sparkle: ['F#3+m7 . F#3+m7 . D#4+dim7%130 . D#4+dim7 . D#4+dim7 . D#4+dim7%55 . E4+add9%130 . . .'],
      bass: ['. F#2 F#3=0.5 A2:bh B2 B3=0.5 B2 D#3:bh . B2 B3=0.5 A2:bh E2@zip . . .'],
      drums: ['land'],
    }),
  };

  const main = {
    tempo: 120,
    trim: -0.9,
    tables: TABLES,
    instruments: BAND,
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      counter: { instrument: 'counter', role: 'harmony' },
      sparkle: { instrument: 'sparkle', role: 'harmony' },
      bass: { instrument: 'bass', role: 'bass', choke: { by: 'drums', instrument: 'k' } },
      drums: { role: 'drums' },
      echo: { instrument: 'echo', role: 'harmony', layer: 1, echo: { from: 'lead', rows: 3, volume: 0.3 } },
    },
    patterns: MAIN_PATTERNS,
    order: ['a1', 'a2', 'a3', 'a4', 'b1', 'b2', 'lift', 'top', 'land'],
    loop: 0,
  };

  // The lobby song: 12 bars. Emaj9 | C#m9 | Amaj7 | B7sus4 B7 | G#m7 | C#m9
  // | F#m9 | Am6 B7 | Emaj9 | Cmaj7 | Amaj7 Am6 | B7sus4 B7.
  const lobby = {
    tempo: 120,
    trim: 1,
    tables: TABLES,
    instruments: {
      ...BAND,
      lead: { wave: 'pulse50', decay: 0.4, sustain: 0.55, release: 0.12, glide: 0.04, vibrato: [0.15, 5], vibratoDelay: 0.3 },
      sparkle: { ...BAND.sparkle, arpRate: 24, decay: 0.3, sustain: 0.2 },
      bass: { ...BAND.bass, volume: 0.5, decay: 0.4, sustain: 0.4, release: 0.05 },
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      sparkle: { instrument: 'sparkle', role: 'harmony' },
      bass: { instrument: 'bass', role: 'bass' },
      drums: { role: 'drums' },
    },
    patterns: {
      // The motif in long notes, its answer, the motif lower, an answer.
      l1: pattern({
        lead: [
          'G#5 . . . B5 . . . D#6* . . . C#6,B5 G#5 F#5 E5',
          '. . . . . . . . - . G#4 . B4 . C#5 D#5',
          'E5 . . . G#5 . . . B5* . . . A5,G#5 E5 D#5 C#5',
          '. . . . . . . . - . . . B4 . D#5 F#5',
        ],
        sparkle: [
          sparkle('lobby', 'E4+maj9'),
          sparkle('lobby', 'C#4+m9'),
          sparkle('lobby', 'A3+maj7'),
          sparkle('lobby', 'B3+sus4', 'B3+7'),
        ],
        bass: [
          'E2 . . . . . E3 . B2 . . . . . D#3 .',
          'C#3 . . . . . G#2 . C#3 . . . . . B2 .',
          'A2 . . . . . E3 . A2 . . . . . G#2 .',
          'B2 . . . . . F#2 . B2 . . . . . A2 .',
        ],
        drums: ['half', 'half', 'half', 'half'],
      }),
      // A climb to the high point, a fall in threes, the climb on F#m, the borrowed iv.
      l2: pattern({
        lead: [
          'G#5 . . . B5 . . . D#6 . . . F#6* . . .',
          'E6 . . D#6 . . B5 . . G#5 . . . . . .',
          'A5 . . . C#6 . . . E6 . . . D#6,C#6 B5 A5 G#5',
          'C6* . . . . . . . B5 . . . A5 . F#5 .',
        ],
        sparkle: [
          sparkle('lobby', 'G#3+m7'),
          sparkle('lobby', 'C#4+m9'),
          sparkle('lobby', 'F#3+m9'),
          sparkle('lobby', 'A3+m6', 'B3+7'),
        ],
        bass: [
          'G#2 . . . . . D#3 . G#2 . . . . . B2 .',
          'C#3 . . . . . G#2 . C#3 . . . . . E3 .',
          'F#2 . . . . . C#3 . F#2 . . . . . G#2 .',
          'A2 . . . . . C3 . B2 . . . . . D#3 .',
        ],
        drums: ['half', 'half', 'half', 'half'],
      }),
      // The motif in its own rhythm, the motif on the dreamy bVI, back through the iv.
      l3: pattern({
        lead: [
          'G#5 . B5 . D#6* . . . C#6,B5 G#5,F#5 E5 . . . . .',
          '. . . . E5 . G5 . B5* . . . A5,G5 E5 . D5',
          'C#5 . . . E5 . . . C5* . . . E5 . A5 .',
          'E5 . . . F#5 . . . A5 . . . G#5,A5 F#5 . -',
        ],
        sparkle: [
          sparkle('lobby', 'E4+maj9'),
          sparkle('lobby', 'C4+maj7'),
          sparkle('lobby', 'A3+maj7', 'A3+m6'),
          sparkle('lobby', 'B3+sus4', 'B3+7'),
        ],
        bass: [
          'E2 . . . . . B2 . E3 . . . . . D3 .',
          'C3 . . . . . G2 . C3 . . . . . B2 .',
          'A2 . . . . . E3 . A2 . . . . . C3 .',
          'B2 . . . . . F#2 . B2 . . . . . D#3 .',
        ],
        drums: ['half', 'half', 'half', 'halfEnd'],
      }),
    },
    order: ['l1', 'l2', 'l3'],
    loop: 0,
  };

  // The countdown before a round: 1.5 bars (3 s, 24 rows). The game plays
  // the count effect on rows 0, 8 and 16 (each second); the song holds the
  // dominant under it and runs up to the leading note A5, which falls to the
  // G#5 that starts the main song.
  const countdown = {
    tempo: 120,
    trim: 1.6,
    tables: TABLES,
    instruments: { ...BAND, bass: { ...BAND.bass, volume: 0.45 } },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      sparkle: { instrument: 'sparkle', role: 'harmony' },
      bass: { instrument: 'bass', role: 'bass' },
      drums: { role: 'drums' },
    },
    patterns: {
      count: {
        lead: '- . D#5 . . . . - | - . E5 . . . . - | B4 . C#5 . D#5 E5 F#5 A5',
        sparkle: 'B3+sus4 . . . . . . . | B3+sus4 . . . . . . . | B3+7 . B3+7 . B3+7 . . B3+7%115',
        bass: 'B2 . . . . . . - | B2 . . . . . . - | - B2 B2 . B2 B3=0.5 . B3=0.5',
        drums: 'k . . . . . . . | k . . . . . . . | crash . c%60 . c%70 c%80 c%70 c%60,c%80',
      },
    },
    order: ['count'],
    loop: null,
  };

  /** The voices of the jingles. */
  const JINGLE_BAND = {
    ...BAND,
    lead: { ...BAND.lead, decay: 0.5, sustain: 0.5, release: 0.1, vibrato: [0.2, 6], vibratoDelay: 0.15 },
    sparkle: { ...BAND.sparkle, decay: 0.4, sustain: 0.4, release: 0.1 },
    bass: { ...BAND.bass, volume: 0.45, decay: 0.3, sustain: 0.5, release: 0.05 },
  };
  const JINGLE_CHANNELS = {
    lead: { instrument: 'lead', role: 'lead' },
    sparkle: { instrument: 'sparkle', role: 'harmony' },
    bass: { instrument: 'bass', role: 'bass' },
    drums: { role: 'drums' },
  };

  // The win: the motif's climb over Amaj7 and B7, up to the leading tone,
  // which lands on a held E6 over Emaj9 (2 bars at 150, 3.2 s).
  const win = {
    tempo: 150,
    trim: 0,
    tables: TABLES,
    instruments: JINGLE_BAND,
    channels: JINGLE_CHANNELS,
    patterns: {
      win: {
        lead: 'C#5 . E5 . G#5 . F#5,E5 C#5 D#5 . F#5 . A5 . B5,C#6 D#6 | E6* . . . . . . . . . . . . . . -',
        sparkle: 'A3+maj7 . . . . . . . B3+7 . . . . . . . | E4+maj9 . . . . . . . . . . . . . . -',
        bass: 'A2 . . . A3 . . . B2 . . . B3 . . . | - E3 . . . . . . B2 . . . E3 . . -',
        drums: 'k . h . c . h . k . h . c . c,c c,c | crash . . . . . . . . . . . . . . .',
      },
    },
    order: ['win'],
    loop: null,
  };

  // A draw: the same climb, but it stops on a suspended B that does not
  // resolve, as a question.
  const draw = {
    tempo: 150,
    trim: 0,
    tables: TABLES,
    instruments: JINGLE_BAND,
    channels: JINGLE_CHANNELS,
    patterns: {
      draw: {
        lead: 'C#5 . E5 . G#5 . F#5,E5 C#5 D#5 . F#5 . A5 . . . | B5* . . . . . . . . . . . . . . -',
        sparkle: 'A3+maj7 . . . . . . . B3+sus4 . . . . . . . | A3+add9 . . . . . . . . . . . . . . -',
        bass: 'A2 . . . . . . . B2 . . . . . . . | B2 . . . . . . . . . . . . . . -',
        drums: 'k . . . c . . . k . . . c . . . | k . . . . . . . . . . . . . . .',
      },
    },
    order: ['draw'],
    loop: null,
  };

  Kit.sound.define({
    effects: {
      // One second of the countdown before a round: on the fifth (B), under the music.
      count: { level: 'ui', trim: 4, wave: 'pulse50', note: 'B5', length: 0.08, decay: 0.08, sustain: 0.3 },
      // The round starts: an E major arpeggio up to the tonic, on the downbeat of the main song.
      go: { level: 'reward', trim: -0.9, parts: [
        { wave: 'pulse25', note: 'E5', length: 0.05 },
        { wave: 'pulse25', note: 'G#5', length: 0.05 },
        { wave: 'pulse25', note: 'B5', length: 0.05 },
        { wave: 'pulse25', note: 'E6', length: 0.22, decay: 0.22, sustain: 0.2, vibrato: [0.2, 7] },
      ] },
      // A bot caught a star: a rising fifth. Play with the pitch of the
      // player and the catch streak (game.js catchPitch()).
      catch: { level: 'reward', trim: 0.2, vary: 0.1, parts: [
        { wave: 'pulse25', note: 'E5', length: 0.04 },
        { wave: 'pulse25', note: 'B5', length: 0.12, decay: 0.12, sustain: 0.25 },
      ] },
      // A bot caught a comet: a fast E major arpeggio that rings with a shimmer.
      comet: { level: 'reward', trim: -1.6, vary: 0.1, parts: [
        { wave: 'pulse25', note: 'E5', length: 0.035 },
        { wave: 'pulse25', note: 'G#5', length: 0.035 },
        { wave: 'pulse25', note: 'B5', length: 0.035 },
        { wave: 'pulse25', note: 'E6', length: 0.22, decay: 0.22, sustain: 0.15, vibrato: [0.25, 9] },
        { wave: 'pulse12', note: 'B5', at: 0.105, length: 0.22, arp: [0, 5, 12], arpRate: 24, volume: 0.45, decay: 0.22, sustain: 0 },
      ] },
      // A rock hit a bot: a stony noise burst, a thump and a falling tone.
      crash: { level: 'impact', trim: -2.2, parts: [
        { wave: 'noise', note: 'D6', length: 0.22, decay: 0.22, sustain: 0 },
        { wave: 'triangle', note: 'A4', at: 0, length: 0.14, slide: -24, decay: 0.14, sustain: 0 },
        { wave: 'pulse50', note: 'E4', at: 0, length: 0.3, slide: -7, decay: 0.3, sustain: 0, vibrato: [0.5, 11] },
      ] },
      // A bot can move again after a rock: a quick rising "back on".
      recover: { level: 'ui', trim: 0.9, parts: [
        { wave: 'pulse50', note: 'B4', length: 0.05 },
        { wave: 'pulse50', note: 'E5', length: 0.08, decay: 0.08, sustain: 0.2 },
      ] },
      // One second of the last 10 seconds: a high tick on the beat.
      warn: { level: 'ui', trim: 3.9, wave: 'pulse12', note: 'E6', length: 0.06, decay: 0.06, sustain: 0.2 },
      // The time is over: a bright two-note chime over a soft burst.
      timeup: { level: 'big', trim: -3.5, parts: [
        { wave: 'pulse25', note: 'B5', length: 0.1 },
        { wave: 'pulse25', note: 'E6', length: 0.45, decay: 0.45, sustain: 0, vibrato: [0.2, 7] },
        { wave: 'triangle', note: 'E4', at: 0, length: 0.5, decay: 0.5, sustain: 0 },
        { wave: 'noise', note: 'A7', at: 0, length: 0.3, decay: 0.3, sustain: 0, volume: 0.35 },
      ] },
      // A press on the end screen that goes back to the ready screen.
      select: { level: 'ui', trim: 0.4, parts: [
        { wave: 'pulse25', note: 'B5', length: 0.04 },
        { wave: 'pulse25', note: 'E6', length: 0.07, decay: 0.07, sustain: 0 },
      ] },
    },
    songs: { main, lobby, countdown, win, draw },
  });
})();
