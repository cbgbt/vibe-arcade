// sound.js: the sound check of Gamepad Test, as data for Kit.sound.define().
//
// One effect for each level class, a tone for the left and the right
// speaker, and a short reference song at the music level. They are the
// reference of docs/sound-and-feel.md: each one is at the target of its
// class, and scripts/measure-audio.mjs measures them.
Kit.sound.define({
  effects: {
    // ui: a short blip, as a menu move or a countdown.
    ui: { level: 'ui', trim: 4, wave: 'pulse50', note: 'A5', length: 0.08, decay: 0.08, sustain: 0.3 },
    // action: a jump.
    action: { level: 'action', trim: 2, vary: 0.15, wave: 'pulse25', note: 'C5', slide: 12, length: 0.12, decay: 0.12, sustain: 0.4 },
    // reward: a coin.
    reward: { level: 'reward', trim: -1, parts: [
      { wave: 'pulse25', note: 'B5', length: 0.06 },
      { wave: 'pulse25', note: 'E6', length: 0.3, decay: 0.3, sustain: 0 },
    ] },
    // impact: a hit.
    impact: { level: 'impact', trim: -1, parts: [
      { wave: 'noise', note: 'C7', length: 0.2, decay: 0.2, sustain: 0 },
      { wave: 'pulse50', note: 'E4', at: 0, length: 0.15, slide: -19, decay: 0.15, sustain: 0 },
    ] },
    // big: an explosion with a falling tone.
    big: { level: 'big', trim: -2, parts: [
      { wave: 'noise', note: 'G6', length: 0.8, decay: 0.8, sustain: 0 },
      { wave: 'triangle', note: 'A4', at: 0, length: 0.6, slide: -24, decay: 0.6, sustain: 0 },
    ] },
    // A steady tone for one speaker. Play with { pan: -1 } or { pan: 1 }.
    speaker: { level: 'ui', wave: 'pulse50', note: 'A4', length: 0.6, release: 0.05 },
  },
  songs: {
    // A 16-bar loop in D minor at the standard music level: lead, bass,
    // drums, and an arpeggio on layer 1 (Kit.music.intensity(1)).
    check: {
      tempo: 150,
      trim: -0.5,
      instruments: {
        lead: { wave: 'pulse25', volume: 1, decay: 0.3, sustain: 0.75, release: 0.05, vibrato: [0.15, 6], vibratoDelay: 0.2 },
        bass: { wave: 'triangle', volume: 0.5, release: 0.03 },
        min: { wave: 'pulse12', volume: 0.5, arp: [0, 3, 7], decay: 0.4, sustain: 0.5 },
        maj: { wave: 'pulse12', volume: 0.5, arp: [0, 4, 7], decay: 0.4, sustain: 0.5 },
        k: { wave: 'triangle', note: 'A4', slide: -24, slideTime: 0.08, decay: 0.09, sustain: 0 },
        s: { wave: 'noise', note: 'C7', volume: 0.8, decay: 0.12, sustain: 0 },
        h: { wave: 'noise', note: 'C8', volume: 0.35, decay: 0.03, sustain: 0 },
      },
      channels: {
        lead: { instrument: 'lead', role: 'lead' },
        bass: { instrument: 'bass', role: 'bass' },
        drums: { role: 'drums' },
        arp: { role: 'harmony', layer: 1 },
      },
      patterns: {
        a: {
          lead: 'A4 . . . D5 . . . F5 . E5 . D5 . . . | D5 . . . F5 . . . Bb5 . A5 . F5 . . . | A5 . . . G5 . F5 . C5 . . . F5 . . . | E5 . . . G5 . . . E5 . D5 . C5 . . -',
          bass: 'D3 . D4 . D3 . D4 . D3 . D4 . D3 . D4 . | Bb2 . Bb3 . Bb2 . Bb3 . Bb2 . Bb3 . Bb2 . Bb3 . | F3 . F4 . F3 . F4 . F3 . F4 . F3 . F4 . | C3 . C4 . C3 . C4 . C3 . C4 . C3 . C4 .',
          drums: 'k . h . s . h . k . k . s . h . | k . h . s . h . k . k . s . h . | k . h . s . h . k . k . s . h . | k . h . s . h . k . k . s . h h',
          arp: 'D4:min . . . . . . . . . . . . . . . | Bb3:maj . . . . . . . . . . . . . . . | F4:maj . . . . . . . . . . . . . . . | C4:maj . . . . . . . . . . . . . . .',
        },
        b: {
          lead: 'F5 . . . A5 . . . D6 . C6 . A5 . . . | Bb5 . . . A5 . F5 . D5 . . . F5 . . . | C6 . . . A5 . . . F5 . G5 . A5 . . . | G5 . . . E5 . . . C5 . . . - . . .',
          bass: 'D3 . D4 . D3 . D4 . D3 . D4 . D3 . D4 . | Bb2 . Bb3 . Bb2 . Bb3 . Bb2 . Bb3 . Bb2 . Bb3 . | F3 . F4 . F3 . F4 . F3 . F4 . F3 . F4 . | C3 . C4 . C3 . C4 . C3 . C4 . C3 . C4 .',
          drums: 'k . h . s . h . k . k . s . h . | k . h . s . h . k . k . s . h . | k . h . s . h . k . k . s . h . | k . h . s . h . k . k . s . h h',
          arp: 'D4:min . . . . . . . . . . . . . . . | Bb3:maj . . . . . . . . . . . . . . . | F4:maj . . . . . . . . . . . . . . . | C4:maj . . . . . . . . . . . . . . .',
        },
        c: {
          lead: 'A4 . . . D5 . . . F5 . E5 . D5 . . . | D5 . . . F5 . . . Bb5 . A5 . F5 . . . | A5 . . . G5 . F5 . C5 . . . F5 . . . | E5 . . . F5 . . . G5 . . . A5 . . .',
          bass: 'D3 . D4 . D3 . D4 . D3 . D4 . D3 . D4 . | Bb2 . Bb3 . Bb2 . Bb3 . Bb2 . Bb3 . Bb2 . Bb3 . | F3 . F4 . F3 . F4 . F3 . F4 . F3 . F4 . | C3 . C4 . C3 . C4 . A2 . A3 . A2 . A3 .',
          drums: 'k . h . s . h . k . k . s . h . | k . h . s . h . k . k . s . h . | k . h . s . h . k . k . s . h . | s . s . s . s . k . s . s s s s',
          arp: 'D4:min . . . . . . . . . . . . . . . | Bb3:maj . . . . . . . . . . . . . . . | F4:maj . . . . . . . . . . . . . . . | C4:maj . . . . . . . . . . . . . . .',
        },
      },
      order: ['a', 'b', 'a', 'c'],
      loop: 0,
    },
  },
});
