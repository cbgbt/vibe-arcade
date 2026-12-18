// sound.js: the songs and effects of Star Catcher, as data for Kit.sound.define().
// docs/sound-and-feel.md tells the format, the level classes and the targets;
// scripts/measure-audio.mjs measures each of them.
Kit.sound.define({
  effects: {
    // A bot caught a rock: a crash and a falling tone.
    crash: { level: 'impact', trim: -1.5, parts: [
      { wave: 'noise', note: 'C7', length: 0.25, decay: 0.25, sustain: 0 },
      { wave: 'pulse25', note: 'E4', at: 0, length: 0.25, slide: -19, decay: 0.25, sustain: 0 },
    ] },
    // A bot caught a star. Play with { pitch: 3 * player index }.
    catch: { level: 'reward', trim: 3.5, vary: 0.1, wave: 'pulse25', note: 'E5', slide: 7, length: 0.08, decay: 0.08, sustain: 0.3 },
    // A bot caught a comet.
    comet: { level: 'reward', trim: -1, parts: [
      { wave: 'pulse25', note: 'G5', length: 0.05 },
      { wave: 'pulse25', note: 'B5', length: 0.05 },
      { wave: 'pulse25', note: 'E6', length: 0.08, decay: 0.08, sustain: 0.3 },
    ] },
  },
});
