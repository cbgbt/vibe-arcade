// sound.js: the songs and effects of Moon Volley, as data for Kit.sound.define().
// docs/sound-and-feel.md tells the format, the level classes and the targets;
// scripts/measure-audio.mjs measures each of them.
//
// The music is in F major with the raised fourth (B natural) of the Lydian
// mode, the "floating" sound of the G/F chord. All songs use three rows in a
// beat (triplets), and the melodies sit on rows 0 and 2 of each beat: a lazy
// shuffle, so that the ball's slow arcs are felt in the rhythm. A bar is 12
// rows.
//
// All of it is in a function, so that its names do not meet the names of game.js.
(() => {
  /** Join bars (strings of 12 rows) into one pattern string. */
  function bars(...list) {
    return list.join(' | ');
  }

  /**
   * Return `text` (a pattern string) moved later by `rows` rows, with the last
   * rows put at the start. A copy of a melody a little later and quieter is an
   * echo; the rotation keeps the loop without a seam.
   */
  function delayRows(text, rows) {
    const tokens = text.split(/\s+/).filter((token) => token && token !== '|');
    return [...tokens.slice(-rows), ...tokens.slice(0, -rows)].join(' ');
  }

  // ------------------------------------------------------------- shared instruments

  const DRUMS = {
    k: { wave: 'triangle', note: 'A4', volume: 0.8, slide: -24, slideTime: 0.07, decay: 0.09, sustain: 0 },
    s: { wave: 'noise', note: 'C7', volume: 0.7, decay: 0.12, sustain: 0 },
    h: { wave: 'noise', note: 'C8', volume: 0.3, decay: 0.03, sustain: 0 },
    q: { wave: 'noise', note: 'C8', volume: 0.2, decay: 0.02, sustain: 0 },
    // A tom that falls a little: three of them in a row sound like a ball that bounces.
    tom: { wave: 'triangle', volume: 0.8, slide: -5, decay: 0.12, sustain: 0 },
    crash: { wave: 'noise', note: 'D7', volume: 0.6, decay: 0.9, sustain: 0 },
  };

  // Short chords on the off-beats: each plays its chord as a fast arpeggio.
  const STABS = {
    maj: { wave: 'pulse12', volume: 0.5, arp: [0, 4, 7], arpRate: 36, decay: 0.14, sustain: 0 },
    min: { wave: 'pulse12', volume: 0.5, arp: [0, 3, 7], arpRate: 36, decay: 0.14, sustain: 0 },
    dom: { wave: 'pulse12', volume: 0.5, arp: [0, 4, 7, 10], arpRate: 36, decay: 0.14, sustain: 0 },
  };

  // ------------------------------------------------------------- main song

  // Drum bars. The base is a half-time shuffle: a kick on 1 and 4, a snare on
  // 3. The late off-beats belong to the bass and the stabs, so that their
  // attacks do not pile up on one row.
  const DRUM_BAR = 'k . h h . . s . h k . h';
  const DRUM_TOMS = 'k . h h . . s . h E5:tom C5:tom A4:tom';
  const DRUM_FILL = 'k . s s . s k . s E5:tom C5:tom A4:tom';
  const DRUM_LIGHT = 'k . h . . . s . h k . h';
  // Layer 1 (match point): a backbeat and triplet hats that double the drive.
  const DRIVE_BAR = 'q . q s . q q . q s . q';

  // Bass: a root, a lazy bounce to the fifth on the late off-beat, and a step
  // that leads to the next root.
  /** Return one bass bar: root on 1, fifth late in beat 2, root on 3, then a step to the next chord. */
  function bassBar(root, fifth, step) {
    return `${root} . . - . ${fifth} ${root} . . - . ${step}`;
  }

  /** Return one bar of off-beat chord stabs on the late off-beats of 2 and 4. */
  function stabBar(chord) {
    return `- . . . . ${chord} . . . . . ${chord}`;
  }

  /** Return one bar of stabs on all four late off-beats (busier). */
  function stabBarBusy(chord) {
    return `- . ${chord} . . ${chord} . . ${chord} . . ${chord}`;
  }

  /**
   * Return one bar of the layer-1 arpeggio: the chord one triplet after 1 and
   * after 3, high and thin. After the beat, its attack does not add to the
   * attacks of the lead, the bass and the kick.
   */
  function sparkleBar(chord) {
    return `- ${chord} . . . . . ${chord} . . . .`;
  }

  const main = {
    tempo: 120,
    rows: 3,
    trim: 1.3,
    instruments: {
      lead: { wave: 'pulse25', volume: 0.85, decay: 0.25, sustain: 0.72, release: 0.06, vibrato: [0.18, 5.5], vibratoDelay: 0.22 },
      bass: { wave: 'triangle', volume: 0.6, decay: 0.2, sustain: 0.55, release: 0.04 },
      answer: { wave: 'pulse50', volume: 0.42, decay: 0.18, sustain: 0.45, release: 0.05 },
      ...STABS,
      sparkM: { wave: 'pulse12', volume: 0.28, arp: [0, 4, 7, 12], arpRate: 18, decay: 0.5, sustain: 0.35, release: 0.08 },
      sparkm: { wave: 'pulse12', volume: 0.28, arp: [0, 3, 7, 12], arpRate: 18, decay: 0.5, sustain: 0.35, release: 0.08 },
      ...DRUMS,
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      bass: { instrument: 'bass', role: 'bass' },
      drums: { role: 'drums' },
      counter: { instrument: 'answer', role: 'harmony' },
      sparkle: { role: 'harmony', layer: 1 },
      drive: { role: 'drums', layer: 1 },
    },
    patterns: {
      // A, bars 1-4: F | G/F | Am | Dm. The theme: a leap up, a float, a slow fall.
      a: {
        lead: bars(
          'A4 . C5 F5 . . . . E5 D5 . C5',
          'B4 . . D5 . . G5 . . . . -',
          'E5 . . . . C5 A4 . . C5 . E5',
          'D5 . . . . . . . - . . A4'),
        bass: bars(bassBar('F3', 'C3', 'E3'), bassBar('F3', 'D3', 'B2'), bassBar('A2', 'E3', 'C#3'), bassBar('D3', 'A2', 'C3')),
        counter: bars(stabBar('F4:maj'), stabBar('G4:maj'), stabBar('A4:min'), stabBar('D4:min')),
        drums: bars(DRUM_BAR, DRUM_BAR, DRUM_BAR, DRUM_TOMS),
        sparkle: bars(sparkleBar('F5:sparkM'), sparkleBar('G5:sparkM'), sparkleBar('A5:sparkm'), sparkleBar('D5:sparkm')),
        drive: bars(DRIVE_BAR, DRIVE_BAR, DRIVE_BAR, DRIVE_BAR),
      },
      // A again, with busier stabs.
      a2: {
        lead: bars(
          'A4 . C5 F5 . . . . E5 D5 . C5',
          'B4 . . D5 . . G5 . . . . -',
          'E5 . . . . C5 A4 . . C5 . E5',
          'D5 . . . . . . . - . . A4'),
        bass: bars(bassBar('F3', 'C3', 'E3'), bassBar('F3', 'D3', 'B2'), bassBar('A2', 'E3', 'C#3'), bassBar('D3', 'A2', 'C3')),
        counter: bars(stabBarBusy('F4:maj'), stabBarBusy('G4:maj'), stabBarBusy('A4:min'), stabBarBusy('D4:min')),
        drums: bars(DRUM_BAR, DRUM_BAR, DRUM_BAR, DRUM_TOMS),
        sparkle: bars(sparkleBar('F5:sparkM'), sparkleBar('G5:sparkM'), sparkleBar('A5:sparkm'), sparkleBar('D5:sparkm')),
        drive: bars(DRIVE_BAR, DRIVE_BAR, DRIVE_BAR, DRIVE_BAR),
      },
      // A, the last time: the theme with more motion.
      a3: {
        lead: bars(
          'C5 . A4 C5 . F5 . . A5 G5 . F5',
          'D5 . B4 D5 . G5 . . . . . -',
          'E5 . C5 A4 . C5 E5 . . A5 . G5',
          'F5 . E5 D5 . . . . - . . A4'),
        bass: bars(bassBar('F3', 'C3', 'E3'), bassBar('F3', 'D3', 'B2'), bassBar('A2', 'E3', 'C#3'), bassBar('D3', 'A2', 'C3')),
        counter: bars(stabBar('F4:maj'), stabBar('G4:maj'), stabBar('A4:min'), stabBar('D4:min')),
        drums: bars(DRUM_BAR, DRUM_BAR, DRUM_BAR, DRUM_TOMS),
        sparkle: bars(sparkleBar('F5:sparkM'), sparkleBar('G5:sparkM'), sparkleBar('A5:sparkm'), sparkleBar('D5:sparkm')),
        drive: bars(DRIVE_BAR, DRIVE_BAR, DRIVE_BAR, DRIVE_BAR),
      },
      // Bars 5-8: Bb | C | F | C7, a cadence that falls back to the start.
      close: {
        lead: bars(
          'Bb4 . D5 F5 . . . . E5 D5 . C5',
          'C5 . . E5 . . G5 . . . A5 G5',
          'F5 . . . . C5 A4 . . F4 . A4',
          'E5 . . D5 . Bb4 G4 . . . . -'),
        bass: bars(bassBar('Bb2', 'F3', 'B2'), bassBar('C3', 'G3', 'E3'), bassBar('F3', 'C3', 'D3'), bassBar('C3', 'G3', 'E3')),
        counter: bars(stabBar('Bb3:maj'), stabBar('C4:maj'), stabBar('F4:maj'), stabBar('C4:dom')),
        drums: bars(DRUM_BAR, DRUM_BAR, DRUM_BAR, DRUM_FILL),
        sparkle: bars(sparkleBar('Bb4:sparkM'), sparkleBar('C5:sparkM'), sparkleBar('F5:sparkM'), sparkleBar('C5:sparkM')),
        drive: bars(DRIVE_BAR, DRIVE_BAR, DRIVE_BAR, DRIVE_BAR),
      },
      // Bars 5-8 the second time: the melody climbs to its peak and opens the B part.
      rise: {
        lead: bars(
          'Bb4 . D5 F5 . . . . E5 D5 . C5',
          'C5 . . E5 . . G5 . . . A5 G5',
          'F5 . . A5 . . C6 . . . . .',
          'Bb5 . A5 G5 . . E5 . . - . .'),
        bass: bars(bassBar('Bb2', 'F3', 'B2'), bassBar('C3', 'G3', 'E3'), bassBar('F3', 'C3', 'D3'), bassBar('C3', 'G3', 'C#3')),
        counter: bars(stabBar('Bb3:maj'), stabBar('C4:maj'), stabBarBusy('F4:maj'), stabBarBusy('C4:dom')),
        drums: bars(DRUM_BAR, DRUM_BAR, DRUM_BAR, DRUM_FILL),
        sparkle: bars(sparkleBar('Bb4:sparkM'), sparkleBar('C5:sparkM'), sparkleBar('F5:sparkM'), sparkleBar('C5:sparkM')),
        drive: bars(DRIVE_BAR, DRIVE_BAR, DRIVE_BAR, DRIVE_BAR),
      },
      // B, bars 1-4: Dm | Bb | F | C. A call in the lead, an answer in the counter line.
      b1: {
        lead: bars(
          'A4 . D5 . . F5 . . - . . .',
          'F5 . D5 . . Bb4 . . - . . .',
          'A4 . C5 . . F5 . . - . . .',
          'E5 . . G5 . . . . - . . .'),
        bass: bars(bassBar('D3', 'A2', 'C3'), bassBar('Bb2', 'F3', 'E3'), bassBar('F3', 'C3', 'D3'), bassBar('C3', 'G3', 'C#3')),
        counter: bars(
          '- . . . . . . . D5 C5 . A4',
          '- . . . . . . . F4 G4 . A4',
          '- . . . . . . . C5 A4 . F4',
          '- . . . . . . . G4 A4 . Bb4'),
        drums: bars(DRUM_LIGHT, DRUM_LIGHT, DRUM_LIGHT, DRUM_TOMS),
        sparkle: bars(sparkleBar('D5:sparkm'), sparkleBar('Bb4:sparkM'), sparkleBar('F5:sparkM'), sparkleBar('C5:sparkM')),
        drive: bars(DRIVE_BAR, DRIVE_BAR, DRIVE_BAR, DRIVE_BAR),
      },
      // B, bars 5-8: Dm | Bb | Gm | C7, and a run up into A.
      b2: {
        lead: bars(
          'A5 . F5 . . D5 . . - . . .',
          'F5 . D5 . . Bb4 . . - . . .',
          'G4 . Bb4 D5 . . G5 . . F5 . .',
          'E5 . . . . . . . - . . .'),
        bass: bars(bassBar('D3', 'A2', 'C3'), bassBar('Bb2', 'F3', 'F#3'), bassBar('G3', 'D3', 'B2'), bassBar('C3', 'G3', 'E3')),
        counter: bars(
          '- . . . . . . . D5 C5 . A4',
          '- . . . . . . . D5 C5 . Bb4',
          '- . . . . . . . . . . .',
          '- . . . . . . . E4 G4 Bb4 C5'),
        drums: bars(DRUM_LIGHT, DRUM_LIGHT, DRUM_LIGHT, DRUM_FILL),
        sparkle: bars(sparkleBar('D5:sparkm'), sparkleBar('Bb4:sparkM'), sparkleBar('G4:sparkm'), sparkleBar('C5:sparkM')),
        drive: bars(DRIVE_BAR, DRIVE_BAR, DRIVE_BAR, DRIVE_BAR),
      },
    },
    // 32 bars, 64 s: A A' B A''.
    order: ['a', 'close', 'a2', 'rise', 'b1', 'b2', 'a3', 'close'],
    loop: 0,
  };

  // ------------------------------------------------------------- lobby song

  // The ready screen: the theme slow and soft, with an echo, half-time bass
  // and a few drums. 16 bars at 104 beats a minute: 37 s.
  const LOBBY_LEAD = bars(
    'A4 . C5 F5 . . . . . . . -',
    '. . . . . . D5 . . B4 . .',
    'C5 . . . . . A4 . . . . -',
    'B4 . . . . . . . . - . .',
    'E5 . . . . C5 A4 . . . . -',
    'D5 . . F5 . . A5 . . . . -',
    'F5 . . D5 . . Bb4 . . . . -',
    'C5 . . E5 . . G5 . . . . -',
    'A5 . . G5 . . F5 . . . . -',
    '. . . . . . D5 . . B4 . .',
    'C5 . . A4 . . F5 . . . . -',
    'G5 . . . . . . . . - . .',
    'E5 . . C5 . . A4 . . . . -',
    'D5 . . F5 . . A5 . . . . -',
    'F5 . . E5 . . D5 . . . . -',
    'E5 . . . . . G4 . . - . .');

  /** Return one lobby bass bar: a root and a fifth, half a bar each. */
  function slowBass(root, fifth) {
    return `${root} . . . . . ${fifth} . . . . -`;
  }

  const LOBBY_BASS_HALF = bars(
    slowBass('F3', 'C3'), slowBass('F3', 'D3'), slowBass('F3', 'C3'), slowBass('F3', 'D3'),
    slowBass('A2', 'E3'), slowBass('D3', 'A2'), slowBass('Bb2', 'F3'), slowBass('C3', 'G3'));
  const LOBBY_DRUM_BAR = 'k . . . . h . . . . . h';
  const LOBBY_DRUM_TOMS = 'k . . . . h . . . E5:tom C5:tom A4:tom';
  const LOBBY_DRUM_HALF = bars(
    LOBBY_DRUM_BAR, LOBBY_DRUM_BAR, LOBBY_DRUM_BAR, LOBBY_DRUM_TOMS,
    LOBBY_DRUM_BAR, LOBBY_DRUM_BAR, LOBBY_DRUM_BAR, LOBBY_DRUM_TOMS);

  const lobby = {
    tempo: 104,
    rows: 3,
    trim: 2,
    instruments: {
      lead: { wave: 'pulse50', decay: 0.4, sustain: 0.55, release: 0.1, vibrato: [0.2, 4.5], vibratoDelay: 0.3 },
      echo: { wave: 'pulse12', volume: 0.35, decay: 0.4, sustain: 0.4, release: 0.1 },
      bass: { wave: 'triangle', volume: 0.7, decay: 0.5, sustain: 0.5, release: 0.08 },
      ...DRUMS,
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      echo: { instrument: 'echo', role: 'harmony' },
      bass: { instrument: 'bass', role: 'bass' },
      drums: { role: 'drums' },
    },
    patterns: {
      theme: {
        lead: LOBBY_LEAD,
        // The echo is one beat later: the moon has no air, but the music may.
        echo: delayRows(LOBBY_LEAD, 3),
        bass: bars(LOBBY_BASS_HALF, LOBBY_BASS_HALF),
        drums: bars(LOBBY_DRUM_HALF, LOBBY_DRUM_HALF),
      },
    },
    order: ['theme'],
    loop: 0,
  };

  // ------------------------------------------------------------- jingles

  // The match starts: a rising F major arpeggio and a snare roll that lands on
  // the first beat of the main song. One bar, 2 s; the first serve drops at its end.
  const kickoff = {
    tempo: 120,
    rows: 3,
    trim: 0,
    instruments: {
      lead: { wave: 'pulse25', decay: 0.2, sustain: 0.6, release: 0.05, vibrato: [0.2, 6], vibratoDelay: 0.15 },
      bass: { wave: 'triangle', volume: 0.75, decay: 0.2, sustain: 0.55, release: 0.04 },
      ...STABS,
      ...DRUMS,
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      bass: { instrument: 'bass', role: 'bass' },
      counter: { role: 'harmony' },
      drums: { role: 'drums' },
    },
    patterns: {
      go: {
        lead: 'C5 . F5 A5 . . C6 . . . . -',
        bass: 'F3 . . . . C3 F3 . . C3 . -',
        counter: '- . . . . F4:maj . . . C4:dom . -',
        drums: 'k . . s . . k . s s s s',
      },
    },
    order: ['go'],
    loop: null,
  };

  // A match is won: I, IV, V, I in F, up to a held high F. 3 bars, 6 s.
  const victory = {
    tempo: 120,
    rows: 3,
    trim: -0.6,
    instruments: {
      lead: { wave: 'pulse25', decay: 0.3, sustain: 0.7, release: 0.2, vibrato: [0.2, 6], vibratoDelay: 0.2 },
      bass: { wave: 'triangle', volume: 0.75, decay: 0.2, sustain: 0.55, release: 0.1 },
      ...STABS,
      hold: { wave: 'pulse12', volume: 0.4, arp: [0, 4, 7, 12], arpRate: 18, decay: 1.2, sustain: 0.2, release: 0.3 },
      ...DRUMS,
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      bass: { instrument: 'bass', role: 'bass' },
      counter: { role: 'harmony' },
      drums: { role: 'drums' },
    },
    patterns: {
      fanfare: {
        lead: bars('C5 . F5 A5 . C6 . . A5 C6 . .', 'D6 . . . . Bb5 C6 . . . . E6', 'F6 . . . . . . . . . . -'),
        bass: bars('F3 . . C3 . . F3 . . A3 . .', 'Bb2 . . F3 . . C3 . . G3 . E3', 'F3 . . . . . . . . . . -'),
        counter: bars(stabBar('F4:maj'), '- . . . . Bb3:maj . . . . . C4:dom', 'F4:hold . . . . . . . . . . -'),
        drums: bars('k . h s . h k . h s . h', 'k . h s . h k . s s s s', 'crash . . . . . . . . . . .'),
      },
    },
    order: ['fanfare'],
    loop: null,
  };

  // The robot won against a person: a slow fall in D minor that ends on its
  // tonic. Sad, not harsh. 2 bars at 96 beats a minute, 5 s.
  const defeat = {
    tempo: 96,
    rows: 3,
    trim: 1.7,
    instruments: {
      lead: { wave: 'pulse50', decay: 0.4, sustain: 0.55, release: 0.25, vibrato: [0.25, 5], vibratoDelay: 0.2 },
      bass: { wave: 'triangle', volume: 0.75, decay: 0.4, sustain: 0.5, release: 0.2 },
      ...DRUMS,
    },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      bass: { instrument: 'bass', role: 'bass' },
      drums: { role: 'drums' },
    },
    patterns: {
      fall: {
        lead: bars('A5 . . F5 . . E5 . . D5 . .', 'C#5 . . . . . D5 . . . . -'),
        bass: bars('D3 . . . . . Bb2 . . . . .', 'A2 . . . . . D3 . . . . -'),
        drums: bars('k . . . . . . . . . . .', 'E5:tom . . C5:tom . . A4:tom . . . . .'),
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
