// sound.js: the songs and effects of Moon Volley, as data for Kit.sound.define().
// docs/sound-and-feel.md tells the format, the level classes and the targets;
// scripts/measure-audio.mjs measures each of them.
//
// The music is the lounge of the cabinet: a laid-back groove in F major at
// 108 beats a minute, with a light swing on the sixteenths. The harmony is
// jazz harmony: major sevenths and ninths, ii-V turns, secondary dominants,
// and three borrowed chords for color (B-flat minor six, E-flat nine, D-flat
// major seven). The voices are chip voices: chords are played as fast rolls
// or as broken eighths, and the bass is a round wavetable with harmonics, so
// that it sounds on small speakers.
//
// The hook is a rhythm cell, not a line: a note on beat 1, a note on
// beat 2, silence through beat 3, and two pickup sixteenths ("4 and",
// "4 a") that step or slide into the next beat 1. The cell plays three
// bars with the pitches on the chords (beat 1 and beat 2 are a leap and its
// answer, one long and one short); the fourth bar breaks it and drives into
// the next phrase, a different way each time. Silence is the groove: the
// comping stabs, a two-note answer of the counter-line or a rim figure may
// speak in the gap, but not the lead. Because there are few notes, each one
// is shaped: a bend into it, a fall off it, a legato slide between the
// pickups, a late vibrato, a clipped or a held length, an accent or a ghost,
// and a timbre that moves (a pulse width that settles and breathes, or a
// wavetable that darkens over the note). All songs quote the cell.
//
// All of it is in a function, so that its names do not meet the names of game.js.
(() => {
  /** Join bars (strings of 16 rows: four beats of four sixteenths) into one pattern string. */
  function bars(...list) {
    return list.join(' | ');
  }

  /**
   * Return one bar of chord stabs: `rhythm` is 16 rows where X plays the
   * first chord and Y the second (each a token such as 'F3+maj7').
   * A stab is short (STAB_ROWS), so the comping breathes.
   */
  function comp(rhythm, first, second = first) {
    return rhythm.replace(/X/g, `${first}=${STAB_ROWS}`).replace(/Y/g, `${second}=${STAB_ROWS}`);
  }

  /**
   * Return one bar of broken-chord eighths on the 'harp' voice: the first
   * chord's tones (low to high) up and back over the bar, or the first chord
   * for two beats and the second for two beats.
   */
  function broken(first, second = null) {
    const notes = second
      ? [...first.slice(0, 4), ...second.slice(0, 4)]
      : [0, 1, 2, 3, 2, 3, 1, 2].map((i) => first[i]);
    return notes.map((note) => `${note}:harp .`).join(' ');
  }

  /**
   * Return a single-cycle wave of 32 values from 0 to 15 (the format of a
   * synth instrument's `waves`): the sum of sine harmonics with the given
   * amplitudes (the first is the fundamental) and phases (in cycles). The
   * phases are chosen so that the wave has a low peak for its level (a crest
   * factor near 3 dB), which leaves room under the cabinet's true-peak limit.
   */
  function harmonicWave(amplitudes, phases) {
    const values = Array.from({ length: 32 }, (_, i) => amplitudes.reduce(
      (sum, amplitude, h) => sum + amplitude * Math.sin(2 * Math.PI * ((h + 1) * i / 32 + phases[h])), 0));
    const low = Math.min(...values);
    const high = Math.max(...values);
    return values.map((v) => Math.round(((v - low) / (high - low)) * 15));
  }

  const STAB_ROWS = 1.5;    // Rows of one comping stab.

  // The bass waves. ROUND has 27 % of its energy in the fundamental and most
  // of the rest in harmonics 2 to 4 (an upright bass on a chip): round, but
  // heard on small speakers, and allowed down to C2. BRIGHT has more upper
  // harmonics: the first 17 ms of each note (the pluck) and the octave pops.
  const ROUND = harmonicWave([0.5, 0.62, 0.42, 0.28, 0.14, 0.08], [0, 0.5, 0.375, 0.5, 0.125, 0.375]);
  const BRIGHT = harmonicWave([0.35, 0.55, 0.5, 0.42, 0.35, 0.28, 0.2, 0.15], [0, 0, 0.875, 0.375, 0.875, 0.125, 0.375, 0.75]);
  // The electric piano of the chords: a strong fundamental and a bell at the fourth harmonic.
  const KEYS = harmonicWave([1, 0.4, 0.18, 0.3, 0.08, 0.1], [0, 0.75, 0, 0.75, 0, 0.75]);

  // ------------------------------------------------------------- shared sound

  const TABLES = {
    // The pluck of a bass note: the bright wave and a pitch 30 cents sharp for 17 ms, then the round wave.
    pluck: { wave: [0, 1], pitch: [0.3, 0], ticks: 3 },
    // The kick: a near-sine from E4 down to A2 in 67 ms, killed at 78 ms (no sub-bass).
    drop: { pitch: [19, 12, 7, 4, 2, 1, 0], volume: [1, 1, 0.9, 0.7, 0.5, 0.3, 0.15, 0], ticks: 2, kill: 14 },
    // A conga: a small pitch drop at the slap.
    slap: { pitch: [4, 1.5, 0.5, 0], ticks: 2 },
    // The lead's pulse width: a bright 18 % attack that opens to 35 % in 133 ms, then breathes between 30 and 42 % at 5 Hz.
    breath: { duty: [0.18, 0.22, 0.27, 0.3, 0.35, 0.4, 0.42, 0.4, 0.35, 0.3], ticks: 6, loop: 4 },
    // A hollow square that narrows to a reedy 25 % over 350 ms: a note that blooms.
    bloom: { duty: [0.5, 0.46, 0.42, 0.38, 0.34, 0.3, 0.27, 0.25], ticks: 8 },
    // A minor-third trill at 15 Hz: a shimmer on a floating high note.
    shimmer: { transpose: [0, 3], ticks: 6, loop: 0 },
    // The rim click: left, right, middle in 17 ms, so it has width and sums to mono.
    flick: { pan: [-0.5, 0.5, 0], ticks: 1 },
  };

  // The kick lowers the bass for a moment (a smooth duck, not the hard gate of
  // the dance tracks: the walking bass goes on), so that the kick is heard
  // and the two attacks do not add up to one high peak.
  const KICK_PUMP = { by: 'drums', instrument: 'k', depth: 0.45, hold: 0.03, release: 0.09 };

  const BASS = {
    bass: { wave: 'synth', waves: [BRIGHT, ROUND], volume: 0.6, table: 'pluck', attack: 0.003, decay: 0.35, sustain: 0.5, release: 0.03, glide: 0.05 },
    // An octave pop: short and bright.
    pop: { wave: 'synth', waves: [BRIGHT], volume: 0.5, decay: 0.1, sustain: 0.2, release: 0.02 },
    // A ghost note: a muted thump, felt more than heard.
    dead: { wave: 'synth', waves: [ROUND], volume: 0.35, envelope: [[1, 0.002], [0, 0.05]], release: 0.01 },
  };

  const DRUMS = {
    k: { wave: 'triangle', note: 'A2', volume: 0.85, table: 'drop', release: 0.005, with: 'click' },
    click: { wave: 'noise', note: 'C8', volume: 0.45, envelope: [[1, 0.001], [0, 0.02]] },
    // The rim click: a short wooden tone with a tick of noise.
    r: { wave: 'triangle', note: 'D6', volume: 0.85, table: 'flick', envelope: [[1, 0.0005], [0, 0.03]], with: 'tick' },
    tick: { wave: 'noise', note: 'E7', volume: 0.6, envelope: [[1, 0.0005], [0.2, 0.006], [0, 0.025]] },
    // The shaker: a soft attack and a short tail. Accents and ghosts come from '%'.
    h: { wave: 'noise', note: 'C8', volume: 0.5, envelope: [[0.6, 0.004], [1, 0.012], [0, 0.05]] },
    // A brush snare: noise with a two-stage decay.
    s: { wave: 'noise', note: 'G6', volume: 0.65, envelope: [[1, 0.001], [0.3, 0.02], [0, 0.14]] },
    // A soft cymbal swell for the end of a jingle.
    wash: { wave: 'noise', note: 'D7', volume: 0.3, envelope: [[1, 0.002], [0.4, 0.1], [0, 1.2]] },
  };

  const KEYS_VOICES = {
    // Rolled chords for the comping stabs.
    keys: { wave: 'synth', waves: [KEYS], volume: 0.75, arpRate: 45, decay: 0.25, sustain: 0.3, release: 0.06 },
    // Broken-chord eighths.
    harp: { wave: 'synth', waves: [KEYS], volume: 0.62, decay: 0.22, sustain: 0.2, release: 0.08 },
    // Long chords that roll up and down slowly: the floating bars.
    roll: { wave: 'synth', waves: [KEYS], volume: 0.6, arpRate: 16, arpMode: 'updown', attack: 0.02, decay: 0.6, sustain: 0.45, release: 0.2 },
  };

  const LEAD_VOICES = {
    // The lead: a pulse with a soft attack whose width settles and breathes (table 'breath').
    // A note marked `*` is sung: a smooth vibrato comes in 400 ms into the note.
    lead: { wave: 'pulse25', volume: 0.82, attack: 0.012, decay: 0.5, sustain: 0.72, release: 0.12, glide: 0.05, table: 'breath', vibratoDelay: 0.4 },
    // The lead's second color: a wavetable that starts as a bright square and
    // darkens over 450 ms, with a late vibrato. For the floating notes.
    glass: { wave: 'synth', volume: 0.82, attack: 0.015, decay: 0.6, sustain: 0.6, release: 0.15, glide: 0.05, vibrato: [0.12, 4.5], vibratoDelay: 0.35,
      synth: { base: 'square', filter: 'lowpass', cutoff: [0.95, 0.35], resonance: 0.45, frames: 16, time: 0.45 } },
  };

  // ------------------------------------------------------------- main song

  // Drum bars. A two-bar rim figure (beat 2 and a ghost late in bar 1;
  // the "and" of 2, beat 4 and a ghost in bar 2) over a kick on 1 and 3 with
  // soft pushes before 2 and 4, and a shaker on the sixteenths: strong on
  // the eighth off-beats, soft between.
  const GROOVE_1 = 'k h%40 h%85 k%50 r h%40 h%85 h%40 k h%40 h%85 k%50 h%45 r%35 h%85 h%40';
  const GROOVE_2 = 'k h%40 h%85 h%40 h%55 h%40 r h%40 k h%40 h%85 k%50 r h%40 h%85 r%40';
  // The B part lifts: a brush on 2 and 4.
  const LIFT_1 = 'k h%40 h%85 k%50 s%70 h%40 h%85 h%40 k h%40 h%85 k%50 s%70 h%40 h%85 h%40';
  const LIFT_2 = 'k h%40 h%85 h%40 s%70 h%40 r%60 h%40 k h%40 h%85 k%50 s%70 r%35 h%85 r%45';
  // The floating bars: a kick on 1 and a slow shaker.
  const FLOAT_BAR = 'k%80 . h%55 . . . h%70 . . . h%55 . . . h%70 .';
  // The last floating bar stops on beat 4, and a rim pickup leads into the return.
  const FLOAT_STOP = 'k%80 . h%55 . . . h%70 . k%60 . s%55 . - . r%50,r%70 r%85';
  // The last bar of a section: the groove for two beats, then a rim and brush run into the next bar.
  const FILL = 'k h%40 h%85 k%50 r h%40 h%85 h%40 k r%45 r%60 k%50 r%75 r%45,r%55 s%70 r%60,r%85';

  // Layer 1 (match point): congas over the groove, the energy of a samba
  // school heard from far away. Low on the beat pushes, high on the off-beats.
  const CONGA_1 = '. . hi . lo . hi hi%50 . . hi . lo lo%50 hi .';
  const CONGA_2 = '. . hi . lo . hi . . hi%50 hi . lo . hi hi%60';

  // The comping rhythms: the "and" of each beat, or with pushes on the swung sixteenths.
  const COMP_EVEN = '. . X . . . X . . . Y . . . Y .';
  const COMP_PUSH = '. . X . . X . . . . Y . . Y . .';

  /** The chords of the A part, two per bar, as comping tokens. */
  const A_CHORDS = [
    ['F3+maj7', 'F3+maj7'], ['D3+m9', 'D3+m9'], ['G3+m7', 'G3+m7'], ['C4+9', 'C4+9'],
    ['F3+maj7', 'F3+7'], ['Bb3+maj7', 'Bb3+m6'], ['A3+m7', 'D3+7'], ['G3+m7', 'C4+7'],
  ];

  /** Return the comping of A-part bars `from` to `to` (1-based, inclusive), alternating the two rhythms. */
  function compA(from, to) {
    const list = [];
    for (let bar = from; bar <= to; bar++) list.push(comp(bar % 2 ? COMP_EVEN : COMP_PUSH, ...A_CHORDS[bar - 1]));
    return bars(...list);
  }

  // The lead. Each 4-bar phrase: the cell three times, then a fourth bar
  // that drives. A: the cell climbs the chords (a leap up and its answer on
  // Fmaj7, a fall on Dm9, the leap of a sixth on Gm7), bar 4 pushes up in
  // dotted eighths to C6, bar 8 tumbles down in sixteenths to the B4 that
  // leads to bar 1.
  const LEAD_A1 = bars(
    'C5%120=2 . . . A5^2* . . . - . . . . . G5%70 F#5=0.5',
    'F5@bloom . . . E5_2 . . . - . . . . . C5%75 ~C#5',
    'D5=1 . . . Bb5:glass . . . - . . . . . A5%80 G#5^1',
    'G5%130 . . E5_1 . . G5 . Bb5^1 . C6=1 . Bb5%80 A5 G5%70 G#5');
  const LEAD_A2 = bars(
    'B5,A5=1 . . . C5* . . . - . . . . . Eb5%70 E5=0.5',
    'F5=2 . . . A5:glass^1 . . . - . . . . . F5%70 Db5^1',
    'C5@bloom . . . E5=1%80 . . . . . . . . . F#5%75 A5=0.5',
    'Bb5%130 . . G5 . . A5_1 . E5 . G5%80 F5 E5 Db5^1 C5%70 B4');
  // A': the cell moves. A leap of a sixth to C6 that falls off; a long
  // first note and a clipped answer; bar 12 runs down the C9 chord and back
  // up with the counter-line in thirds; bar 16 climbs and syncopates into B.
  const LEAD_A3 = bars(
    'E5%120 . . . C6=2_3 . . . . . . . . . B5%70 Bb5^1',
    'A5* . . . F5=1%85 . . . . . . . . . C5=0.5 C#5',
    'D5^1=2 . . . G5@bloom . . . - . . . . . A5%75 ~Bb5',
    'C6=1%130 . Bb5 . G5_1 . E5 . C5 . . E5%80 . F5 G5 G#5=0.5');
  const LEAD_A4 = bars(
    'A5:glass . . . C5=1%80 . . . . . . . . . Eb5%70 E5^1',
    'F5=2%110 . . . D6_2 . . . - . . . . . F5%70 Db5=0.5',
    'C5@bloom=3 . . . G5* . . . - . . . . . E5%75 ~Eb5',
    'D5 . F5 . A5^1 . . G5%130 . . E5_1 . C5 . Eb5%80 C#5');
  // B opens the cell: the lead keeps beats 1 and 2 and holds them longer,
  // and the counter-line takes the pickups. Bar 20 drives with both voices
  // in parallel; in bars 21-23 the lead has its pickups again, floats on
  // D-flat major, and bar 24 tumbles into the floating bars.
  const LEAD_B1 = bars(
    'D5%110 . . . A5:glass . . . . . - . . . . .',
    'G5* . . . F5=2_1 . . . . . . . . . . .',
    'C5=2 . . . B5^2* . . . . - . . . . . .',
    'A5%130 . . F#5 . . A5^1 . C6=1 . A5 . F#5%80 . G5 A5=0.5');
  const LEAD_B2 = bars(
    'Bb5 . . . D6* . . . - . . . . . C6%70 B5=0.5',
    'Bb5=1%115 . . . E5:glass . . . - . . . . . G5%70 F#5^1',
    'F5@bloom . . . C6:glass . . . . . . - . . Bb5%75 ~B5',
    'C6%130 . . Bb5_1 . . G5 F5 E5 . G5%80 . Bb5 . C6 Bb5=0.5');
  // The floating bars: the cell with one long note, and a rise into the stop.
  const LEAD_FLOAT = bars(
    'A5:glass . . . . . . . . - . . . . F5%70 D5^1',
    'E5* . . . . . . . . - . . . . G5 ~F#5',
    'F5:glass^1 . . . . . . . . - . . . . F5%70 F#5=0.5',
    'G5 . . . A5^1 . Bb5 . C6=2%120 . . . . . . .');
  // The return: the A phrase with new shapes on its notes and two new driving bars.
  const LEAD_R1 = bars(
    'C5@bloom . . . A5:glass . . . - . . . . . G5%70 ~F#5',
    'F5=1%115 . . . E5* . . . - . . . . . C5 C#5^1',
    'D5 . . . Bb5_2 . . . . - . . . . A5%75 Ab5',
    'G5 . E5 . Bb5^1 . . D6%130 . . C6=1 . Bb5 . G5%75 G#5');
  const LEAD_R2 = bars(
    'A5^1=2 . . . C5:glass . . . - . . . . . Eb5 ~E5',
    'F5 . . . A5* . . . - . . . . . F5%70 Db5^1',
    'C5=1%110 . . . E5@bloom . . . - . . . . . F#5%75 A5=0.5',
    'Bb5%130 G5 . D5_1 . . A5 . . G5 . E5%80 . C5 Bb4 B4=0.5');

  // The counter-line answers in the lead's gaps, sparingly (two notes, so
  // that the gap still reads as a gap), takes the pickups in B, and under
  // the climbs it holds the guide tones (the third or the seventh of each
  // chord), which fall by half steps: E, E-flat, D, D-flat, C, B-flat.
  const REST_BAR = '- . . . . . . . . . . . . . . .';
  const GUIDE_TONES = bars(
    'E4 . . . . . . . Eb4 . . . . . . .',
    'D4 . . . . . . . Db4 . . . . . . .',
    'C4 . . . . . . . . . . . . . . .',
    'Bb3 . . . . . . . Bb3 . . . . . . -');
  const COUNTER_A1 = bars(
    REST_BAR,
    '. . . . . . . . . A4 . C5 . - . .',
    REST_BAR,
    REST_BAR);
  const COUNTER_A2 = bars(
    REST_BAR,
    '. . . . . . . . . . Db5 . - . . .',
    REST_BAR,
    REST_BAR);
  const COUNTER_A3 = bars(
    REST_BAR,
    '. . . . . . . . . D5 . F5 - . . .',
    REST_BAR,
    '. . . . . . . . . . . C5 . D5 E5 F5');
  const COUNTER_B1 = bars(
    '- . . . . . . . . . . . . . A5=1 Ab5=1',
    '- . . . . . . . . . . . . . D5=1 C#5=1',
    '- . . . . . . . . . . . . . G5=1 G#5=1',
    '- . . . . . . . A5 . F#5 . D5 . Eb5 F#5=1');
  const COUNTER_R1 = bars(
    REST_BAR,
    '. . . . . . . . . F5 . E5 - . . .',
    REST_BAR,
    REST_BAR);

  // The bass. In A it bounces: the root, an octave pop on the swung
  // sixteenth, the fifth or third late in beat 2, and a chromatic approach
  // (from above, from below, or an enclosure) into each new root.
  const BASS_A1 = bars(
    'F2 . . F3:pop . . C3 . A2 . . A2:dead C3 . E3 Eb3',
    'D3 . . D2 . . A2 . C3 . . D3:pop . . F#2 .',
    'G2 . . G3:pop . . D3 . Bb2 . . Bb2:dead D3 . Db3 .',
    'C3 . . C4:pop . . G2 . Bb2 . C3 . D3 . E3 .');
  /** Bars 5-8 of A; `last` is the bar that leads into the next section. */
  function bassA2(last) {
    return bars(
      'F3 . . C3 . F2 . . Eb3 . . Eb4:pop C3 . A2 .',
      'Bb2 . . Bb3:pop . . F3 . Bb2 . . Db3 . . Bb2 G#2',
      'A2 . . A3:pop . . E3 . D3 . . F#3 . A2 . Ab2',
      last);
  }
  const TURN_TO_A = 'G2 . . G3:pop . . D3 . C3 . . E3 . G2 . F#2';
  const TURN_TO_B = 'G2 . . G3:pop . . D3 . C3 . . E3 . G3 . A2';
  // In B it walks: quarter notes through the chord, with a ghost and an
  // approach note at the end of each bar, and it floats on D-flat major.
  const BASS_B1 = bars(
    'Bb2 . . . D3 . . . F3 . . F3:dead A3 . . E3',
    'Eb3 . . . G3 . . Eb3:dead Bb2 . . . Db3 . . Bb2',
    'A2 . . . C3 . . . E3 . . E3:dead G3 . . Eb3',
    'D3 . . . F#3 . . . A3 . . A2:dead C3 . A2>Ab2 .');
  const BASS_B2 = bars(
    'G2 . . . Bb2 . . . D3 . . D3:dead F3 . . Db3',
    'C3 . . . E3 . . . G3 . . . Bb2 . . D3',
    'Db3 . . . . . Ab2 . . . . . F2 . . .',
    'C3 . . C4:pop . . G2 . C3 . . E3 . G2 . B2');
  // The floating bars: a root, a slow swoop up to the fifth, and the next root reached from a half step above.
  const BASS_FLOAT = bars(
    'Bb2 . . . . . Bb2>F3 . . . . . . . A2 .',
    'A2 . . . . . A2>E3 . . . . . . . Ab2 .',
    'G2 . . . . . G2>D3 . . . . . . . Db3 .',
    'C3 . . . . . C3>G2 . . . Bb2 . - . . .');
  // The return: a new bass under the old lead. It is busier: a ghost before
  // each pop, more sixteenths, and the bass now leads the groove.
  const BASS_R1 = bars(
    'F2 . F2:dead F3:pop . . C3 . A2 A2:dead C3 . E3 . F3:pop Eb3',
    'D3 . D3:dead D4:pop . A2 . C3 . . D3 . F3 . E3 F#2',
    'G2 . G2:dead G3:pop . D3 . Bb2 . . D3 . F3 . D3>Db3 .',
    'C3 . C3:dead C4:pop . G2 . Bb2 . . C3 . D3 . E3 .');
  const BASS_R2 = bars(
    'F3 . F3:dead C3 . A2 . C3 Eb3 . Eb3:dead Eb4:pop C3 . A2 .',
    'Bb2 . Bb2:dead Bb3:pop . F3 . D3 Db3 . . F3 . Bb2 . G#2',
    'A2 . A2:dead A3:pop . E3 . C3 D3 . D3:dead F#3 . A2 . Ab2',
    'G2 . G2:dead G3:pop . D3 . Bb2 C3 . C3:dead E3 . G2 . F#2');

  const main = {
    tempo: 108,
    swing: 0.18,
    trim: 0.9,
    tables: TABLES,
    instruments: {
      ...LEAD_VOICES,
      counter: { wave: 'pulse50', volume: 0.6, attack: 0.012, decay: 0.2, sustain: 0.55, release: 0.08, vibrato: [0.1, 5], vibratoDelay: 0.3 },
      ...KEYS_VOICES,
      ...BASS,
      ...DRUMS,
      lo: { wave: 'triangle', note: 'G3', volume: 0.85, table: 'slap', decay: 0.12, sustain: 0, release: 0.01 },
      hi: { wave: 'triangle', note: 'C4', volume: 0.75, table: 'slap', decay: 0.09, sustain: 0, release: 0.01 },
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      counter: { instrument: 'counter', role: 'harmony', pan: 0.25 },
      keys: { instrument: 'keys', role: 'harmony', pan: -0.25 },
      bass: { instrument: 'bass', role: 'bass', pump: KICK_PUMP },
      drums: { role: 'drums' },
      conga: { role: 'drums', layer: 1 },
    },
    patterns: {
      // A, bars 1-4: Fmaj7 | Dm9 | Gm7 | C9.
      a1: {
        lead: LEAD_A1,
        counter: COUNTER_A1,
        keys: compA(1, 4),
        bass: BASS_A1,
        drums: bars(GROOVE_1, GROOVE_2, GROOVE_1, GROOVE_2),
        conga: bars(CONGA_1, CONGA_2, CONGA_1, CONGA_2),
      },
      // A, bars 5-8: Fmaj7 F7 | Bbmaj7 Bbm6 | Am7 D7 | Gm7 C7.
      a2: {
        lead: LEAD_A2,
        counter: COUNTER_A2,
        keys: compA(5, 8),
        bass: bassA2(TURN_TO_A),
        drums: bars(GROOVE_1, GROOVE_2, GROOVE_1, GROOVE_2),
        conga: bars(CONGA_1, CONGA_2, CONGA_1, CONGA_2),
      },
      // A', bars 1-4: the cell moves; the counter-line answers higher and joins the drive of bar 4.
      a3: {
        lead: LEAD_A3,
        counter: COUNTER_A3,
        keys: compA(1, 4),
        bass: BASS_A1,
        drums: bars(GROOVE_1, GROOVE_2, GROOVE_1, GROOVE_2),
        conga: bars(CONGA_1, CONGA_2, CONGA_1, CONGA_2),
      },
      // A', bars 5-8: the counter-line holds the falling guide tones; the bass turns to B-flat.
      a4: {
        lead: LEAD_A4,
        counter: GUIDE_TONES,
        keys: compA(5, 8),
        bass: bassA2(TURN_TO_B),
        drums: bars(GROOVE_1, GROOVE_2, GROOVE_1, GROOVE_2),
        conga: bars(CONGA_1, CONGA_2, CONGA_1, CONGA_2),
      },
      // B, bars 1-4: Bbmaj7 | Eb9 | Am7 | D7. Broken chords, a walking bass, a brush backbeat; the counter-line takes the pickups.
      b1: {
        lead: LEAD_B1,
        counter: COUNTER_B1,
        keys: bars(
          broken(['Bb3', 'D4', 'F4', 'A4']), broken(['Eb3', 'G3', 'Bb3', 'Db4']),
          broken(['A3', 'C4', 'E4', 'G4']), broken(['D3', 'F#3', 'A3', 'C4'])),
        bass: BASS_B1,
        drums: bars(LIFT_1, LIFT_2, LIFT_1, LIFT_2),
        conga: bars(CONGA_1, CONGA_2, CONGA_1, CONGA_2),
      },
      // B, bars 5-8: Gm9 | C9 | Dbmaj7 | C7sus4 C7.
      b2: {
        lead: LEAD_B2,
        counter: bars(REST_BAR, REST_BAR, REST_BAR, REST_BAR),
        keys: bars(
          broken(['G3', 'Bb3', 'D4', 'F4']), broken(['C4', 'E4', 'G4', 'Bb4']),
          'Db4:roll+maj7 . . . . . . . . . . . . . . .',
          broken(['C4', 'F4', 'G4', 'Bb4'], ['C4', 'E4', 'G4', 'Bb4'])),
        bass: BASS_B2,
        drums: bars(LIFT_1, LIFT_2, FLOAT_BAR, LIFT_2),
        conga: bars(CONGA_1, CONGA_2, CONGA_1, CONGA_2),
      },
      // The floating bars: Bbmaj7 | Am7 | Gm9 | C9sus4, and a stop. The counter-line rests.
      drift: {
        lead: LEAD_FLOAT,
        counter: bars(REST_BAR, REST_BAR, REST_BAR, REST_BAR),
        keys: bars(
          'Bb3:roll+maj7 . . . . . . . . . . . . . . .',
          'A3:roll+m7 . . . . . . . . . . . . . . .',
          'G3:roll+m9 . . . . . . . . . . . . . . .',
          'C4:roll+sus4 . . . . . . . . . . . - . . .'),
        bass: BASS_FLOAT,
        drums: bars(FLOAT_BAR, FLOAT_BAR, FLOAT_BAR, FLOAT_STOP),
        conga: bars(CONGA_1, CONGA_2, CONGA_1, '. . hi . lo . hi . . . . . - . . .'),
      },
      // The return, bars 1-4: the old lead over a new, busier bass.
      r1: {
        lead: LEAD_R1,
        counter: COUNTER_R1,
        keys: compA(1, 4),
        bass: BASS_R1,
        drums: bars(GROOVE_1, GROOVE_2, GROOVE_1, GROOVE_2),
        conga: bars(CONGA_1, CONGA_2, CONGA_1, CONGA_2),
      },
      // The return, bars 5-8, and the turnaround into bar 1.
      r2: {
        lead: LEAD_R2,
        counter: GUIDE_TONES,
        keys: compA(5, 8),
        bass: BASS_R2,
        drums: bars(GROOVE_1, GROOVE_2, GROOVE_1, GROOVE_2),
        conga: bars(CONGA_1, CONGA_2, CONGA_1, CONGA_2),
      },
      fill: { drums: FILL },
    },
    // 36 bars, 80 s: A (8) A' (8) B (8) floating bars (4) return (8).
    order: ['a1', 'a2/fill', 'a3', 'a4/fill', 'b1', 'b2/fill', 'drift', 'r1', 'r2/fill'],
    loop: 0,
  };

  // ------------------------------------------------------------- lobby song

  // The ready screen: the A part at 92 beats a minute, the cell on the
  // lead's voices with an echo a dotted eighth later. Its fourth bars do not
  // drive; they lean back. The bass plays two notes a bar and walks into each
  // chord; the drums are a shaker and a rim on beat 4. The second eight bars
  // move the cell as A' does, and give the bass its pops. 16 bars, 42 s.
  const LOBBY_LEAD = bars(
    'C5 . . . A5* . . . . - . . . . G5 F#5',
    'F5=2 . . . E5:glass . . . . - . . . . C5 ~C#5',
    'D5 . . . Bb5* . . . . - . . . . A5 G#5',
    'G5 . . E5 . . C5_2 . . . . . - . G5 G#5',
    'A5=2 . . . C5@bloom . . . . - . . . . Eb5 E5',
    'F5 . . . A5:glass . . . . - . . . . F5 Db5',
    'C5@bloom . . . E5=2 . . . . . . . . . F#5 A5',
    'Bb5 . . G5 . . E5 . . . . . - . C5 B4',
    'E5 . . . C6_2 . . . . - . . . . B5 Bb5',
    'A5:glass . . . F5=2 . . . . . . . . . C5 C#5',
    'D5=2 . . . G5* . . . . - . . . . A5 ~Bb5',
    'C6 . . Bb5 . . G5 . . . E5 . - . G5 G#5',
    'A5@bloom . . . C5=2 . . . . . . . . . Eb5 ~E5',
    'F5 . . . D6_2 . . . . - . . . . F5 Db5',
    'C5=2 . . . G5:glass . . . . - . . . . E5 Eb5',
    'D5 . . F5 . . A5 . . . G5 . E5 . Bb4 B4');
  const LOBBY_BASS_1 = bars(
    'F2 . . . . . . . C3 . . . . . E3 Eb3',
    'D3 . . . . . . . A2 . . . . . . F#2',
    'G2 . . . . . . . D3 . . . . . . Db3',
    'C3 . . . . . . . G2 . . . Bb2 . E2 .',
    'F2 . . . . . . . Eb3 . . . . . . A2',
    'Bb2 . . . . . . . Db3 . . . . . . G#2',
    'A2 . . . . . . . D3 . . . . . . Ab2',
    'G2 . . . . . . . C3 . . . . . . F#2');
  const LOBBY_BASS_2 = bars(
    'F2 . . F3:pop . . . . C3 . . . . . E3 Eb3',
    'D3 . . D2 . . . . A2 . . . C3 . . F#2',
    'G2 . . G3:pop . . . . D3 . . . . . . Db3',
    'C3 . . . . . G2 . Bb2 . . . C3 . E2 .',
    'F2 . . F3:pop . . . . Eb3 . . . . . . A2',
    'Bb2 . . . . . F3 . Db3 . . . . . . G#2',
    'A2 . . A3:pop . . . . D3 . . . F#3 . . Ab2',
    'G2 . . . . . D3 . C3 . . . E3 . . F#2');
  const LOBBY_COMP = '. . X . . . . . . . Y . . . . .';
  const LOBBY_SHAKER = 'k%70 . h%75 . h%45 . h%75 . h%45 . h%75 . r%80 . h%75 h%40';

  const lobby = {
    tempo: 92,
    swing: 0.18,
    trim: 2,
    tables: TABLES,
    instruments: {
      ...LEAD_VOICES,
      echo: { wave: 'pulse12', volume: 0.32, attack: 0.01, decay: 0.4, sustain: 0.4, release: 0.12 },
      ...KEYS_VOICES,
      ...BASS,
      ...DRUMS,
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      // The echo is a dotted eighth later and a little to the right: the moon has no air, but the music may.
      echo: { instrument: 'echo', role: 'harmony', pan: 0.3, echo: { from: 'lead', rows: 3, volume: 1 } },
      keys: { instrument: 'keys', role: 'harmony', pan: -0.2 },
      bass: { instrument: 'bass', role: 'bass', pump: KICK_PUMP },
      drums: { role: 'drums' },
    },
    patterns: {
      theme: {
        lead: LOBBY_LEAD,
        keys: bars(...[...A_CHORDS, ...A_CHORDS].map((pair) => comp(LOBBY_COMP, ...pair))),
        bass: bars(LOBBY_BASS_1, LOBBY_BASS_2),
        drums: bars(...Array(16).fill(LOBBY_SHAKER)),
      },
    },
    order: ['theme'],
    loop: 0,
  };

  // ------------------------------------------------------------- jingles

  // The match starts: one bar at the tempo of the main song, the driving
  // fourth bar of the A part over C7 with a rim run. Its pickups, C5 and B4,
  // lead into the C5 that starts the cell on the first beat of the main
  // song, which the game starts on the end of this bar with the first serve
  // (game.js counts the beats of this song).
  const kickoff = {
    tempo: 108,
    swing: 0.18,
    trim: 0,
    tables: TABLES,
    instruments: {
      ...LEAD_VOICES,
      ...KEYS_VOICES,
      ...BASS,
      ...DRUMS,
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      keys: { instrument: 'keys', role: 'harmony' },
      bass: { instrument: 'bass', role: 'bass', pump: KICK_PUMP },
      drums: { role: 'drums' },
    },
    patterns: {
      go: {
        lead: 'C6%130 . . Bb5 . . G5 . E5 . G5 F5 E5 Db5 C5 B4',
        keys: comp(COMP_EVEN, 'C4+sus4', 'C4+7'),
        bass: 'C3 . . C4:pop . . G2 . Bb2 . . E3 . G2 . F#2',
        drums: FILL,
      },
    },
    order: ['go'],
    loop: null,
  };

  // A match is won: the cell once (C5 up to a sung A5, pickups into C6),
  // a driving bar that tumbles down over Bbmaj7 and C9, and a held A5 with a
  // shimmer over F major six. 3 bars, 6.7 s.
  const victory = {
    tempo: 108,
    swing: 0.18,
    trim: 0.7,
    tables: TABLES,
    instruments: {
      ...LEAD_VOICES,
      ...KEYS_VOICES,
      ...BASS,
      ...DRUMS,
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      keys: { instrument: 'keys', role: 'harmony' },
      bass: { instrument: 'bass', role: 'bass', pump: KICK_PUMP },
      drums: { role: 'drums' },
    },
    patterns: {
      fanfare: {
        lead: bars(
          'C5%120=2 . . . A5^2* . . . - . . . . . Bb5 B5',
          'C6%130 . . A5 . . F5 . E5 . G5 . Bb5 . G5 G#5',
          'A5@shimmer . . . . . . . . . . . . . . -'),
        keys: bars(comp(COMP_EVEN, 'F3+maj7'), comp(COMP_PUSH, 'Bb3+maj7', 'C4+9'), 'F3:roll+6 . . . . . . . . . . . . . . -'),
        bass: bars(
          'F2 . . F3:pop . . C3 . A2 . . A2:dead C3 . E3 Eb3',
          'D3 . Bb2 Bb3:pop . . F3 . C3 . . C4:pop E3 . G2 E2',
          'F2 . . . . . . . F3:pop . . . . . . -'),
        drums: bars(GROOVE_1, FILL, 'k . . . . . . . . . . . . . . .'),
      },
    },
    order: ['fanfare'],
    loop: null,
  };

  // The robot won against a person: the cell slowed down and falling. A
  // leap that falls off over B-flat major seven, pickups that enclose C over
  // the borrowed B-flat minor, and a low A4 over F major seven that sings.
  // Sad, not harsh: the plagal "minor four" sigh of a lounge ballad. 2 bars
  // at 84 beats a minute, 5.7 s.
  const defeat = {
    tempo: 84,
    swing: 0.18,
    trim: 1.6,
    tables: TABLES,
    instruments: {
      ...LEAD_VOICES,
      ...KEYS_VOICES,
      ...BASS,
      ...DRUMS,
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      keys: { instrument: 'keys', role: 'harmony' },
      bass: { instrument: 'bass', role: 'bass', pump: KICK_PUMP },
      drums: { role: 'drums' },
    },
    patterns: {
      fall: {
        lead: bars('D5 . . . A5_2 . . . - . . . . . Db5 B4', 'C5=2 . . . A4* . . . . . . . . . . -'),
        keys: bars('Bb3:roll+maj7 . . . . . . . Bb3:roll+m6 . . . . . . .', 'F3:roll+maj7 . . . . . . . . . . . . . . -'),
        bass: bars('Bb2 . . . . . . . Bb2 . . . Db3 . . .', 'F2 . . . . . . . . . . . . . . -'),
        drums: bars('k%70 . h%40 . . . h%40 . k%50 . h%40 . r%50 . h%30 .', 'k%60 . . . . . . . . . . . . . . .'),
      },
    },
    order: ['fall'],
    loop: null,
  };

  // ------------------------------------------------------------- effects

  Kit.sound.define({
    effects: {
      // A player joins in the lobby: a rising fourth, C5 to F5. The kit plays
      // it with { pitch: 2 * player index }, so Player 2 is D5 to G5.
      join: { level: 'ui', parts: [
        { wave: 'pulse25', note: 'C5', length: 0.05 },
        { wave: 'pulse25', note: 'F5', length: 0.09, decay: 0.09, sustain: 0 },
      ] },
      // A ready tick: each second of the lobby, and once before the serve drops.
      count: { level: 'ui', trim: 4, wave: 'pulse50', note: 'C6', length: 0.08, decay: 0.08, sustain: 0.3 },
      // The serve drops: F5 to F6, the tonic, after the C6 of count.
      serve: { level: 'ui', trim: 0.5, parts: [
        { wave: 'pulse50', note: 'F5', length: 0.04 },
        { wave: 'pulse50', note: 'F6', length: 0.1, decay: 0.1, sustain: 0.2 },
      ] },
      // A player jumps: a quick lift, F5 to F6, in the register of the other games' jumps (above the
      // lead, so it is heard on small speakers). Player 2 plays { pitch: 5 } (Bb).
      jump: { level: 'action', trim: 1.8, vary: 0.15, wave: 'pulse25', note: 'F5', slide: 12, length: 0.12, decay: 0.12, sustain: 0.35 },
      // A player's feet touch the moon again: a soft, low puff.
      touchdown: { level: 'ui', trim: 5, vary: 0.3, parts: [
        { wave: 'triangle', note: 'C4', slide: -12, length: 0.08, decay: 0.08, sustain: 0 },
        { wave: 'noise', note: 'G5', at: 0, volume: 0.5, length: 0.06, decay: 0.06, sustain: 0 },
      ] },
      // A player touches the ball: a round "bloop" on F5, above most of the
      // lead's held notes, with a click at the touch. The game sets pitch from the speed of the hit: a
      // soft touch is low (C5), a hard one high (C6).
      hit: { level: 'action', trim: 1.3, vary: 0.2, parts: [
        { wave: 'pulse50', note: 'F5', slide: 7, slideTime: 0.05, length: 0.11, decay: 0.11, sustain: 0.2 },
        { wave: 'triangle', note: 'F4', at: 0, slide: -7, length: 0.08, decay: 0.08, sustain: 0 },
        // A short bright click at the touch, so that the hit is heard over the lead (1 to 4 kHz).
        { wave: 'noise', note: 'C7', at: 0, volume: 0.35, length: 0.012, decay: 0.012, sustain: 0 },
      ] },
      // A hard hit (a spike): a crack of noise over a rising tone. With a medium
      // hitstop and a shake. The rising tone starts 15 ms after the crack and the
      // falling body 35 ms after it, so that the three attacks do not add up to
      // one high peak.
      spike: { level: 'impact', trim: 0.5, vary: 0.2, parts: [
        { wave: 'noise', note: 'C7', volume: 0.28, length: 0.09, decay: 0.09, sustain: 0 },
        { wave: 'pulse25', note: 'G5', at: 0.015, slide: 12, slideTime: 0.08, length: 0.16, decay: 0.16, sustain: 0 },
        { wave: 'triangle', note: 'C5', at: 0.035, volume: 0.7, slide: -15, length: 0.12, decay: 0.12, sustain: 0 },
      ] },
      // The ball hits the top of the net: the net shakes like a spring.
      net: { level: 'action', trim: 2, wave: 'pulse50', note: 'D4', vibrato: [0.8, 12], length: 0.25, decay: 0.25, sustain: 0 },
      // The ball hits the side of the screen: a small knock.
      wall: { level: 'ui', trim: 6, vary: 0.3, wave: 'triangle', note: 'G4', slide: -5, length: 0.08, decay: 0.08, sustain: 0 },
      // The ball lands on the moon: a dusty thud with a falling tone. Medium hitstop and a shake.
      ground: { level: 'impact', trim: -1.3, parts: [
        { wave: 'noise', note: 'A5', length: 0.3, decay: 0.3, sustain: 0 },
        { wave: 'triangle', note: 'E4', at: 0, slide: -19, slideTime: 0.2, length: 0.3, decay: 0.3, sustain: 0 },
      ] },
      // The ball bounces on, smaller, after a point. The game raises the pitch with each bounce.
      bounce: { level: 'ui', trim: 6, wave: 'triangle', note: 'C5', slide: -7, length: 0.08, decay: 0.08, sustain: 0 },
      // A side scores: C5 F5 A5 C6, up the F major chord. The right side plays
      // { pitch: 7 } (the C major chord), so each side has its own call. The
      // game plays it with the ground thud; it starts 0.18 s later, after the
      // loud part of the thud, so that the thud does not cover it.
      point: { level: 'reward', trim: -1, parts: [
        { wave: 'pulse25', note: 'C5', at: 0.18, length: 0.05 },
        { wave: 'pulse25', note: 'F5', length: 0.05 },
        { wave: 'pulse25', note: 'A5', length: 0.05 },
        { wave: 'pulse25', note: 'C6', length: 0.16, decay: 0.16, sustain: 0.2, vibrato: [0.2, 7] },
      ] },
      // A side has match point: two high calls, A5 then E6.
      matchPoint: { level: 'ui', trim: 1.5, parts: [
        { wave: 'pulse12', note: 'A5', length: 0.07, decay: 0.07, sustain: 0.3 },
        { wave: 'pulse12', note: 'E6', at: 0.12, length: 0.1, decay: 0.1, sustain: 0.3 },
      ] },
      // A player goes on from the end screen to the ready screen.
      select: { level: 'ui', parts: [
        { wave: 'pulse25', note: 'F5', length: 0.05 },
        { wave: 'pulse25', note: 'C6', length: 0.08, decay: 0.08, sustain: 0 },
      ] },
    },
    songs: { main, lobby, kickoff, victory, defeat },
  });
})();
