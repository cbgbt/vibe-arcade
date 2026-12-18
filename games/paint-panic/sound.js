// sound.js: the songs and effects of Paint Panic, as data for Kit.sound.define().
// docs/sound-and-feel.md tells the format, the level classes and the targets;
// scripts/measure-audio.mjs measures each of them.
Kit.sound.define({
  effects: {
    // A painter got a star: a splat and a rising tone.
    splat: { level: 'impact', trim: -2, parts: [
      { wave: 'noise', note: 'C7', length: 0.3, decay: 0.3, sustain: 0 },
      { wave: 'triangle', note: 'G3', at: 0, length: 0.3, slide: 24, decay: 0.3, sustain: 0.2 },
    ] },
    // A new star is on the floor.
    star: { level: 'ui', trim: 2.5, wave: 'pulse25', note: 'D6', slide: 5, length: 0.08, decay: 0.08, sustain: 0.3 },
  },
});
