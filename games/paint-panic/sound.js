// sound.js: the songs and effects of Paint Panic, as data for Kit.sound.define().
//
// All of it is in B-flat major, so that the effects sit in the chords of the
// music. Each painter's paint tick has a pitch of the B-flat chord with an
// added sixth (B-flat, D, F, G, from B-flat 6 to G 7, in the band of 1.9 to
// 3.1 kHz): when four painters paint together, their ticks make that chord.
// The music leaves that band to the ticks: the lead's own wave has no 3rd
// and 4th harmonics (which its notes F5 to C6 would put there), and the bass
// and chord voices are band-pass filtered waves that play smooth, not stepped
// (the steps of a 32-sample wave make images near 32 times the note: 2 to 5
// kHz for a bass note).
//
// The songs (docs/sound-and-feel.md tells the format, the level classes and
// the targets; scripts/measure-audio.mjs measures them):
//
// - main: the party track, B-flat major, 120 beats a minute (one beat is half
//   a second of the round clock, so the timer ticks fall on beats 1 and 3).
//   A one-bar count-in (the game shows 3, 2, 1 on its beats; painting starts
//   on the downbeat after it), then a loop of 24 bars (48 s):
//     A  (4 bars)  the hook: the lead calls in the first half of each bar, a
//                  second voice answers in the second half with a chromatic
//                  slide; I - IV - iii - ii-V with sevenths and ninths, a
//                  diminished passing chord, a funk bass with octave pops.
//     A' (4)       the same calls; the answer becomes an echo of the call, the
//                  lead finishes the phrase itself and turns to G minor.
//     B  (4)       a new idea: the bass takes the foreground with a riff over
//                  a G minor - C9 vamp, and the lead falls in long phrases
//                  in its gaps (the voices trade the foreground).
//     B' (4)       the lead climbs on the call rhythm to its high point (E6),
//                  then a stop: the band hits F7 and is silent for half a bar.
//     break (2)    no kick: the bass alone on an F pedal, claps, the hook
//                  quoted softly; it builds into the return.
//     rush (4)     the hook again, the lead answering itself, the second
//                  voice in thirds and echoes, the bass in octaves.
//     finish (2)   a chromatic climb of the lead and the bass that lands on
//                  B-flat on the beat of the round's end whistle, then the
//                  turnaround to the loop (heard only when the song loops).
//   A round lasts 22.5 bars of the loop, so the last 10 seconds start in the
//   middle of the break's second bar: Kit.music.intensity(1) then brings in
//   the 'rush' channel (a snare riser into the return, then 16th shakers and
//   claps on every beat) for the rush to the finish.
// - lobby: the ready screen. The same hook, laid back: 104 beats a minute,
//   swing, a soft hollow lead, half-time drums. 16 bars (36.9 s).
// - win, lose, draw: jingles that quote the call. Win ends with a cheeky
//   B7 to B-flat cadence; lose is a falling "wah wah" into G minor; draw ends
//   on an unresolved F7sus4.

