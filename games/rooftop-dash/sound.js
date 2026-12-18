// sound.js: the songs and effects of Rooftop Dash, as data for Kit.sound.define().
//
// The music is a night chase over the roofs in F# minor at 156 beats a
// minute: a pumping bass in 3-3-2, a lead hook that climbs F#-A-C# and
// answers itself one step down, and the dominant C# major at the end of each
// line that pulls back to F# minor. The speed of the run brings in two
// layers: chord arpeggios (layer 1) and sixteenth hats with a ride (layer 2).
// The lobby plays the same hook at half speed; the count, the win and the end
// are short jingles in the same key. The effects use the same voices and keep
// to the key where they have a pitch.
//
// docs/sound-and-feel.md tells the format, the level classes and the targets;
// scripts/measure-audio.mjs measures each of them.

(() => {
  /**
   * Return the rows of a channel from a short form: each item is a token and
   * its length in rows, 'F#5/3' (a note for three rows), '-/2' (silence for
   * two rows) or './4' (the note goes on); '|' is a bar line for the eye.
   */
  function rows(text) {
    return text.trim().split(/\s+/).map((item) => {
      if (item === '|') return '|';
      const [token, count = '1'] = item.split('/');
      return [token, ...Array(Number(count) - 1).fill('.')].join(' ');
    }).join(' ');
  }

  /** Return `text` (rows in the short form) `times` times, as one string in the short form. */
  function times(text, count) {
    return Array(count).fill(text).join(' | ');
  }

  /** The bass of one bar in 3-3-2: the root, the root, its octave; the root, the root, a note that leads on. */
  function drive(root, octave, lead) {
    return `${root}/3 ${root}/3 ${octave}/2 ${root}/3 ${root}/3 ${lead}/2`;
  }

  /** The bass of one bar in eighths, with the octave on the off-beats. */
  function pump(root, octave) {
    return `${root}/2 ${root}/2 ${octave}/2 ${root}/2 ${root}/2 ${octave}/2 ${root}/2 ${octave}/2`;
  }

  /** The bass of one bar of the breakdown: a long root, then short ones. */
  function pedal(root, octave) {
    return `${root}/6 ${root}/2 -/2 ${root}/2 ${octave}/2 ${root}/2`;
  }

  /** One bar of arpeggio: the chord `chord` (an instrument) on `root`, struck on each half bar. */
  function chord(root, kind) {
    return `${root}:${kind}/8 ${root}:${kind}/8`;
  }

  // Drum bars (16 rows each).
  const GROOVE = 'k/2 h/2 s/2 h/1 k/1 ./1 k/1 h/2 s/2 h/2';
  const FILL = 'k/2 h/2 s/2 h/1 k/1 ./1 k/1 s/2 s/1 s/1 s/1 s/1';
  const OPEN = 'k/2 o/2 s/2 o/1 k/1 ./1 k/1 o/2 s/2 o/2';
  const BREAK = 'k/4 h/4 k/2 h/2 s/4';
  const BREAK_FILL = 'k/4 h/4 s/2 s/2 s/1 s/1 s/1 s/1';
  const DRIVE = 'r/2 t/1 t/1 r/2 t/1 t/1 r/2 t/1 t/1 r/2 t/1 t/1';

  // The chords of each line, as arpeggio bars.
  const LINE_A = [chord('F#4', 'min'), chord('D4', 'maj'), chord('E4', 'maj'), chord('C#4', 'maj')].join(' | ');
  const LINE_B1 = [chord('B3', 'min'), chord('D4', 'maj'), chord('A3', 'maj'), chord('E4', 'maj')].join(' | ');
  const LINE_B2 = [chord('B3', 'min'), chord('D4', 'maj'), chord('C#4', 'sus'), chord('C#4', 'maj')].join(' | ');
  const LINE_C1 = [chord('F#4', 'min'), chord('F#4', 'min'), chord('D4', 'maj'), chord('D4', 'maj')].join(' | ');
  const LINE_C2 = [chord('B3', 'min'), chord('B3', 'min'), chord('C#4', 'maj'), chord('C#4', 'maj')].join(' | ');

  // The hook: F#-A-C# climbs, falls back, and the line answers one step lower over E.
  const HOOK_START = 'F#5/3 A5/3 C#6/2 B5/2 A5/2 F#5/4 | -/2 E5/2 F#5/4 D5/4 -/4 | E5/3 G#5/3 B5/2 A5/2 G#5/2 E5/4';

  /** The patterns of the main song: each one is four bars (the intro two), in the short form. */
  const MAIN_PATTERNS = {
    intro: {
      lead: '-/16 | -/8 C#5/4 F5/4',
      bass: 'F#3/4 F#3/4 F#3/4 F#3/2 F#4/2 | C#3/4 C#3/4 C#3/2 C#4/2 C#3/2 F3/2',
      drums: 'k/4 k/4 k/4 k/4 | k/4 k/4 s/2 s/2 s/1 s/1 s/1 s/1',
    },
    a1: {
      lead: `${HOOK_START} | G#5/3 F5/3 C#5/4 -/2 C#5/2 F5/2`,
      bass: [drive('F#3', 'F#4', 'C#3'), drive('D3', 'D4', 'A2'), drive('E3', 'E4', 'B2'), drive('C#3', 'C#4', 'F3')].join(' | '),
      drums: `${times(GROOVE, 3)} | ${FILL}`,
      arp: LINE_A,
      drive: times(DRIVE, 4),
    },
    a2: {
      lead: 'F#5/3 A5/3 C#6/2 B5/2 A5/2 C#6/4 | -/2 D6/2 C#6/2 A5/2 F#5/4 -/4 | B5/3 G#5/3 E5/2 F#5/2 G#5/2 B5/4 | C#6/6 B5/2 G#5/4 F5/4',
      bass: [drive('F#3', 'F#4', 'C#3'), drive('D3', 'D4', 'A2'), drive('E3', 'E4', 'B2'), drive('C#3', 'C#4', 'G#3')].join(' | '),
      drums: `${times(GROOVE, 3)} | ${FILL}`,
      arp: LINE_A,
      drive: times(DRIVE, 4),
    },
    b1: {
      lead: 'F#5/6 D5/2 F#5/4 B5/4 | A5/8 F#5/4 A5/4 | C#6/6 B5/2 A5/4 E5/4 | G#5/8 -/4 E5/2 G#5/2',
      bass: [pump('B2', 'B3'), pump('D3', 'D4'), pump('A2', 'A3'), pump('E3', 'E4')].join(' | '),
      drums: times(OPEN, 4),
      arp: LINE_B1,
      drive: times(DRIVE, 4),
    },
    b2: {
      lead: 'B5/6 A5/2 F#5/4 D5/4 | F#5/6 E5/2 D5/4 A5/4 | G#5/4 F#5/4 G#5/4 B5/4 | C#6/8 -/4 C#5/2 F5/2',
      bass: [pump('B2', 'B3'), pump('D3', 'D4'), pump('C#3', 'C#4'), drive('C#3', 'C#4', 'F3')].join(' | '),
      drums: `${times(OPEN, 3)} | ${FILL}`,
      arp: LINE_B2,
      drive: times(DRIVE, 4),
    },
    a3: {
      lead: `${HOOK_START} | G#5/3 F5/3 G#5/2 C#6/8`,
      bass: [drive('F#3', 'F#4', 'C#3'), drive('D3', 'D4', 'A2'), drive('E3', 'E4', 'B2'), drive('C#3', 'C#4', 'C#4')].join(' | '),
      drums: `${times(GROOVE, 3)} | ${FILL}`,
      arp: LINE_A,
      drive: times(DRIVE, 4),
    },
    // The breakdown: a short riff low in the lead, with space for the effects.
    c1: {
      lead: 'C#5/2 C#5/1 -/1 E5/2 C#5/2 F#5/3 E5/3 C#5/2 | B4/2 C#5/2 -/4 A4/2 B4/2 C#5/4 | D5/2 D5/1 -/1 F#5/2 D5/2 A5/3 F#5/3 D5/2 | C#5/2 D5/2 -/4 E5/2 F#5/2 A5/4',
      bass: [pedal('F#3', 'F#4'), pedal('F#3', 'F#4'), pedal('D3', 'D4'), pedal('D3', 'D4')].join(' | '),
      drums: times(BREAK, 4),
      arp: LINE_C1,
      drive: times(DRIVE, 4),
    },
    c2: {
      lead: 'D5/2 D5/1 -/1 F#5/2 D5/2 B5/3 A5/3 F#5/2 | E5/2 F#5/2 -/4 D5/2 E5/2 F#5/4 | F5/2 F5/1 -/1 G#5/2 F5/2 C#6/3 B5/3 G#5/2 | F5/4 G#5/4 C#6/4 F5/4',
      bass: [pedal('B2', 'B3'), pedal('B2', 'B3'), pedal('C#3', 'C#4'), drive('C#3', 'C#4', 'F3')].join(' | '),
      drums: `${times(BREAK, 3)} | ${BREAK_FILL}`,
      arp: LINE_C2,
      drive: times(DRIVE, 4),
    },
  };

  /** The lobby: the hook at half speed, over the same chords. */
  const LOBBY_PATTERNS = {
    l1: {
      lead: 'F#5/6 A5/6 C#6/4 | B5/4 A5/4 F#5/8 | E5/6 G#5/6 B5/4 | A5/4 G#5/4 F5/8',
      bass: 'F#3/8 F#3/4 C#3/4 | D3/8 D3/4 A2/4 | E3/8 E3/4 B2/4 | C#3/8 C#3/4 F3/4',
      drums: times('k/4 h/4 s/4 h/4', 4),
      arp: [chord('F#4', 'pad'), chord('D4', 'padmaj'), chord('E4', 'padmaj'), chord('C#4', 'padmaj')].join(' | '),
    },
    l2: {
      lead: 'F#5/6 A5/6 C#6/4 | D6/4 C#6/4 A5/8 | B5/6 G#5/6 E5/4 | F5/16',
      bass: 'F#3/8 F#3/4 C#3/4 | D3/8 D3/4 A2/4 | E3/8 E3/4 B2/4 | C#3/8 C#3/4 C#3/4',
      drums: `${times('k/4 h/4 s/4 h/4', 3)} | k/4 h/4 s/2 s/2 s/4`,
      arp: [chord('F#4', 'pad'), chord('D4', 'padmaj'), chord('E4', 'padmaj'), chord('C#4', 'padmaj')].join(' | '),
    },
    l3: {
      lead: '-/16 | D5/4 F#5/4 A5/8 | -/16 | E5/4 G#5/4 B5/8',
      bass: 'B2/8 B2/4 F#3/4 | D3/8 D3/4 A2/4 | A2/8 A2/4 E3/4 | E3/8 E3/4 B2/4',
      drums: times('k/4 h/4 s/4 h/4', 4),
      arp: [chord('B3', 'pad'), chord('D4', 'padmaj'), chord('A3', 'padmaj'), chord('E4', 'padmaj')].join(' | '),
    },
    l4: {
      lead: '-/16 | A5/4 F#5/4 D5/8 | G#5/8 F#5/8 | F5/8 -/8',
      bass: 'B2/8 B2/4 F#3/4 | D3/8 D3/4 A2/4 | C#3/8 C#3/4 F#3/4 | C#3/8 C#3/4 F3/4',
      drums: `${times('k/4 h/4 s/4 h/4', 3)} | k/4 h/4 s/2 s/2 s/1 s/1 s/1 s/1`,
      arp: [chord('B3', 'pad'), chord('D4', 'padmaj'), chord('C#4', 'padsus'), chord('C#4', 'padmaj')].join(' | '),
    },
  };

  /** Return `patterns` with each channel's short form turned into rows. */
  function expand(patterns) {
    return Object.fromEntries(Object.entries(patterns).map(([name, channels]) => [name,
      Object.fromEntries(Object.entries(channels).map(([channel, text]) => [channel, rows(text)]))]));
  }

  // The drum kit that all songs share.
  const DRUMS = {
    k: { wave: 'triangle', note: 'A4', slide: -24, slideTime: 0.06, decay: 0.08, sustain: 0 },
    s: { wave: 'noise', note: 'C7', volume: 0.7, decay: 0.1, sustain: 0 },
    h: { wave: 'noise', note: 'C8', volume: 0.3, decay: 0.025, sustain: 0 },
    o: { wave: 'noise', note: 'C8', volume: 0.25, decay: 0.09, sustain: 0 },
  };

  Kit.sound.define({
    effects: {
      // The round starts, on the beat after the count: F# minor climbs to a held C#.
      go: { level: 'reward', trim: -1, parts: [
        { wave: 'pulse25', note: 'C#5', length: 0.05 },
        { wave: 'pulse25', note: 'F#5', length: 0.05 },
        { wave: 'pulse25', note: 'A5', length: 0.05 },
        { wave: 'pulse25', note: 'C#6', length: 0.24, decay: 0.24, sustain: 0.2, vibrato: [0.2, 7] },
      ] },
      // A jump from a roof: a quick rise of a fourth, above the lead's range. Player 2 plays it a fourth higher.
      jump: { level: 'action', trim: 1.4, vary: 0.15, wave: 'pulse25', note: 'C#6', slide: 5, slideTime: 0.08, length: 0.11, decay: 0.11, sustain: 0.35 },
      // The jump in the air: a thin, fast arpeggio up an octave and a puff of air.
      airjump: { level: 'action', vary: 0.1, parts: [
        { wave: 'pulse12', note: 'C#6', arp: [0, 5, 12], arpRate: 40, length: 0.13, decay: 0.13, sustain: 0.3 },
        { wave: 'noise', note: 'C7', at: 0, volume: 0.3, length: 0.06, decay: 0.06, sustain: 0 },
      ] },
      // Feet on a roof after a jump: a soft, low thump.
      land: { level: 'ui', trim: 5.2, vary: 0.2, parts: [
        { wave: 'triangle', note: 'C#4', slide: -12, length: 0.08, decay: 0.08, sustain: 0 },
        { wave: 'noise', note: 'E6', at: 0, volume: 0.5, length: 0.05, decay: 0.05, sustain: 0 },
      ] },
      // One footstep: a short, quiet tick in time with the run (texture: it repeats up to 10 times a second).
      step: { level: 'texture', trim: 8.4, vary: 0.3, gap: 0.05, wave: 'noise', note: 'F6', length: 0.03, decay: 0.03, sustain: 0 },
      // A jump that only just clears a vent: a bright ping up a fifth.
      near: { level: 'action', trim: -1.5, parts: [
        { wave: 'pulse12', note: 'C#6', length: 0.05 },
        { wave: 'pulse12', note: 'G#6', length: 0.14, decay: 0.14, sustain: 0, vibrato: [0.3, 10] },
      ] },
      // Each 100 m: a note and its octave. The game moves it one note up F# minor for each milestone.
      milestone: { level: 'reward', trim: -1.1, parts: [
        { wave: 'pulse25', note: 'F#5', length: 0.07 },
        { wave: 'pulse25', note: 'F#6', length: 0.2, decay: 0.2, sustain: 0.1 },
      ] },
      // The run is longer than the best: A major climbs, the relative major of F# minor.
      best: { level: 'reward', trim: -1.9, parts: [
        { wave: 'pulse25', note: 'A5', length: 0.06 },
        { wave: 'pulse25', note: 'C#6', length: 0.06 },
        { wave: 'pulse25', note: 'E6', length: 0.06 },
        { wave: 'pulse25', note: 'A6', length: 0.22, decay: 0.22, sustain: 0.2, vibrato: [0.25, 8] },
      ] },
      // A runner falls or hits a wall: a thud and a falling whistle.
      fall: { level: 'impact', trim: -2.4, parts: [
        { wave: 'noise', note: 'D6', length: 0.16, decay: 0.16, sustain: 0 },
        { wave: 'triangle', note: 'A4', at: 0, slide: -24, length: 0.2, decay: 0.2, sustain: 0 },
        { wave: 'pulse25', note: 'B5', at: 0.03, slide: -14, length: 0.36, decay: 0.36, sustain: 0 },
      ] },
      // A runner hits a red vent: a buzz of hot metal, a hiss, and a falling tone.
      vent: { level: 'impact', trim: 0.7, parts: [
        { wave: 'metal', note: 'A5', length: 0.26, decay: 0.26, sustain: 0 },
        { wave: 'noise', note: 'C7', at: 0, length: 0.12, decay: 0.12, sustain: 0, volume: 0.8 },
        { wave: 'pulse50', note: 'F5', at: 0, slide: -12, length: 0.22, decay: 0.22, sustain: 0, volume: 0.6 },
      ] },
      // The end screen goes back to the lobby (the kit's 'select', in F# minor).
      select: { level: 'ui', parts: [
        { wave: 'pulse25', note: 'C#6', length: 0.05 },
        { wave: 'pulse25', note: 'F#6', length: 0.08, decay: 0.08, sustain: 0 },
      ] },
    },
    songs: {
      // The run: 2 bars of intro, then a loop of 32 bars (49 s): A A' B B' A A'' C C'.
      main: {
        tempo: 156,
        trim: 0,
        instruments: {
          lead: { wave: 'pulse25', decay: 0.25, sustain: 0.7, release: 0.04, vibrato: [0.12, 6], vibratoDelay: 0.18 },
          bass: { wave: 'pulse50', volume: 0.6, decay: 0.12, sustain: 0.55, release: 0.02 },
          min: { wave: 'pulse12', volume: 0.5, arp: [0, 3, 7], decay: 0.3, sustain: 0.35 },
          maj: { wave: 'pulse12', volume: 0.5, arp: [0, 4, 7], decay: 0.3, sustain: 0.35 },
          sus: { wave: 'pulse12', volume: 0.5, arp: [0, 5, 7], decay: 0.3, sustain: 0.35 },
          r: { wave: 'metal', note: 'C7', volume: 0.35, decay: 0.06, sustain: 0 },
          t: { wave: 'noise', note: 'C8', volume: 0.45, decay: 0.03, sustain: 0 },
          ...DRUMS,
        },
        channels: {
          lead: { instrument: 'lead', role: 'lead' },
          bass: { instrument: 'bass', role: 'bass' },
          drums: { role: 'drums' },
          arp: { role: 'harmony', layer: 1 },
          drive: { role: 'drums', layer: 2 },
        },
        patterns: expand(MAIN_PATTERNS),
        order: ['intro', 'a1', 'a2', 'b1', 'b2', 'a1', 'a3', 'c1', 'c2'],
        loop: 1,
      },
      // The lobby: the hook at half speed with a soft lead, 16 bars (25 s).
      lobby: {
        tempo: 156,
        trim: 2.8,
        instruments: {
          lead: { wave: 'pulse50', volume: 0.9, attack: 0.01, decay: 0.4, sustain: 0.5, release: 0.08, vibrato: [0.15, 5], vibratoDelay: 0.25 },
          bass: { wave: 'triangle', volume: 0.45, decay: 0.3, sustain: 0.6, release: 0.05 },
          pad: { wave: 'pulse12', volume: 0.3, arp: [0, 3, 7], arpRate: 20, decay: 0.5, sustain: 0.3 },
          padmaj: { wave: 'pulse12', volume: 0.3, arp: [0, 4, 7], arpRate: 20, decay: 0.5, sustain: 0.3 },
          padsus: { wave: 'pulse12', volume: 0.3, arp: [0, 5, 7], arpRate: 20, decay: 0.5, sustain: 0.3 },
          ...DRUMS,
        },
        channels: {
          lead: { instrument: 'lead', role: 'lead' },
          bass: { instrument: 'bass', role: 'bass' },
          drums: { role: 'drums' },
          arp: { role: 'harmony' },
        },
        patterns: expand(LOBBY_PATTERNS),
        order: ['l1', 'l2', 'l3', 'l4'],
        loop: 0,
      },
      // The count before the run: one blip on each of three beats, the bass climbing to the start.
      countin: {
        tempo: 156,
        trim: 3.4,
        instruments: {
          lead: { wave: 'pulse25', decay: 0.1, sustain: 0.3, release: 0.03 },
          bass: { wave: 'pulse50', volume: 0.45, decay: 0.12, sustain: 0.55, release: 0.02 },
          ...DRUMS,
        },
        channels: {
          lead: { instrument: 'lead', role: 'lead' },
          bass: { instrument: 'bass', role: 'bass' },
          drums: { role: 'drums' },
        },
        patterns: expand({ count: {
          lead: 'C#5/2 -/2 C#5/2 -/2 C#6/2 -/2',
          bass: 'F#3/4 A3/4 C#4/2 F3/2',
          drums: 'k/4 k/4 s/1 s/1 s/1 s/1',
        } }),
        order: ['count'],
        loop: null,
      },
      // A win or a new best: the hook's climb in F# major, to a held high F#.
      win: {
        tempo: 156,
        trim: -1,
        instruments: {
          lead: { wave: 'pulse25', decay: 0.3, sustain: 0.6, release: 0.1, vibrato: [0.2, 6], vibratoDelay: 0.15 },
          bass: { wave: 'pulse50', volume: 0.45, decay: 0.12, sustain: 0.55, release: 0.1 },
          maj: { wave: 'pulse12', volume: 0.4, arp: [0, 4, 7], decay: 0.4, sustain: 0.4, release: 0.1 },
          ...DRUMS,
        },
        channels: {
          lead: { instrument: 'lead', role: 'lead' },
          bass: { instrument: 'bass', role: 'bass' },
          drums: { role: 'drums' },
          arp: { role: 'harmony' },
        },
        patterns: expand({ fanfare: {
          lead: 'C#5/2 F#5/2 A#5/2 C#6/6 B5/2 A#5/2 | C#6/4 F#6/8 -/4',
          bass: 'F#3/4 C#4/4 F#3/4 B3/4 | C#4/4 F#3/8 -/4',
          drums: 'k/2 h/2 s/2 h/2 k/2 h/2 s/2 s/2 | k/4 s/4 k/1 s/1 s/1 s/1 -/4',
          arp: 'F#4:maj/8 B3:maj/8 | C#4:maj/4 F#4:maj/8 -/4',
        } }),
        order: ['fanfare'],
        loop: null,
      },
      // The end of a run with no win: the line falls in F# minor, soft.
      over: {
        tempo: 156,
        trim: 0,
        instruments: {
          lead: { wave: 'pulse50', attack: 0.01, decay: 0.4, sustain: 0.5, release: 0.15, vibrato: [0.15, 5], vibratoDelay: 0.2 },
          bass: { wave: 'triangle', volume: 0.6, decay: 0.3, sustain: 0.6, release: 0.15 },
          ...DRUMS,
        },
        channels: {
          lead: { instrument: 'lead', role: 'lead' },
          bass: { instrument: 'bass', role: 'bass' },
          drums: { role: 'drums' },
        },
        patterns: expand({ fall: {
          lead: 'A5/4 G#5/2 F#5/2 E5/4 C#5/4 | D5/6 C#5/2 F#4/8',
          bass: 'F#3/8 E3/8 | D3/8 C#3/4 F#3/4',
          drums: 'k/8 s/8 | k/8 -/8',
        } }),
        order: ['fall'],
        loop: null,
      },
    },
  });
})();
