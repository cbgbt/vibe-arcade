// sound.js: the songs and effects of Rooftop Dash, as data for Kit.sound.define().
// docs/sound-and-feel.md tells the format, the level classes and the targets;
// scripts/measure-audio.mjs measures each of them.
Kit.sound.define({
  effects: {
    // A jump from the roof.
    jump: { level: 'action', trim: 3.5, wave: 'pulse25', note: 'E4', slide: 12, length: 0.1, decay: 0.1, sustain: 0.3 },
    // The jump in the air.
    jump2: { level: 'action', trim: 3, wave: 'pulse25', note: 'B4', slide: 12, length: 0.1, decay: 0.1, sustain: 0.3 },
    // A runner is out: a crash and a falling tone.
    fall: { level: 'impact', trim: -2, parts: [
      { wave: 'noise', note: 'C7', length: 0.25, decay: 0.25, sustain: 0 },
      { wave: 'pulse25', note: 'E4', at: 0, length: 0.4, slide: -19, decay: 0.4, sustain: 0 },
    ] },
  },
});
