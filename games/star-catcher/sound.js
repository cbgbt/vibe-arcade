// sound.js: the songs and effects of Star Catcher, as data for Kit.sound.define().
// docs/sound-and-feel.md tells the format, the level classes and the targets;
// scripts/measure-audio.mjs measures each of them.
//
// The music is in E major at 120 beats a minute, so one beat is half a
// second and each second of the round clock falls on a beat: the timer
// warning ticks in time with the music. The main song is 30 bars, which is
// exactly one 60-second round; its climax starts at the last 10 seconds,
// when the game sets the intensity to 1, and the whistle at 0 falls on the
// downbeat where the loop starts again.
//
// The lead lines are written out bar by bar. The bass, the twinkle
// arpeggio, the counter line and the drums come from the chord of each bar,
// by the small builders below, so that a change of harmony changes all
// parts together.
(() => {
  const ROWS_IN_BAR = 16;       // 16th notes: rows 0 to 15 of a bar.

  /**
   * The chords of the songs. root and fifth: the bass notes (A2 or higher).
   * tones: four chord notes for the twinkle arpeggio, low to high.
   * guide: one note for the counter line, chosen so that it moves by step.
   */
  const CHORDS = {
    E: { root: 'E3', fifth: 'B2', tones: ['E4', 'G#4', 'B4', 'D#5'], guide: 'G#4' },
    Gm: { root: 'G#3', fifth: 'D#3', tones: ['D#4', 'F#4', 'G#4', 'B4'], guide: 'F#4' },
    A: { root: 'A2', fifth: 'E3', tones: ['E4', 'A4', 'C#5', 'G#4'], guide: 'E4' },
    B: { root: 'B2', fifth: 'F#3', tones: ['F#4', 'B4', 'D#5', 'A4'], guide: 'F#4' },
    Bs: { root: 'B2', fifth: 'F#3', tones: ['F#4', 'B4', 'E5', 'A4'], guide: 'E4' },
    Cm: { root: 'C#3', fifth: 'G#3', tones: ['E4', 'G#4', 'C#5', 'B4'], guide: 'E4' },
    Fm: { root: 'F#3', fifth: 'C#3', tones: ['F#4', 'A4', 'C#5', 'E5'], guide: 'A4' },
  };

  // One bar of each part as a template. In a bass template R is the root
  // and F the fifth; in the twinkle template a digit is an index in `tones`;
  // in the counter template G is the guide note.
  const MAIN_BASS = 'R . - R . - F . R . - R F . R .';
  const LOBBY_BASS = 'R . . . . . . . F . . . R . . .';
  const TWINKLE = '. 0 2 . 1 3 . 2 . 0 2 . 1 3 . 2';
  const LOBBY_TWINKLE = '0 . 1 . 2 . 3 . 2 . 1 . 3 . 2 .';
  const COUNTER = 'G - G - G - G - G - G - G - G -';
  const DRUMS = {
    beat: 'k . h . s . h k . . k . s . h .',
    fill: 'k . h . s . h k . . k . s s s s',
    riser: 'k . . . s . . . s . s . s s s s',
    lobby: 'k . . . . . h . s . . . . . h .',
    lobbyEnd: 'k . . . . . h . s . . . s . s s',
  };
  const DRIVE = 'q q o q q q o q q q o q q q o q';

  /** Return the 16 tokens of a bar string; throw when it does not have 16. */
  function barTokens(where, text) {
    const tokens = text.split(/\s+/).filter(Boolean);
    if (tokens.length !== ROWS_IN_BAR) throw new Error(`sound.js: ${where} has ${tokens.length} rows, not ${ROWS_IN_BAR}`);
    return tokens;
  }

  /**
   * Fill a part `template` for one bar. `chord` is a chord name, or two names
   * for a bar whose chord changes at its middle. `fill(token, chord)` returns
   * the row token for a template token.
   */
  function fillBar(template, chord, fill) {
    const names = Array.isArray(chord) ? chord : [chord, chord];
    return barTokens('a template', template)
      .map((token, row) => (token === '.' || token === '-' ? token : fill(token, CHORDS[names[row < 8 ? 0 : 1]])))
      .join(' ');
  }

  /**
   * Build a pattern from a list of bars. Each bar is [chord, lead, drums]:
   * a chord name (or two), the lead as 16 tokens, and a name in DRUMS.
   * `style` gives the bass and twinkle templates and the layer-1 parts.
   */
  function pattern(bars, style) {
    const parts = { lead: [], bass: [], twinkle: [], drums: [] };
    if (style.layered) Object.assign(parts, { counter: [], drive: [] });
    bars.forEach(([chord, lead, drums], index) => {
      parts.lead.push(barTokens(`bar ${index + 1} of the lead '${lead}'`, lead).join(' '));
      parts.bass.push(fillBar(style.bass, chord, (token, c) => (token === 'R' ? c.root : c.fifth)));
      parts.twinkle.push(fillBar(style.twinkle, chord, (token, c) => c.tones[Number(token)]));
      parts.drums.push(DRUMS[drums]);
      if (style.layered) {
        parts.counter.push(fillBar(COUNTER, chord, (token, c) => c.guide));
        parts.drive.push(DRIVE);
      }
    });
    return Object.fromEntries(Object.entries(parts).map(([name, list]) => [name, list.join(' | ')]));
  }

  const MAIN_STYLE = { bass: MAIN_BASS, twinkle: TWINKLE, layered: true };
  const LOBBY_STYLE = { bass: LOBBY_BASS, twinkle: LOBBY_TWINKLE, layered: false };

  // The motif of the game: a falling 3 + 3 + 2 figure, as a star that falls
  // and bounces into the bowl.
  const MOTIF = 'G#5 . . E5 . . B4 . C#5 . E5 . . . . .';

  /** The drums of every song: a kick that is a falling triangle, a snare and hats of noise. */
  const DRUM_KIT = {
    k: { wave: 'triangle', note: 'A4', volume: 0.8, slide: -24, slideTime: 0.08, decay: 0.09, sustain: 0 },
    s: { wave: 'noise', note: 'C7', volume: 0.7, decay: 0.12, sustain: 0 },
    h: { wave: 'noise', note: 'C8', volume: 0.3, decay: 0.03, sustain: 0 },
    o: { wave: 'noise', note: 'C8', volume: 0.3, decay: 0.09, sustain: 0 },
    q: { wave: 'noise', note: 'C8', volume: 0.24, decay: 0.02, sustain: 0 },
  };

  /** The voices of the main song and the lobby song. */
  const BAND = {
    lead: { wave: 'pulse25', decay: 0.25, sustain: 0.7, release: 0.06, vibrato: [0.12, 5.5], vibratoDelay: 0.25 },
    bass: { wave: 'triangle', volume: 0.6, decay: 0.2, sustain: 0.6, release: 0.04 },
    twinkle: { wave: 'pulse50', volume: 0.45, decay: 0.14, sustain: 0.12, release: 0.05 },
    counter: { wave: 'triangle', volume: 0.6, decay: 0.08, sustain: 0.35, release: 0.02 },
    ...DRUM_KIT,
  };

  // The main song: 30 bars of 2 s, one round. A (8 bars), A again with a
  // new end (8), B in the relative minor area (8), one bar that rises, the
  // climax (4), and one bar that turns back to the start.
  const main = {
    tempo: 120,
    trim: -0.1,
    instruments: BAND,
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      bass: { instrument: 'bass', role: 'bass' },
      twinkle: { instrument: 'twinkle', role: 'harmony' },
      drums: { role: 'drums' },
      counter: { instrument: 'counter', role: 'harmony', layer: 1 },
      drive: { role: 'drums', layer: 1 },
    },
    patterns: {
      a1: pattern([
        ['E', MOTIF, 'beat'],
        ['Gm', 'D#5 . . B4 . . G#4 . B4 . D#5 . . . F#5 .', 'beat'],
      ], MAIN_STYLE),
      a2: pattern([
        ['A', 'E5 . . C#5 . . A4 . C#5 . E5 . A5 . G#5 .', 'beat'],
        ['B', 'F#5 . . . . . D#5 . . . B4 . C#5 . D#5 .', 'beat'],
      ], MAIN_STYLE),
      a3: pattern([
        ['E', MOTIF, 'beat'],
        ['Cm', 'E5 . . C#5 . . G#4 . B4 . C#5 . . . E5 .', 'beat'],
      ], MAIN_STYLE),
      a4: pattern([
        [['A', 'Fm'], 'F#5 . . E5 . . C#5 . A5 . . . G#5 . F#5 .', 'beat'],
        [['Bs', 'B'], 'E5 . . . . . . . D#5 . . . - . . .', 'fill'],
      ], MAIN_STYLE),
      a5: pattern([
        ['E', 'B5 . . G#5 . . E5 . F#5 . G#5 . . . . .', 'beat'],
        ['Cm', 'E5 . . C#5 . . B4 . C#5 . E5 . . . G#5 .', 'beat'],
      ], MAIN_STYLE),
      a6: pattern([
        ['A', 'A5 . . G#5 . . F#5 . E5 . . . F#5 . G#5 .', 'beat'],
        [['Fm', 'B'], 'F#5 . . . E5 . D#5 . . . B4 . D#5 . F#5 .', 'fill'],
      ], MAIN_STYLE),
      b1: pattern([
        ['A', 'G#5 . . . . . E5 . . . C#5 . E5 . . .', 'beat'],
        ['B', 'F#5 . . . . . D#5 . . . B4 . . . - .', 'beat'],
      ], MAIN_STYLE),
      b2: pattern([
        ['Gm', 'B5 . . . . . G#5 . . . D#5 . F#5 . . .', 'beat'],
        ['Cm', 'E5 . . . . . . . - . C#5 . E5 . G#5 .', 'beat'],
      ], MAIN_STYLE),
      b3: pattern([
        ['Fm', 'A5 . . . . . F#5 . . . C#5 . E5 . . .', 'beat'],
        ['B', 'D#5 . . . F#5 . . . B5 . . . A5 . . .', 'beat'],
      ], MAIN_STYLE),
      b4: pattern([
        [['Gm', 'Cm'], 'G#5 . . . F#5 . . D#5 . . . . C#5 . E5 .', 'beat'],
        [['Fm', 'B'], 'F#5 . . . . . . . - . . . D#5 . F#5 .', 'fill'],
      ], MAIN_STYLE),
      rise: pattern([
        ['Bs', 'B4 . . . . . . . E5 . F#5 . A5 . B5 .', 'riser'],
      ], MAIN_STYLE),
      c1: pattern([
        ['E', MOTIF, 'beat'],
        ['Cm', 'E5 . . C#5 . . G#4 . B4 . C#5 . . . E5 .', 'beat'],
      ], MAIN_STYLE),
      c2: pattern([
        ['A', 'F#5 . . E5 . . C#5 . A5 . . . G#5 . F#5 .', 'beat'],
        ['B', 'F#5 . . . G#5 . . . A5 . . . B5 . . .', 'beat'],
      ], MAIN_STYLE),
      turn: pattern([
        [['A', 'B'], 'C#6 . . . B5 . . . A5 . G#5 . F#5 . D#5 .', 'fill'],
      ], MAIN_STYLE),
    },
    order: ['a1', 'a2', 'a3', 'a4', 'a1', 'a2', 'a5', 'a6', 'b1', 'b2', 'b3', 'b4', 'rise', 'c1', 'c2', 'turn'],
    loop: 0,
  };

  // The lobby song: 12 bars (24 s), the main motif with space around it, a
  // soft lead, half-time drums, the same twinkle.
  const lobby = {
    tempo: 120,
    trim: 1.4,
    instruments: { ...BAND, lead: { wave: 'pulse50', decay: 0.4, sustain: 0.55, release: 0.12, vibrato: [0.15, 5], vibratoDelay: 0.3 } },
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      bass: { instrument: 'bass', role: 'bass' },
      twinkle: { instrument: 'twinkle', role: 'harmony' },
      drums: { role: 'drums' },
    },
    patterns: {
      l1: pattern([
        ['E', 'G#5 . . E5 . . B4 . . . . . . . . .', 'lobby'],
        ['Cm', 'C#5 . . E5 . . G#5 . . . . . E5 . . .', 'lobby'],
        ['A', 'F#5 . . E5 . . C#5 . . . . . . . . .', 'lobby'],
        [['Bs', 'B'], 'E5 . . . . . . . D#5 . . . . . . -', 'lobby'],
      ], LOBBY_STYLE),
      l2: pattern([
        ['E', 'B5 . . G#5 . . E5 . F#5 . G#5 . . . . .', 'lobby'],
        ['Cm', 'E5 . . . . . C#5 . . . B4 . C#5 . . .', 'lobby'],
        ['A', 'A4 . . . C#5 . . . E5 . . . G#5 . . .', 'lobby'],
        ['B', 'F#5 . . . . . . . - . . . . . . .', 'lobby'],
      ], LOBBY_STYLE),
      l3: pattern([
        ['E', MOTIF, 'lobby'],
        ['Gm', 'D#5 . . B4 . . G#4 . . . . . . . . .', 'lobby'],
        ['A', 'E5 . . C#5 . . A4 . . . . . . . . .', 'lobby'],
        [['Bs', 'B'], 'B4 . . . . . . . - . . . . . . .', 'lobbyEnd'],
      ], LOBBY_STYLE),
    },
    order: ['l1', 'l2', 'l3'],
    loop: 0,
  };

  // The countdown before a round: 1.5 bars (3 s). The game plays the count
  // effect on rows 0, 8 and 16 (each second); the song holds the dominant
  // under it and rolls the snare into the downbeat of the main song.
  const countdown = {
    tempo: 120,
    trim: 0.1,
    instruments: BAND,
    channels: {
      lead: { instrument: 'lead', role: 'lead' },
      bass: { instrument: 'bass', role: 'bass' },
      twinkle: { instrument: 'twinkle', role: 'harmony' },
      drums: { role: 'drums' },
    },
    patterns: {
      count: {
        lead: 'F#4 . . . . . . - | A4 . . . . . . - | B4 . . . D#5 . F#5 .',
        bass: 'B2 . . . . . . - | B2 . . . . . . - | B2 . B2 . B2 . B2 .',
        twinkle: 'F#4 . B4 . E5 . B4 . | F#4 . B4 . E5 . B4 . | F#4 . B4 . D#5 . F#5 .',
        drums: 'k . . . . . . . | k . . . . . . . | k . s . s s s s',
      },
    },
    order: ['count'],
    loop: null,
  };

  /** The voices of the jingles: a brighter lead and a chip chord. */
  const JINGLE_BAND = {
    lead: { wave: 'pulse25', decay: 0.5, sustain: 0.5, release: 0.1, vibrato: [0.2, 6], vibratoDelay: 0.15 },
    bass: { wave: 'triangle', volume: 0.6, decay: 0.3, sustain: 0.5, release: 0.05 },
    maj: { wave: 'pulse12', volume: 0.3, arp: [0, 4, 7, 12], decay: 0.4, sustain: 0.4, release: 0.1 },
    sus: { wave: 'pulse12', volume: 0.3, arp: [0, 5, 7, 12], decay: 0.4, sustain: 0.4, release: 0.1 },
    c: { wave: 'noise', note: 'G7', volume: 0.5, decay: 0.5, sustain: 0 },
    ...DRUM_KIT,
  };
  const JINGLE_CHANNELS = {
    lead: { instrument: 'lead', role: 'lead' },
    bass: { instrument: 'bass', role: 'bass' },
    chord: { role: 'harmony' },
    drums: { role: 'drums' },
  };

  // The win: IV and V go up in arpeggios and land on a held E major (2.6 s).
  const win = {
    tempo: 150,
    trim: 0,
    instruments: JINGLE_BAND,
    channels: JINGLE_CHANNELS,
    patterns: {
      win: {
        lead: 'A4 C#5 E5 . A5 . . . B4 D#5 F#5 . B5 . . . | E6 . . . . . . . . . . . . . . -',
        bass: 'A2 . . . A3 . . . B2 . . . B3 . . . | E3 . . . . . . . B2 . . . E3 . . -',
        chord: 'A4:maj . . . . . . . B4:maj . . . . . . . | E4:maj . . . . . . . . . . . . . . -',
        drums: 'k . s . k . s . k . s . k s s s | c . . . . . . . . . . . . . . .',
      },
    },
    order: ['win'],
    loop: null,
  };

  // A draw: the same rise, but it stops on a suspended chord that does not
  // resolve, as a question.
  const draw = {
    tempo: 150,
    trim: 0.9,
    instruments: JINGLE_BAND,
    channels: JINGLE_CHANNELS,
    patterns: {
      draw: {
        lead: 'C#5 . E5 . A5 . . . D#5 . F#5 . B5 . . . | E5 . . . . . . . . . . . . . . -',
        bass: 'A2 . . . . . . . B2 . . . . . . . | B2 . . . . . . . . . . . . . . -',
        chord: 'A4:maj . . . . . . . B4:maj . . . . . . . | B4:sus . . . . . . . . . . . . . . -',
        drums: 'k . . . s . . . k . . . s . . . | k . . . . . . . . . . . . . . .',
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
      go: { level: 'reward', trim: -1.4, parts: [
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
