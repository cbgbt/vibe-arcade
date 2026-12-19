// sound.js: the songs and effects of Kiro Bros, as data for Kit.sound.define().
// docs/sound-and-feel.md tells the format, the level classes and the targets;
// scripts/measure-audio.mjs measures each of them.
//
// Three songs: 'menu' (title and character select, a slow A minor), 'fight' (the
// fight, faster, with a second layer that comes in when a fighter is on the
// last stock) and 'win' (a short jingle that plays once). All of it is in a
// function so that its names do not meet the names of game.js.
(() => {
  /** Return one bar of `rows` rows from the strings of its beats. */
  const bar = (...beats) => beats.join(' ');

  const CHIP = {
    lead: { wave: 'pulse25', volume: 1, decay: 0.3, sustain: 0.75, release: 0.05, vibrato: [0.15, 6], vibratoDelay: 0.2 },
    bass: { wave: 'triangle', volume: 0.5, release: 0.03 },
    min: { wave: 'pulse12', volume: 0.5, arp: [0, 3, 7], decay: 0.4, sustain: 0.5 },
    maj: { wave: 'pulse12', volume: 0.5, arp: [0, 4, 7], decay: 0.4, sustain: 0.5 },
    k: { wave: 'triangle', note: 'A4', slide: -24, slideTime: 0.08, decay: 0.09, sustain: 0 },
    s: { wave: 'noise', note: 'C7', volume: 0.8, decay: 0.12, sustain: 0 },
    h: { wave: 'noise', note: 'C8', volume: 0.35, decay: 0.03, sustain: 0 },
  };
  const CHANNELS = {
    lead: { instrument: 'lead', role: 'lead' },
    bass: { instrument: 'bass', role: 'bass' },
    drums: { role: 'drums' },
    arp: { role: 'harmony', layer: 1 },
  };
  const DRUMS = 'k . h . s . h . k . k . s . h .';
  const FILL = 'k . h . s . s . k . s . s s s s';
  const rep4 = (one) => [one, one, one, one].join(' | ');

  // The chords of the fight: Am, F, C, G; then Am, F, Dm, E.
  const FIGHT = {
    tempo: 156,
    trim: -0.6,
    instruments: CHIP,
    channels: CHANNELS,
    patterns: {
      a: {
        lead: bar('A4 . . . C5 . . . E5 . D5 . C5 . . .') + ' | ' + bar('F4 . . . A4 . . . C5 . A4 . F4 . . .') + ' | '
          + bar('E4 . . . G4 . . . C5 . D5 . E5 . . .') + ' | ' + bar('D5 . . . B4 . . . G4 . A4 . B4 . . -'),
        bass: ['A2 . A3 . A2 . A3 . A2 . A3 . A2 . A3 .', 'F3 . F4 . F3 . F4 . F3 . F4 . F3 . F4 .', 'C3 . C4 . C3 . C4 . C3 . C4 . C3 . C4 .', 'G3 . G4 . G3 . G4 . G3 . G4 . G3 . G4 .'].join(' | '),
        drums: rep4(DRUMS),
        arp: ['A3:min', 'F3:maj', 'C4:maj', 'G3:maj'].map((c) => `${c} . . . . . . . . . . . . . . .`).join(' | '),
      },
      b: {
        lead: bar('C5 . . . E5 . . . A5 . G5 . E5 . . .') + ' | ' + bar('A5 . . . F5 . . . C5 . F5 . A5 . . .') + ' | '
          + bar('D5 . . . F5 . . . A5 . F5 . D5 . . .') + ' | ' + bar('E5 . G#5 . B5 . . . G#5 . E5 . B4 . . -'),
        bass: ['A2 . A3 . A2 . A3 . A2 . A3 . A2 . A3 .', 'F3 . F4 . F3 . F4 . F3 . F4 . F3 . F4 .', 'D3 . D4 . D3 . D4 . D3 . D4 . D3 . D4 .', 'E3 . E4 . E3 . E4 . E3 . E4 . E3 . E4 .'].join(' | '),
        drums: rep4(DRUMS),
        arp: ['A3:min', 'F3:maj', 'D4:min', 'E4:maj'].map((c) => `${c} . . . . . . . . . . . . . . .`).join(' | '),
      },
      c: {
        lead: bar('A4 . . . C5 . . . E5 . D5 . C5 . . .') + ' | ' + bar('F4 . . . A4 . . . C5 . A4 . F4 . . .') + ' | '
          + bar('D4 . . . F4 . . . A4 . G4 . F4 . . .') + ' | ' + bar('E4 . . . G#4 . . . B4 . . . E5 . . .'),
        bass: ['A2 . A3 . A2 . A3 . A2 . A3 . A2 . A3 .', 'F3 . F4 . F3 . F4 . F3 . F4 . F3 . F4 .', 'D3 . D4 . D3 . D4 . D3 . D4 . D3 . D4 .', 'E3 . E4 . E3 . E4 . E3 . E4 . E3 . E4 .'].join(' | '),
        drums: [DRUMS, DRUMS, DRUMS, FILL].join(' | '),
        arp: ['A3:min', 'F3:maj', 'D4:min', 'E4:maj'].map((c) => `${c} . . . . . . . . . . . . . . .`).join(' | '),
      },
    },
    order: ['a', 'b', 'a', 'c'],
    loop: 0,
  };

  // The menu: A minor, 100 beats a minute, without drums; 12 bars (28.8 s).
  const MENU = {
    tempo: 100,
    trim: 0,
    instruments: {
      lead: { wave: 'pulse25', volume: 0.9, decay: 0.4, sustain: 0.6, release: 0.08, vibrato: [0.2, 5], vibratoDelay: 0.15 },
      bass: { wave: 'triangle', volume: 0.55, release: 0.05 },
      min: CHIP.min,
      maj: CHIP.maj,
      h: { wave: 'noise', note: 'C8', volume: 0.2, decay: 0.03, sustain: 0 },
    },
    channels: { lead: { instrument: 'lead', role: 'lead' }, bass: { instrument: 'bass', role: 'bass' }, arp: { role: 'harmony' }, drums: { role: 'drums' } },
    patterns: {
      a: {
        lead: 'E5 . . . . . D5 . C5 . . . . . . . | C5 . . . . . A4 . C5 . . . D5 . . . | E5 . . . . . G5 . E5 . . . D5 . . . | C5 . . . . . D5 . E5 . . . . . . .',
        bass: 'A2 . . . A2 . . . A2 . . . A2 . . . | F3 . . . F3 . . . F3 . . . F3 . . . | C3 . . . C3 . . . C3 . . . C3 . . . | G3 . . . G3 . . . G3 . . . G3 . . .',
        arp: 'A3:min . . . . . . . . . . . . . . . | F3:maj . . . . . . . . . . . . . . . | C4:maj . . . . . . . . . . . . . . . | G3:maj . . . . . . . . . . . . . . .',
        drums: 'h . . . h . . . h . . . h . . . | h . . . h . . . h . . . h . . . | h . . . h . . . h . . . h . . . | h . . . h . . . h . . . h . . .',
      },
      b: {
        lead: 'A5 . . . . . G5 . E5 . . . . . . . | A5 . . . . . F5 . C5 . . . . . . . | D5 . . . . . F5 . A5 . . . G5 . . . | E5 . . . . . G#5 . B5 . . . . . . .',
        bass: 'A2 . . . A2 . . . A2 . . . A2 . . . | F3 . . . F3 . . . F3 . . . F3 . . . | D3 . . . D3 . . . D3 . . . D3 . . . | E3 . . . E3 . . . E3 . . . E3 . . .',
        arp: 'A3:min . . . . . . . . . . . . . . . | F3:maj . . . . . . . . . . . . . . . | D4:min . . . . . . . . . . . . . . . | E4:maj . . . . . . . . . . . . . . .',
        drums: 'h . . . h . . . h . . . h . . . | h . . . h . . . h . . . h . . . | h . . . h . . . h . . . h . . . | h . . . h . . . h . . . h . . .',
      },
    },
    order: ['a', 'b', 'a'],
    loop: 0,
  };

  // A win jingle: an A minor rise to a held C major chord's top note, about 3 s.
  const WIN = {
    tempo: 130,
    trim: 0,
    instruments: { lead: CHIP.lead, bass: CHIP.bass, maj: CHIP.maj },
    channels: { lead: { instrument: 'lead', role: 'lead' }, bass: { instrument: 'bass', role: 'bass' }, arp: { role: 'harmony' } },
    patterns: {
      a: {
        lead: 'A4 . C5 . E5 . A5 . G5 . E5 . C5 . E5 . | G5 . . . C6 . . . . . . . . . . -',
        bass: 'A2 . . . A2 . . . C3 . . . C3 . . . | C3 . . . C3 . . . . . . . . . . -',
        arp: 'A3:maj . . . . . . . . . . . . . . . | C4:maj . . . . . . . . . . . . . . -',
      },
    },
    order: ['a'],
    loop: null,
  };

  const hit = (note, slide) => ({ level: 'action', trim: 4.5, vary: 0.15, parts: [
    { wave: 'noise', note: 'C7', volume: 0.35, length: 0.03, decay: 0.03, sustain: 0 },
    { wave: 'pulse50', note, slide, at: 0, length: 0.1, decay: 0.1, sustain: 0 },
  ] });

  Kit.sound.define({
    effects: {
      move: { level: 'ui', trim: 6.1, wave: 'pulse50', note: 'E5', length: 0.05, decay: 0.05, sustain: 0.3 },
      confirm: { level: 'ui', parts: [{ wave: 'pulse25', note: 'A5', length: 0.05 }, { wave: 'pulse25', note: 'E6', length: 0.1, decay: 0.1, sustain: 0 }] },
      cancel: { level: 'ui', trim: 2, parts: [{ wave: 'pulse25', note: 'E5', length: 0.05 }, { wave: 'pulse25', note: 'A4', length: 0.1, decay: 0.1, sustain: 0 }] },
      count: { level: 'ui', trim: 4, wave: 'pulse50', note: 'C6', length: 0.08, decay: 0.08, sustain: 0.3 },
      go: { level: 'reward', parts: [{ wave: 'pulse25', note: 'A5', length: 0.06 }, { wave: 'pulse25', note: 'E6', length: 0.3, decay: 0.3, sustain: 0 }] },
      land: { level: 'ui', trim: 5, vary: 0.3, parts: [{ wave: 'triangle', note: 'C4', slide: -12, length: 0.07, decay: 0.07, sustain: 0 }, { wave: 'noise', note: 'G5', at: 0, volume: 0.5, length: 0.05, decay: 0.05, sustain: 0 }] },
      jump: { level: 'action', trim: 1.8, vary: 0.15, wave: 'pulse25', note: 'A5', slide: 12, length: 0.12, decay: 0.12, sustain: 0.35 },
      swing: { level: 'texture', trim: 8, vary: 0.2, wave: 'noise', note: 'E6', slide: -8, length: 0.07, decay: 0.07, sustain: 0 },
      roll: { level: 'texture', trim: 5.7, vary: 0.2, wave: 'noise', note: 'A5', slide: 6, length: 0.09, decay: 0.09, sustain: 0 },
      shield: { level: 'ui', trim: 5.3, wave: 'triangle', note: 'E5', slide: 7, length: 0.08, decay: 0.08, sustain: 0.2 },
      block: { level: 'action', trim: 8.5, vary: 0.15, parts: [{ wave: 'metal', note: 'A5', length: 0.08, decay: 0.08, sustain: 0 }, { wave: 'noise', note: 'C7', at: 0, volume: 0.3, length: 0.02, decay: 0.02, sustain: 0 }] },
      hit: hit('E4', -12),
      smash: { level: 'impact', trim: 0.5, vary: 0.2, parts: [
        { wave: 'noise', note: 'C7', volume: 0.3, length: 0.09, decay: 0.09, sustain: 0 },
        { wave: 'pulse25', note: 'G5', at: 0.015, slide: 12, slideTime: 0.08, length: 0.16, decay: 0.16, sustain: 0 },
        { wave: 'triangle', note: 'C5', at: 0.035, volume: 0.7, slide: -15, length: 0.12, decay: 0.12, sustain: 0 },
      ] },
      ledge: { level: 'ui', trim: 3, parts: [{ wave: 'pulse50', note: 'C6', length: 0.04 }, { wave: 'pulse50', note: 'G6', length: 0.06, decay: 0.06, sustain: 0 }] },
      shieldbreak: { level: 'impact', trim: -1.1, parts: [
        { wave: 'noise', note: 'G6', length: 0.35, decay: 0.35, sustain: 0 },
        { wave: 'metal', note: 'A5', at: 0, slide: -24, length: 0.3, decay: 0.3, sustain: 0 },
      ] },
      ko: { level: 'impact', trim: -0.5, parts: [
        { wave: 'noise', note: 'G6', length: 0.5, decay: 0.5, sustain: 0 },
        { wave: 'triangle', note: 'A4', at: 0, length: 0.45, slide: -24, decay: 0.45, sustain: 0 },
      ] },
      respawn: { level: 'reward', trim: 1, parts: [{ wave: 'pulse25', note: 'C5', length: 0.05 }, { wave: 'pulse25', note: 'G5', length: 0.05 }, { wave: 'pulse25', note: 'C6', length: 0.12, decay: 0.12, sustain: 0 }] },
      dash: { level: 'action', trim: 1, wave: 'pulse25', note: 'C5', slide: -12, length: 0.18, decay: 0.18, sustain: 0.2 },
      lift: { level: 'action', trim: 1, wave: 'pulse25', note: 'E5', slide: 19, length: 0.3, decay: 0.3, sustain: 0.2 },
      bolt: { level: 'action', trim: 1, parts: [{ wave: 'pulse12', note: 'A5', length: 0.05 }, { wave: 'pulse12', note: 'E6', length: 0.1, decay: 0.1, sustain: 0 }] },
      pages: { level: 'action', trim: 1.5, wave: 'noise', note: 'A6', slide: 5, length: 0.25, decay: 0.25, sustain: 0.1 },
      mine: { level: 'ui', trim: 2, parts: [{ wave: 'triangle', note: 'E4', length: 0.05 }, { wave: 'pulse50', note: 'E5', length: 0.05, decay: 0.05, sustain: 0 }] },
      click: { level: 'ui', trim: 6.4, wave: 'pulse12', note: 'A6', length: 0.04, decay: 0.04, sustain: 0 },
      rope: { level: 'action', trim: 1, wave: 'pulse12', note: 'C5', slide: 17, length: 0.2, decay: 0.2, sustain: 0.2 },
      pulse: { level: 'action', trim: 1, parts: [{ wave: 'triangle', note: 'A3', slide: -5, length: 0.2, decay: 0.2, sustain: 0 }, { wave: 'pulse50', note: 'A4', at: 0, length: 0.1, decay: 0.1, sustain: 0 }] },
      swell: { level: 'action', trim: 1, wave: 'pulse25', note: 'A4', slide: 12, length: 0.3, decay: 0.3, sustain: 0.3 },
      boom: { level: 'impact', trim: 0, parts: [
        { wave: 'noise', note: 'D6', length: 0.3, decay: 0.3, sustain: 0 },
        { wave: 'triangle', note: 'A4', at: 0, length: 0.3, slide: -24, decay: 0.3, sustain: 0 },
      ] },
    },
    songs: { menu: MENU, fight: FIGHT, win: WIN },
  });
})();
