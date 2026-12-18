// sound.js: the songs and effects of Paint Panic, as data for Kit.sound.define().
//
// All of it is in B-flat major, so that the effects sit in the chords of the
// music. The main song is a party groove at 120 beats a minute: one beat is
// half a second, so the timer ticks of the last 10 seconds fall on beats 1
// and 3 of each bar. Each painter has a pitch of the B-flat chord with an
// added sixth (B-flat, D, F, G): when four painters paint together, their
// paint notes make that chord. docs/sound-and-feel.md tells the format, the
// level classes and the targets; scripts/measure-audio.mjs measures them.

// The data is inside a function, so that its names do not meet the names of game.js.
(() => {
  /**
   * Return one bar (16 rows) of the octave bass: `low` on the beats and the
   * pushes, `high` on the off-beats, as a disco bass does.
   */
  function bassBar(low, high) {
    return `${low} . ${high} . ${low} . ${high} ${low} . ${low} ${high} . ${low} . ${high} .`;
  }

  /** Return one bar of chord stabs (`chord` is a note with a stab instrument) on the four off-beats. */
  function stabBar(chord) {
    return `. . ${chord} . . . ${chord} . . . ${chord} . . . ${chord} .`;
  }

  /** Return one bar of chord stabs with a push: the stab of beat 4 comes a 16th early. */
  function stabPushBar(chord) {
    return `. . ${chord} . . . ${chord} . . . ${chord} . . ${chord} . .`;
  }

  /** Return one bar of an arpeggio channel: `chord` sounds for the whole bar. */
  function arpBar(chord) {
    return `${chord} . . . . . . . . . . . . . . .`;
  }

  /** Join bars into the text of one channel of a pattern. */
  function bars(...list) {
    return list.join(' | ');
  }

  // The chords of the three sections of the main song, one for each bar:
  // [bass low, bass high, stab, arpeggio].
  const CHORDS = {
    Bb: ['Bb2', 'Bb3', 'Bb4:stabMajor', 'Bb3:arpMajor'],
    Eb: ['Eb3', 'Bb2', 'Eb4:stabMajor', 'Eb4:arpMajor'],
    F: ['F3', 'C3', 'F4:stabMajor', 'F3:arpMajor'],
    Gm: ['G3', 'D3', 'G4:stabMinor', 'G3:arpMinor'],
    Dm: ['D3', 'A2', 'D4:stabMinor', 'D4:arpMinor'],
    C7: ['C3', 'C4', 'C5:stabSeventh', 'C4:arpSeventh'],
    Ab: ['Ab3', 'Eb3', 'Ab4:stabMajor', 'Ab3:arpMajor'],
  };
  const SECTION_A = ['Bb', 'Eb', 'Bb', 'F', 'Gm', 'Eb', 'C7', 'F'];
  const SECTION_B = ['Eb', 'F', 'Dm', 'Gm', 'Eb', 'F', 'Ab', 'F'];

  /** Return the bass, stab and arpeggio channels of an 8-bar section with `chords`; `stab` makes one stab bar. */
  function backing(chords, stab = stabBar) {
    return {
      bass: bars(...chords.map((name) => bassBar(CHORDS[name][0], CHORDS[name][1]))),
      stab: bars(...chords.map((name) => stab(CHORDS[name][2]))),
      arp: bars(...chords.map((name) => arpBar(CHORDS[name][3]))),
    };
  }

  // The drums: kick (k), clap (s), open hat on the off-beats (o), and a fill.
  const GROOVE = 'k . o . s . o k . k o . s . o .';
  const GROOVE_FILL = 'k . o . s . o k . k o . s . s s';
  const GROOVE_B = 'k . o . s . o . k . o k s . o .';
  const SIXTEENTHS = 'h . h h h . h h h . h h h . h h';

  /** Return 8 bars of `groove` with a fill in the last bar. */
  function drumSection(groove) {
    return bars(groove, groove, groove, groove, groove, groove, groove, GROOVE_FILL);
  }

  // The instruments of all songs. Each song takes the ones it uses.
  const DRUMS = {
    k: { wave: 'triangle', note: 'A4', slide: -24, slideTime: 0.07, decay: 0.09, sustain: 0 },
    s: { wave: 'noise', note: 'A6', volume: 0.75, decay: 0.11, sustain: 0 },
    o: { wave: 'noise', note: 'C8', volume: 0.3, decay: 0.09, sustain: 0 },
    h: { wave: 'noise', note: 'C8', volume: 0.22, decay: 0.025, sustain: 0 },
  };
  const STABS = {
    stabMajor: { wave: 'pulse50', volume: 0.8, arp: [0, 4, 7], arpRate: 60, decay: 0.1, sustain: 0 },
    stabMinor: { wave: 'pulse50', volume: 0.8, arp: [0, 3, 7], arpRate: 60, decay: 0.1, sustain: 0 },
    stabSeventh: { wave: 'pulse50', volume: 0.8, arp: [0, 4, 7, 10], arpRate: 60, decay: 0.1, sustain: 0 },
  };
  const ARPS = {
    arpMajor: { wave: 'pulse12', volume: 0.3, arp: [0, 4, 7, 12, 7, 4], arpRate: 8, release: 0.03 },
    arpMinor: { wave: 'pulse12', volume: 0.3, arp: [0, 3, 7, 12, 7, 3], arpRate: 8, release: 0.03 },
    arpSeventh: { wave: 'pulse12', volume: 0.3, arp: [0, 4, 7, 10, 7, 4], arpRate: 8, release: 0.03 },
  };

  // The main song: a one-bar count-in (3, 2, 1 on the beats and a run to the
  // first note), then A (the hook), B (long notes over other chords) and A2
  // (the hook with new answers). Layer 1 adds 16th hats and an arpeggio for
  // the last 10 seconds of a round.
  const main = {
    tempo: 120,
    trim: -0.6,
    instruments: {
      lead: { wave: 'pulse25', decay: 0.18, sustain: 0.65, release: 0.04, vibrato: [0.12, 6], vibratoDelay: 0.2 },
      short: { wave: 'pulse25', decay: 0.07, sustain: 0.3, release: 0.03 },
      bass: { wave: 'triangle', volume: 0.75, decay: 0.12, sustain: 0.55, release: 0.03 },
      ...DRUMS,
      ...STABS,
      ...ARPS,
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      bass: { instrument: 'bass', role: 'bass' },
      drums: { role: 'drums' },
      stab: { role: 'harmony' },
      arp: { role: 'harmony', layer: 1 },
      hats: { role: 'drums', layer: 1 },
    },
    patterns: {
      countIn: {
        lead: '- . . . . . . . . . . . D5:short Eb5:short E5:short .',
        bass: 'F3 . - . F3 . - . F3 . - . F3 . C3 .',
        drums: 'k . . . k . . . k . . . s s s s',
      },
      a: {
        lead: bars(
          'F5 . . D5 . . F5 . G5 . F5 . D5 . C5 .',
          'Eb5 . . G5 . . Bb5 . - . G5 . F5 . Eb5 .',
          'F5 . . D5 . . F5 . G5 . F5 . D5 . Bb4 .',
          'C5 . . . D5:short . C5 . A4 . . . - . . .',
          'D5 . . Bb4 . . D5 . F5 . D5 . G5 . . .',
          'G5 . . Eb5 . . G5 . Bb5 . G5 . F5 . Eb5 .',
          'E5 . . G5 . . Bb5 . - . G5 . E5 . C5 .',
          'F5 . . C5 . . A4 . C5:short . D5:short . Eb5:short . F5 .'),
        ...backing(SECTION_A),
        drums: drumSection(GROOVE),
        hats: bars(...SECTION_A.map(() => SIXTEENTHS)),
      },
      b: {
        lead: bars(
          'Bb5 . . . . . G5 . - . Eb5 . F5 . G5 .',
          'A5 . . . . . F5 . - . C5 . D5 . Eb5 .',
          'F5 . . . . . D5 . - . A4 . D5 . F5 .',
          'G5 . . . . . . . Bb5 . A5 . G5 . F5 .',
          'G5 . . . . . Eb5 . - . Bb4 . Eb5 . G5 .',
          'A5 . . . . . F5 . - . C6 . A5 . F5 .',
          'Ab5 . . . C6 . . Ab5 . . Eb5 . F5 . Ab5 .',
          'G5 . . . F5 . . . - . . . D5:short Eb5:short E5:short .'),
        ...backing(SECTION_B, stabPushBar),
        drums: drumSection(GROOVE_B),
        hats: bars(...SECTION_B.map(() => SIXTEENTHS)),
      },
      a2: {
        lead: bars(
          'F5 . . D5 . . F5 . G5 . F5 . D5 . C5 .',
          'Eb5 . . G5 . . Bb5 . C6 . Bb5 . G5 . Eb5 .',
          'F5 . . D5 . . F5 . G5 . F5 . D5 . Bb4 .',
          'C5 . . . D5:short . F5 . A5 . . . - . . .',
          'D5 . . Bb4 . . D5 . F5 . G5 . A5 . Bb5 .',
          'C6 . . Bb5 . . G5 . Bb5 . G5 . F5 . Eb5 .',
          'E5 . . G5 . . Bb5 . - . G5 . E5 . C5 .',
          'F5 . . C5 . . A4 . Bb4:short . B4:short . C5:short . E5:short .'),
        ...backing(SECTION_A),
        drums: drumSection(GROOVE),
        hats: bars(...SECTION_A.map(() => SIXTEENTHS)),
      },
    },
    order: ['countIn', 'a', 'b', 'a2'],
    loop: 1,
  };

  // The lobby song: the hook of the main song, slow and soft on a hollow
  // pulse, over half-note bass and a light beat. 12 bars, 24 seconds.
  const LOBBY_CHORDS = ['Bb', 'Eb', 'Bb', 'F', 'Gm', 'Eb', 'F', 'F', 'Bb', 'Eb', 'C7', 'F'];
  const lobby = {
    tempo: 120,
    trim: 1.2,
    instruments: {
      lead: { wave: 'pulse50', volume: 0.9, attack: 0.01, decay: 0.4, sustain: 0.5, release: 0.08, vibrato: [0.1, 5], vibratoDelay: 0.3 },
      bass: { wave: 'triangle', volume: 0.75, decay: 0.3, sustain: 0.5, release: 0.05 },
      k: DRUMS.k,
      r: { wave: 'metal', note: 'C6', volume: 0.25, decay: 0.04, sustain: 0 },
      h: DRUMS.h,
      ...ARPS,
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      bass: { instrument: 'bass', role: 'bass' },
      drums: { role: 'drums' },
      arp: { role: 'harmony' },
    },
    patterns: {
      loop: {
        lead: bars(
          'F5 . . . . . D5 . . . . . F5 . . .',
          'G5 . . . . . Eb5 . . . - . . . . .',
          'F5 . . . . . D5 . . . . . Bb4 . . .',
          'C5 . . . . . . . A4 . . . - . . .',
          'D5 . . . . . Bb4 . . . . . D5 . . .',
          'G5 . . . . . F5 . . . Eb5 . . . . .',
          'C5 . . . . . . . . . . . - . . .',
          '- . . . . . . . A4 . C5 . F5 . . .',
          'D5 . . . . . F5 . . . . . Bb5 . . .',
          'G5 . . . . . . . - . . . . . . .',
          'E5 . . . . . G5 . . . . . Bb5 . . .',
          'A5 . . . . . . . - . . . C5 . E5 .'),
        bass: bars(...LOBBY_CHORDS.map((name) => `${CHORDS[name][0]} . . . . . . . ${CHORDS[name][1]} . . . . . . .`)),
        drums: bars(...LOBBY_CHORDS.map(() => 'k . . h r . . h . . k h r . h .')),
        arp: bars(...LOBBY_CHORDS.map((name) => arpBar(CHORDS[name][3]))),
      },
    },
    order: ['loop'],
    loop: 0,
  };

  // The jingles: they play once at the end of a round, after the count of the shares.
  const win = {
    tempo: 150,
    trim: -0.7,
    instruments: {
      lead: { wave: 'pulse25', decay: 0.15, sustain: 0.7, release: 0.06, vibrato: [0.15, 6], vibratoDelay: 0.15 },
      bass: { wave: 'triangle', volume: 0.75, decay: 0.15, sustain: 0.6, release: 0.06 },
      ...DRUMS,
      arpMajor: { ...ARPS.arpMajor, arpRate: 20 },
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      bass: { instrument: 'bass', role: 'bass' },
      drums: { role: 'drums' },
      arp: { role: 'harmony' },
    },
    patterns: {
      fanfare: {
        lead: 'Bb4 . D5 . F5 . Bb5 . . . F5 . A5 . C6 . | D6 . . . . . . . . . . . - . . .',
        bass: 'Bb2 . . . Bb3 . . . F3 . . . C3 . . . | Bb2 . . . . . . . . . . . - . . .',
        drums: 'k . h . s . h . k . s . s s s s | k . . . . . . . . . . . . . . .',
        arp: 'Bb3:arpMajor . . . . . . . F3:arpMajor . . . . . . . | Bb3:arpMajor . . . . . . . . . . . - . . .',
      },
    },
    order: ['fanfare'],
    loop: null,
  };

  // The robots won: a falling, chromatic "wah wah" with a sad vibrato. Not harsh.
  const lose = {
    tempo: 120,
    trim: 0,
    instruments: {
      lead: { wave: 'pulse50', attack: 0.02, decay: 0.3, sustain: 0.6, release: 0.1, vibrato: [0.3, 5], vibratoDelay: 0.25 },
      bass: { wave: 'triangle', volume: 0.75, attack: 0.02, decay: 0.3, sustain: 0.6, release: 0.1 },
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      bass: { instrument: 'bass', role: 'bass' },
    },
    patterns: {
      wah: {
        lead: 'F5 . . . . . E5 . . . . . Eb5 . . . | . . . D5 . . . . . . . . . . . - ',
        bass: 'D3 . . . . . Db3 . . . . . C3 . . . | . . . B2 . . . . . . . . . . . - ',
      },
    },
    order: ['wah'],
    loop: null,
  };

  // A draw: a short question that does not come home to B-flat.
  const draw = {
    tempo: 120,
    trim: 1.5,
    instruments: {
      lead: { wave: 'pulse25', decay: 0.15, sustain: 0.6, release: 0.08, vibrato: [0.15, 6], vibratoDelay: 0.2 },
      bass: { wave: 'triangle', volume: 0.75, decay: 0.2, sustain: 0.6, release: 0.08 },
      k: DRUMS.k,
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      bass: { instrument: 'bass', role: 'bass' },
      drums: { role: 'drums' },
    },
    patterns: {
      huh: {
        lead: 'D5 . . F5 . . Eb5 . . . G5 . . . . . | . . . . . . . . - . . . . . . .',
        bass: 'Eb3 . . . . . . . C3 . . . . . . . | . . . . . . . . - . . . . . . .',
        drums: 'k . . k . . k . . . k . . . . . | . . . . . . . . . . . . . . . .',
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