// The data is inside a function, so that its names do not meet the names of game.js.
(() => {
  /** Join bars into the text of one channel of a pattern. */
  function bars(...list) {
    return list.join(' | ');
  }

  /** Return one bar of chord stabs on the off-beat 8ths: `first` on beats 1-2, `second` on beats 3-4. */
  function stabsOff(first, second = first) {
    return `. . ${first} . . . ${first} . . . ${second} . . . ${second} .`;
  }

  /** Return one bar of chord stabs with pushes: the second stab of each half comes a 16th early. */
  function stabsPush(first, second = first) {
    return `. . ${first} . . ${first} . . . . ${second} . . ${second} . .`;
  }

  /** Return `count` copies of one bar. */
  function repeat(bar, count) {
    return bars(...Array(count).fill(bar));
  }

  /**
   * Return one cycle of 32 values from 0 to 15 (a Game Boy wave) that sums
   * sine harmonics with the amplitudes `levels` (the first is the fundamental).
   * A negative amplitude turns a harmonic over: the signs are chosen so that
   * the wave's peaks are low for its loudness.
   */
  function harmonicWave(levels) {
    const cycle = Array.from({ length: 32 }, (_, i) => levels.reduce((sum, level, h) => sum + level * Math.sin((2 * Math.PI * (h + 1) * i) / 32), 0));
    const low = Math.min(...cycle);
    const high = Math.max(...cycle);
    return cycle.map((v) => Math.round(((v - low) / (high - low)) * 15));
  }

  // The lead's waves. The lead's notes are F5 to C6 for the most part, so
  // harmonics 3 and 4 fall in the band of the paint ticks (1.9 to 3.1 kHz):
  // the lead's own wave has none, and gets its edge from harmonics 2 and 5
  // to 7, below and above the band. Its attack is a brighter wave for 22 ms.
  const LEAD_WAVES = [harmonicWave([1, 0.5, -0.35, 0.25, -0.2, -0.15, -0.1]), harmonicWave([1, 0.35, 0, 0, 0.2, -0.14, 0.1])];

  // The tables (ticks of 5.6 ms).
  const TABLES = {
    // The lead's attack: the bright wave for 22 ms, then the wave with no harmonics in the band of the ticks.
    nib: { wave: [0, 1], ticks: 4 },
    // The pulse layer of the bass: a duty "bite" over 67 ms.
    bite: { duty: [0.125, 0.25, 0.5, 0.25], volume: [1, 0.85, 0.65, 0.5], ticks: 4 },
    // The octave pop: a blip a semitone and a half sharp that falls into the note in 22 ms.
    blip: { pitch: [1.5, 0.6, 0.2, 0], ticks: 2 },
    // The kick: a near-sine from A4 down to A2 in 100 ms, killed at 89 ms.
    drop: { pitch: [24, 17, 12, 8, 5, 3, 1.5, 0.5, 0], volume: [1, 1, 0.95, 0.85, 0.7, 0.55, 0.4, 0.25, 0.1], ticks: 2, kill: 16 },
    // The clap's pan flick: left, right, middle in 17 ms.
    flick: { pan: [-0.5, 0.5, 0], ticks: 1 },
  };

  // The synth waves of the bass voices: smooth (bits: null), so that they leave the band of the ticks free.
  const GRIT = { base: 'saw', filter: 'bandpass', cutoff: 0.5, resonance: 0.5, drive: 0.55, frames: 1, bits: null };
  const POP = { base: 'square', filter: 'bandpass', cutoff: 0.6, resonance: 0.5, drive: 0.6, frames: 1, bits: null };
  const WAH = { base: 'saw', filter: 'bandpass', cutoff: [0.3, 0.6], resonance: 0.8, drive: 0.5, frames: 12, time: 0.09, bits: null };

  // The drum voices of all songs.
  const DRUMS = {
    k: { wave: 'triangle', note: 'A2', volume: 0.7, table: 'drop', release: 0.005, with: 'click' },
    click: { wave: 'noise', note: 'C8', volume: 0.5, envelope: [[1, 0.001], [0, 0.025]] },
    c: { wave: 'noise', note: 'A6', volume: 0.8, table: 'flick', envelope: [[1, 0.001], [0.35, 0.02], [0, 0.17]] },
    s: { wave: 'noise', note: 'F6', volume: 0.6, envelope: [[1, 0.001], [0.3, 0.015], [0, 0.07]] },
    h: { wave: 'noise', note: 'C8', volume: 0.28, envelope: [[1, 0.001], [0, 0.03]] },
    o: { wave: 'noise', note: 'C8', volume: 0.22, envelope: [[1, 0.001], [0.4, 0.02], [0, 0.11]] },
    sh: { wave: 'noise', note: 'C8', volume: 0.22, envelope: [[1, 0.004], [0, 0.04]] },
  };

  // The bass voices: a gritty wave (the main voice; its ghost notes are
  // written quiet and killed after 10 ticks: %45=10t), a bright
  // octave pop with a pitch blip, and an auto-wah (a filter that opens over
  // 90 ms). The main voice has a thin pulse layer with a duty bite.
  const BASSES = {
    bass: { wave: 'synth', synth: GRIT, volume: 0.75, decay: 0.16, sustain: 0.65, release: 0.01, glide: 0.05, with: 'buzz' },
    buzz: { wave: 'pulse12', table: 'bite', volume: 0.28, decay: 0.12, sustain: 0.5, release: 0.01 },
    pop: { wave: 'synth', synth: POP, table: 'blip', volume: 0.6, decay: 0.09, sustain: 0.35, release: 0.01 },
    wah: { wave: 'synth', synth: WAH, volume: 0.9, decay: 0.2, sustain: 0.6, release: 0.01, glide: 0.06 },
  };

  // The chord stabs: a plucked saw whose band-pass filter falls over 80 ms, as a fast arpeggio.
  const STAB = { wave: 'synth', volume: 1, arpRate: 60, decay: 0.13, sustain: 0, release: 0.01,
    synth: { base: 'saw', filter: 'bandpass', cutoff: [0.5, 0.25], resonance: 0.6, drive: 0.4, time: 0.08 } };

  // The drum bars of the main song: kick (k), clap (c), hats (h, o) with ghosts, rolls (s).
  const DRUM_A = 'k h%35 h h%35 c h%35 h k h%35 h k h%35 c h%35 o h%35';          // Kicks on rows 0, 7, 10.
  const DRUM_A_FILL = 'k h%35 h h%35 c h%35 h k h%35 s%50 k s%60 c s,s%70 s,s%80 s,s,s%90';
  const DRUM_B = 'k h%35 h h%35 c h%35 k h%35 h h%35 h k c h%35 o h%35';          // Kicks on rows 0, 6, 11.
  const DRUM_B_FILL = 'k h%35 h h%35 c h%35 k h%35 h s%60 s k c,s s%70 s,s%80 s,s%90';
  const DRUM_STOP = 'k h%35 h h%35 c h%35 c%120 . . . . . . . . .';
  const DRUM_BREAK = '. . h%30 . c . h%30 . . . h%30 . c . h%30 h%25';
  const DRUM_BUILD = '. . h%30 . c . h%30 . c%50 . c%60 . c%70 c%60 c%80 c%90';
  const DRUM_RUSH = 'k h%40 o h%40 c h%40 h k h%40 h k h%40 c h%40 o h%40';
  const DRUM_CLIMB = 'k s%50 s%60 s%70 k s%80 s%90 s%100 k h%35 h h%35 c h%35 o h%35';

  // The 'rush' channel (layer 1): 16th shakers, claps on beats 1 and 3, and a snare riser.
  const SHAKE = 'sh sh%45 sh%80 sh%45 sh sh%45 sh%80 sh%45 sh sh%45 sh%80 sh%45 sh sh%45 sh%80 sh%45';
  const SHAKE_CLAP = 'c%60 sh%45 sh%80 sh%45 sh sh%45 sh%80 sh%45 c%60 sh%45 sh%80 sh%45 sh sh%45 sh%80 sh%45';
  const RISER = 'sh sh%45 sh%80 sh%45 sh sh%45 sh%80 sh%45 s%35 s%40 s,s%45 s,s%50 s,s%60 s,s%70 s,s,s%85 s,s,s%100';

  const main = {
    tempo: 120,
    swing: 0.06,
    trim: 1.1,
    tables: TABLES,
    instruments: {
      lead: { wave: 'synth', waves: LEAD_WAVES, table: 'nib', decay: 0.14, sustain: 0.6, release: 0.04, glide: 0.035, vibrato: [0.14, 6], vibratoDelay: 0.22 },
      answer: { wave: 'pulse25', volume: 0.5, decay: 0.1, sustain: 0.45, release: 0.04, glide: 0.04 },
      ...BASSES,
      stab: STAB,
      ...DRUMS,
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      answer: { instrument: 'answer', role: 'lead' },
      bass: { instrument: 'bass', role: 'bass', choke: { by: 'drums', instrument: 'k' } },
      stab: { instrument: 'stab', role: 'harmony' },
      drums: { role: 'drums' },
      rush: { role: 'drums', layer: 1 },
    },
    patterns: {
      // F7: the count blips sound on beats 1 to 3 over the kicks; a roll and a
      // chromatic climb of the bass and the answer lead into the hook.
      countIn: {
        lead: '- . . . . . . . . . . . . . . .',
        answer: '- . . . . . . . . . . . F4 G4 Ab4>A4 .',
        bass: '- F2 F3:pop F2%45=10t - F2 F3:pop F2%45=10t - F2 F3:pop F2%45=10t F2:wah G2 Ab2 A2',
        stab: stabsOff('F3+7'),
        drums: 'k h%35 h h%35 k h%35 h h%35 k h%35 h h%35 s s,s%60 s,s%75 s,s,s%90',
        rush: SHAKE,
      },
      // The hook: call (rows 2, 3, 5, 7) and answer (rows 9, 11, 12 with a slide).
      a: {
        lead: bars(
          '- . F5 G5 . Bb5 . G5=1 - . . . . . . .',
          '- . F#5,G5 A5 . C6 . A5=1 - . . . . . . .',
          '- . A5 G5 . F5 . D5=1 - . . . . . . .',
          '- . Eb5 F5 . G5 . Bb5 . . A5 . C6^1 . A5 F5'),
        answer: bars(
          '- . . . . . . . . Bb4 . C5 Db5>D5 . . -',
          '- . . . . . . . . G4 . Bb4 Db5 . E5 -',
          '- . . . . . . . . G4 . B4 D5 . F5 -',
          '- . . . . . . . . . . . . . . .'),
        bass: bars(
          '- Bb2 Bb2%45=10t Bb3:pop . Bb2 Ab2>A2 - Bb2 . - Bb2%45=10t Bb2 . Bb3:pop D3:wah',
          '- Eb3 Eb3%45=10t Eb2:pop . Eb3 Bb2 - E3 . - E3%45=10t E3 . E2:pop C#3>D3',
          '- D3 D3%45=10t A2 . D3:pop C3 - G2 . - G2%45=10t G2 G3:pop . B2:wah',
          '- C3 C3%45=10t C4:pop . C3 Bb2 - F2 . - F2%45=10t F2>F3 . Eb3:pop A2:wah'),
        stab: bars(stabsOff('Bb3+maj9'), stabsOff('Eb4+maj7', 'E4+dim7'), stabsOff('D4+m7', 'G3+9'), stabsOff('C4+m9', 'F3+9')),
        drums: bars(DRUM_A, DRUM_A, DRUM_A, DRUM_A_FILL),
        rush: repeat(SHAKE, 4),
      },
      // The hook again: the answer echoes the call an octave down; the lead
      // ends the phrase itself and turns to G minor through D7.
      a2: {
        lead: bars(
          '- . F5 G5 . A5,Bb5 . G5=1 - . . . . . . .',
          '- . G5 A5 . C6 . A5=1 - . . . . . . .',
          '- . A5 G5 . F5 . D5=1 - . F5 . G5 Ab5>A5 . .',
          '- . Eb5 F5 . G5 . Bb5 . . F#5 . A5 . Bb5 .'),
        answer: bars(
          '- . . . . . . . . F4 G4 . Bb4 . G4=1 -',
          '- . . . . . . . . Bb4 Db5 E5 G5 . E5=1 -',
          '- . . . . . . . . . . . . . . .',
          '- . . . . . . . . D4 . F#4 A4 . . -'),
        bass: bars(
          '- Bb2 Bb3:pop Bb2%45=10t Bb2 . F3:pop - Bb2>Bb3 . - Bb2%45=10t Ab2 . A2:wah Bb2:wah',
          '- Eb3 Eb2:pop Eb3%45=10t Eb3 . Bb2 - E3 . - E3%45=10t E3 . Db3:wah D3:wah',
          '- D3 D3%45=10t D3 . A2 C3 - G2 . - G3:pop G2 F2>G2 . Db3:wah',
          '- C3 C3%45=10t C3 . Eb3:pop C3 - D3 . - D3%45=10t D4:pop C4:pop . F#3:wah'),
        stab: bars(stabsPush('Bb3+maj9'), stabsPush('Eb4+maj7', 'E4+dim7'), stabsPush('D4+m7', 'G3+9'), stabsPush('C4+m9', 'D4+7')),
        drums: bars(DRUM_A, DRUM_A, DRUM_A, DRUM_A_FILL),
        rush: repeat(SHAKE, 4),
      },
      // The bass riff over G minor - C9 in the foreground; the lead falls in its gaps.
      b: {
        lead: bars(
          '. . . . A5 G5 . F5=1 - . . . . . . .',
          '- . . . . . . . E5 . G5 . Bb5 . A5,Bb5 A5',
          'G5 . . . F5 Db5,D5 . F5=1 - . . . . . G5 Bb5',
          'C6 . . Bb5 . G5 . E5 . . D5 . E5,F5 E5 C5 .'),
        answer: bars(
          '- . . . . . . . - . . . . . . .',
          '- . . . . . . . . . . . . . . .',
          '- . . . . . . . . . . . . . . .',
          '- . . . . . . . . . . . . . . .'),
        bass: bars(
          '- G2 G3:pop G2%45=10t Bb2 C3 - C#3>D3 . F3:pop D3 - Bb2%45=10t G2 F2 F#2:wah',
          '- C3 C4:pop C3%45=10t Bb2 G2 - E2 F2 F#2 G2 - Bb2%45=10t C3 C3>C4 .',
          '- G2 G3:pop G2%45=10t Bb2 C3 - C#3>D3 . F3:pop G3:pop - F3%45=10t D3 C3 Db3:wah',
          '- C3 C4:pop C3%45=10t E3 G3 - Bb3:pop C4:pop Bb3:pop G3 - E3%45=10t C3 Bb2 D3:wah'),
        stab: bars(stabsPush('G3+m9'), stabsPush('C4+9'), stabsPush('G3+m9'), stabsPush('C4+9')),
        drums: bars(DRUM_B, DRUM_B, DRUM_B, DRUM_B_FILL),
        rush: repeat(SHAKE, 4),
      },
      // The climb to the high point on the call rhythm, then the stop.
      b2: {
        lead: bars(
          '- . Bb5 C6 . D6 . C6=1 - . G5 . Bb5 . . .',
          '- . A5 C6 . D6 . C6=1 - . F#5 . A5 . . .',
          '- . Bb5 C6 . D6 . Bb5 . . C6 D6 E6* . . .',
          'D6 . C6 . Bb5 . A5=1 - . . . . . . . .'),
        answer: bars(
          '- . . . . . . . . . . . . Eb5 . G5',
          '- . . . . . . . . . . . . D5 . F#5',
          '- . . . . . . . . . . . . . . .',
          '- . . . . . F4=1 - . . . . . . . .'),
        bass: bars(
          '- Eb3 Eb3%45=10t Bb2 . Eb3:pop D3 - Eb3 . - Eb3%45=10t Eb3>Eb4 . G3:pop C#3:wah',
          '- D3 D3%45=10t D4:pop . A2 C3 - D3 . - D3%45=10t F#3 A3:pop . F#2:wah',
          '- G2 G3:pop G2%45=10t . Bb2 F2 - C3 . - C3%45=10t C4:pop Bb3:pop . E2:wah',
          '- F2 F3:pop F2%45=10t Eb3:wah C3 F3:pop=1 - . . . . . . . .'),
        stab: bars(stabsOff('Eb4+maj7'), stabsOff('D4+7'), stabsOff('G3+m9', 'C4+9'), '. . F3+sus4 . . . F3+7 . . . . . . . . .'),
        drums: bars(DRUM_A, DRUM_A, DRUM_A, DRUM_STOP),
        rush: bars(SHAKE, SHAKE, SHAKE, 'sh sh%45 sh%80 sh%45 sh sh%45 sh%80 . . . . . . . . .'),
      },
      // No kick: the bass on an F pedal, the call quoted softly; claps build to the return.
      break: {
        lead: bars(
          '- . . . . . . . . . . . . . . .',
          '- . . . . . . . . . . . C5 D5 Eb5 E5'),
        answer: bars(
          '- . F4 G4 . Bb4 . G4=1 - . . . . . . .',
          '- . G4 A4 . C5 . A4=1 - . . . . . . .'),
        bass: bars(
          'F2:wah . . F3:pop . Eb3>F3:wah . . . . C3:wah . Eb3 . F3:pop .',
          'F2:wah . . F3:pop . Ab2>A2:wah . . C3:wah . Eb3 . F3:pop F#3:pop G3:pop A3:pop'),
        stab: bars('. . Eb4+maj7 . . . . . . . Eb4+maj7 . . . . .', '. . F3+7 . . . . . F3+7 . F3+7 . F3+7 . F3+7 F3+7'),
        drums: bars(DRUM_BREAK, DRUM_BUILD),
        rush: bars('sh%60 . sh%60 . sh%60 . sh%60 . sh%60 . sh%60 . sh%60 . sh%60 .', RISER),
      },
      // The hook for the last seconds: the lead answers itself, the second voice plays thirds and echoes.
      rush: {
        lead: bars(
          'F5 . F5 G5 . Bb5 . G5 . Bb4 . C5 Db5>D5 . . -',
          '- . G5 A5 . C6 . A5 . Db5 . E5 G5 . Bb5 .',
          '- . A5 G5 . F5 . D5 . G5 . B5 D6 . B5 G5',
          '- . Eb5 F5 . G5 . Bb5 . C6 . A5 . F5 . Eb5'),
        answer: bars(
          'D5 . D5 Eb5 . G5 . Eb5=1 - . . . Bb4 . C5 Db5>D5',
          '- . Eb5 F5 . A5 . F5=1 - . . . Db5 . E5 G5',
          '- . F5 E5 . D5 . B4=1 - . . . G4 . B4 D5',
          '- . C5 D5 . Eb5 . G5=1 - . . . A4 . C5 .'),
        bass: bars(
          '- Bb2 Bb3:pop Bb2%45=10t Bb3:pop Bb2 Ab2>A2 - Bb2 Bb3:pop - Bb2%45=10t Bb2 F3:pop Bb3:pop A2:wah',
          '- Eb3 Eb2:pop Eb3 Eb3%45=10t Bb2 D3>Eb3 - E3 E2:pop - E3 G3:pop E3%45=10t Bb2 C#3:wah',
          '- D3 D2:pop D3 A2 C3 C#3>D3 - G2 G3:pop - G2%45=10t B2 D3:pop F3 Db3:wah',
          '- C3 C2:pop C3 G2 Bb2 B2>C3 - F2 F3:pop - F2%45=10t A2 C3:pop Eb3 C#3:wah'),
        stab: bars(stabsPush('Bb3+maj9'), stabsPush('Eb4+maj7', 'E4+dim7'), stabsPush('D4+m7', 'G3+9'), stabsPush('C4+m9', 'F3+9')),
        drums: bars(DRUM_RUSH, DRUM_RUSH, DRUM_RUSH, DRUM_A_FILL),
        rush: repeat(SHAKE_CLAP, 4),
      },
      // A chromatic climb that lands on B-flat on beat 3 of the first bar, the
      // beat of the round's end whistle; then the turnaround to the loop.
      finish: {
        lead: bars(
          'D5 Eb5 E5 F5 F#5 G5 G#5 A5 Bb5* . . . . . - .',
          '- . . . . . . . . . . . . . . .'),
        answer: bars(
          'Bb4 B4 C5 C#5 D5 D#5 E5 F5 D5 . . . . . - .',
          '- . . . . . . . . . . . F4 G4 Ab4>A4 .'),
        bass: bars(
          '- C3 D3 Eb3 - E3%85 F3%80 F#3%75 - Bb2:pop Bb3:pop . Bb2%45=10t Ab2 G2 Gb2:wah',
          '- F2 F3:pop F2%45=10t . C3 Eb3 - F2 . - F2%45=10t F3:pop G2 Ab2 A2:wah'),
        stab: bars('. . Bb3+6 . Bb3+6 . B3+7 . Bb3+maj9%70 . . . . . . .', stabsOff('C4+m9', 'F3+9')),
        drums: bars(DRUM_CLIMB, DRUM_A_FILL),
        rush: bars('c%70 s%40 s%50 s%60 c%70 s%70 s%80 s%90 sh sh%45 sh%80 sh%45 sh sh%45 sh%80 sh%45', SHAKE),
      },
    },
    order: ['countIn', 'a', 'a2', 'b', 'b2', 'break', 'rush', 'finish'],
    loop: 1,
  };

  // The lobby song: the hook laid back, 16 bars at 104 beats a minute.
  const DRUM_LOBBY = 'k . h%40 . r . h%40 h%25 . . k h%40 r . h%40 .';
  const DRUM_LOBBY_FILL = 'k . h%40 . r . h%40 h%25 . . k h%40 r r%60 r%70 r%80';
  const lobby = {
    tempo: 104,
    swing: 0.12,
    trim: 2.6,
    tables: TABLES,
    instruments: {
      lead: { wave: 'pulse50', volume: 0.9, attack: 0.008, decay: 0.3, sustain: 0.5, release: 0.08, glide: 0.04, vibrato: [0.1, 5], vibratoDelay: 0.3 },
      bass: { wave: 'synth', volume: 0.6, decay: 0.3, sustain: 0.5, release: 0.04, glide: 0.06,
        synth: { base: 'saw', filter: 'bandpass', cutoff: 0.45, resonance: 0.4, drive: 0.4, frames: 1 } },
      keys: { ...STAB, volume: 0.6, arpRate: 40, decay: 0.3 },
      k: { wave: 'triangle', note: 'A2', volume: 0.7, table: 'drop', release: 0.005 },
      r: { wave: 'metal', note: 'C6', volume: 0.22, decay: 0.04, sustain: 0 },
      h: DRUMS.h,
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      bass: { instrument: 'bass', role: 'bass' },
      keys: { instrument: 'keys', role: 'harmony' },
      drums: { role: 'drums' },
    },
    patterns: {
      loop: {
        lead: bars(
          '- . F5 G5 . Bb5 . G5 - . . . . . . .',
          '- . G5 A5 . C6 . A5 - . . . . . . .',
          '- . A5 G5 . F5 . D5 - . . . . . . .',
          '- . Eb5 F5 . G5 . Bb5 . . A5 . . . - .',
          '- . F5 G5 . Bb5 . G5 - . Bb4 . C5 Db5>D5 . .',
          '- . G5 A5 . C6 . A5 - . Db5 . E5 . . .',
          '- . A5 G5 . F5 . D5 - . F5 . G5 Ab5>A5 . .',
          '- . Eb5 F5 . G5 . Bb5 . . F#5 . A5 . Bb5 .',
          '. . . . A5 G5 . F5 - . . . . . . .',
          '- . . . . . . . E5 . G5 . Bb5 . A5 .',
          'G5 . . . . . Eb5 . - . D5 . Eb5 . F#5 .',
          'A5 . . . . . F#5 . D5 . . . - . . .',
          '- . F5 G5 . Bb5 . G5 - . . . . . . .',
          '- . G5 A5 . C6 . A5 - . . . . . . .',
          '- . A5 G5 . F5 . D5 - . G5 . B5 . . .',
          'C6 . . Bb5 . G5 . A5 . . . . - . . .'),
        bass: bars(
          'Bb2 . . . . . F3 . . . Bb2 . A2 . . .',
          'Eb3 . . . . . Bb2 . E3 . . . C#3 . . .',
          'D3 . . . . . A2 . G2 . . . B2 . . .',
          'C3 . . . . . G2 . F2 . . . A2 . . .',
          'Bb2 . . . Bb2 . F3 . . . Bb2 . A2 . . .',
          'Eb3 . . . . . Bb2 . E3 . . . C#3 . . .',
          'D3 . . . . . A2 . G2 . . . B2 . . .',
          'C3 . . . . . G2 . D3 . . . F#3 . . .',
          'G2 . . . . . D3 . F3 . . . F#3 . . .',
          'C3 . . . . . G2 . Bb2 . . . B2 . . .',
          'Eb3 . . . . . Bb2 . D3 . . . G3 . . .',
          'D3 . . . . . A2 . C3 . . . C#3 . . .',
          'Bb2 . . . . . F3 . . . Bb2 . A2 . . .',
          'Eb3 . . . . . Bb2 . E3 . . . C#3 . . .',
          'D3 . . . . . A2 . G2 . . . B2 . . .',
          'C3 . . . . . G2 . F2 . . . A2 . . .'),
        keys: bars(
          stabsOff('Bb3+maj9'), stabsOff('Eb4+maj7', 'E4+dim7'), stabsOff('D4+m7', 'G3+9'), stabsOff('C4+m9', 'F3+9'),
          stabsOff('Bb3+maj9'), stabsOff('Eb4+maj7', 'E4+dim7'), stabsOff('D4+m7', 'G3+9'), stabsOff('C4+m9', 'D4+7'),
          stabsOff('G3+m9'), stabsOff('C4+9'), stabsOff('Eb4+maj7'), stabsOff('D4+7'),
          stabsOff('Bb3+maj9'), stabsOff('Eb4+maj7', 'E4+dim7'), stabsOff('D4+m7', 'G3+9'), stabsOff('C4+m9', 'F3+9')),
        drums: bars(
          DRUM_LOBBY, DRUM_LOBBY, DRUM_LOBBY, DRUM_LOBBY_FILL, DRUM_LOBBY, DRUM_LOBBY, DRUM_LOBBY, DRUM_LOBBY_FILL,
          DRUM_LOBBY, DRUM_LOBBY, DRUM_LOBBY, DRUM_LOBBY_FILL, DRUM_LOBBY, DRUM_LOBBY, DRUM_LOBBY, DRUM_LOBBY_FILL),
      },
    },
    order: ['loop'],
    loop: 0,
  };

  // The jingles play once at the end of a round, after the count of the shares.
  const JINGLE_INSTRUMENTS = {
    lead: { wave: 'synth', waves: LEAD_WAVES, table: 'nib', decay: 0.14, sustain: 0.6, release: 0.06, glide: 0.035, vibrato: [0.15, 6], vibratoDelay: 0.15 },
    answer: { wave: 'pulse25', volume: 0.5, decay: 0.1, sustain: 0.45, release: 0.05, glide: 0.04 },
    ...BASSES,
    stab: STAB,
    ...DRUMS,
  };
  const JINGLE_CHANNELS = {
    lead: { instrument: 'lead', role: 'lead' },
    answer: { instrument: 'answer', role: 'lead' },
    bass: { instrument: 'bass', role: 'bass', choke: { by: 'drums', instrument: 'k' } },
    stab: { instrument: 'stab', role: 'harmony' },
    drums: { role: 'drums' },
  };

  // A person won: the call, the answer an octave up, and a B7 to B-flat cadence.
  const win = {
    tempo: 132,
    trim: 1.5,
    tables: TABLES,
    instruments: JINGLE_INSTRUMENTS,
    channels: JINGLE_CHANNELS,
    patterns: {
      fanfare: {
        lead: '- . F5 G5 . Bb5 . G5 - Bb5 . C6 Db6>D6 . . . | - . F#5 . A5 . Bb5* . . . . . . . . -',
        answer: '- . D5 Eb5 . G5 . Eb5 - . . . . . . . | - . D#5 . F#5 . D5 . . . . . . . . -',
        bass: '- Bb2 Bb3:pop Bb2%45=10t - F3:pop Ab2>A2 - Bb2 . - D3:pop Db3>D3 . . . | - B2 B3:pop - A2:wah . - Bb2:pop Bb3:pop . . . . . . -',
        stab: '. . Bb3+maj9 . . Bb3+maj9 . . . . G3+9 . . G3+9 . . | . . B3+7 . . . Bb3+maj9 . . . . . . . . .',
        drums: 'k h%35 h h%35 c h%35 h k h%35 s k s c s,s s,s s,s,s | k s%70 s%80 s%90 c . k . . . . . . . . .',
      },
    },
    order: ['fanfare'],
    loop: null,
  };

  // The robots won: the call, then a falling chromatic "wah wah" in thirds into G minor. Not harsh.
  const lose = {
    tempo: 120,
    trim: 2.2,
    tables: TABLES,
    instruments: {
      ...JINGLE_INSTRUMENTS,
      lead: { wave: 'pulse50', attack: 0.02, decay: 0.3, sustain: 0.6, release: 0.1, glide: 0.05, vibrato: [0.3, 5], vibratoDelay: 0.2 },
    },
    channels: JINGLE_CHANNELS,
    patterns: {
      wah: {
        lead: '- . F5 G5 . Bb5 . G5 - . . . . . . . | F5^1 . . . . . E5^1 . . . . . Eb5^1 . . . | D5* . . . . . . . . . . . D5_12 . . -',
        answer: '- . . . . . . . . . . . . . . . | D5^1 . . . . . C#5^1 . . . . . C5^1 . . . | Bb4* . . . . . . . . . . . Bb4_12 . . -',
        bass: '- Bb2 Bb3:pop Bb2%45=10t . F3:pop Ab2 . - . . . . . . . | Eb3:wah . . . . . D3:wah . . . . . Db3:wah . . . | C3:wah . . . . . . . G2:wah . . . . . . -',
        stab: '. . Bb3+maj9 . . . Bb3+maj9 . . . . . . . . . | . . Eb4+maj7 . . . . . D4+7 . . . Db4+7 . . . | . . C4+m7 . . . . . . . G3+m9 . . . . .',
        drums: 'k h%35 h h%35 c h%35 h k . . . . . . . . | . . . . c%60 . . . . . . . c%50 . . . | . . . . c%40 . . . k . . . . . . .',
      },
    },
    order: ['wah'],
    loop: null,
  };

  // A draw: the call, then a question that does not come home to B-flat (F7sus4).
  const draw = {
    tempo: 120,
    trim: 2.6,
    tables: TABLES,
    instruments: JINGLE_INSTRUMENTS,
    channels: JINGLE_CHANNELS,
    patterns: {
      huh: {
        lead: '- . F5 G5 . Bb5 . G5 - . . . . . . . | - . Eb5 F5 . G5 . C6^2* . . . . . . - .',
        answer: '- . . . . . . . . Bb4 . C5 Db5>D5 . . - | - . . . . . . . . . . . Bb4 . . -',
        bass: '- Bb2 Bb3:pop Bb2%45=10t . F3:pop Ab2>A2 - Bb2 . - Bb2%45=10t Eb3:pop . D3 Db3 | - C3 C4:pop C3%45=10t . G2 F2:wah . . . . . . . . -',
        stab: '. . Bb3+maj9 . . . Bb3+maj9 . . . Bb3+maj9 . . . . . | . . C4+m9 . . . F3+sus4 . . . . . . . . .',
        drums: 'k h%35 h h%35 c h%35 h k h%35 h k h%35 c h%35 o h%35 | k . . . c . . . . . . . . . . .',
      },
    },
    order: ['huh'],
    loop: null,
  };

  Kit.sound.define({
    effects: {
      // A player joins: an octave jump up. The kit plays it with 2 semitones
      // more for each player: E-flat, F, G and A, all in the key.
      join: { level: 'ui', parts: [
        { wave: 'pulse25', note: 'Eb5', length: 0.05 },
        { wave: 'pulse25', note: 'Eb6', length: 0.09, decay: 0.09, sustain: 0 },
      ] },
      // 3, 2, 1 of the count-in, on the beats of the song: the fifth of the key.
      count: { level: 'ui', trim: 4, wave: 'pulse50', note: 'F5', length: 0.09, decay: 0.09, sustain: 0.3 },
      // Painting starts on the first beat of the hook: B-flat major up to a held top note.
      go: { level: 'reward', trim: -1, parts: [
        { wave: 'pulse25', note: 'Bb4', length: 0.05 },
        { wave: 'pulse25', note: 'D5', length: 0.05 },
        { wave: 'pulse25', note: 'F5', length: 0.05 },
        { wave: 'pulse25', note: 'Bb5', length: 0.22, decay: 0.22, sustain: 0.2, vibrato: [0.2, 7] },
      ] },
      // A second of the last 10: a high tick on F, on beats 1 and 3 of the song.
      warn: { level: 'ui', trim: 4.6, wave: 'pulse12', note: 'F6', length: 0.05, decay: 0.05, sustain: 0.2 },
      // A painter paints new tiles: a soft, short ding, above the band of the
      // lead. Pitch per painter: 0, 4, 7, 9 (B-flat, D, F, G: the chord of
      // the key). It is a texture (8 dB under the ui class): game.js plays it
      // for every second new tile, and the gap keeps four painters from a buzz.
      paint: { level: 'texture', trim: 3.6, gap: 0.06, wave: 'triangle', note: 'Bb6', attack: 0.004, length: 0.06, decay: 0.06, sustain: 0 },
      // A new star is on the floor: a two-note twinkle.
      star: { level: 'ui', trim: 0, parts: [
        { wave: 'pulse12', note: 'F6', length: 0.04 },
        { wave: 'pulse12', note: 'Bb6', length: 0.08, decay: 0.08, sustain: 0 },
      ] },
      // A painter gets a star: a wet splash (falling noise), a blob of paint
      // (a rising bloop) and a hit on the key note. Pitch per painter as paint.
      splat: { level: 'impact', trim: -4, parts: [
        { wave: 'noise', note: 'C7', length: 0.4, slide: -24, decay: 0.4, sustain: 0 },
        { wave: 'triangle', note: 'Bb3', at: 0, length: 0.16, slide: 12, decay: 0.16, sustain: 0.3 },
        { wave: 'pulse25', note: 'F5', at: 0.02, length: 0.25, decay: 0.25, sustain: 0 },
      ] },
      // A painter takes the lead alone: a bright rising fourth. Pitch per painter.
      lead: { level: 'reward', trim: -0.8, parts: [
        { wave: 'pulse25', note: 'F5', length: 0.06 },
        { wave: 'pulse25', note: 'Bb5', length: 0.2, decay: 0.2, sustain: 0.2 },
      ] },
      // The time is over: a whistle (a fast vibrato) over a low hit.
      end: { level: 'big', trim: -4.2, parts: [
        { wave: 'noise', note: 'G6', volume: 0.7, length: 0.2, decay: 0.2, sustain: 0 },
        { wave: 'pulse12', note: 'F6', at: 0, length: 0.5, decay: 0.5, sustain: 0.4, vibrato: [0.7, 12] },
        { wave: 'triangle', note: 'Bb3', at: 0, length: 0.3, slide: -12, decay: 0.3, sustain: 0 },
      ] },
      // One step of the count of the shares; the game raises the pitch along the scale.
      tally: { level: 'ui', trim: 5.5, wave: 'pulse50', note: 'Bb4', length: 0.06, decay: 0.06, sustain: 0.3 },
      // The count stops at the winner's share: a B-flat chord hit with a crash.
      crown: { level: 'big', trim: -6.3, parts: [
        { wave: 'noise', note: 'A7', length: 0.6, decay: 0.6, sustain: 0 },
        { wave: 'pulse25', note: 'Bb5', at: 0, length: 0.45, decay: 0.45, sustain: 0.2 },
        { wave: 'pulse25', note: 'F5', at: 0, length: 0.45, decay: 0.45, sustain: 0.2 },
        { wave: 'triangle', note: 'Bb3', at: 0, length: 0.45, decay: 0.45, sustain: 0.2 },
      ] },
    },
    songs: { main, lobby, win, lose, draw },
  });
})();
