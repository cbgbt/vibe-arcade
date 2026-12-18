// sound.js: the songs and effects of Moon Volley, as data for Kit.sound.define().
// docs/sound-and-feel.md tells the format, the level classes and the targets;
// scripts/measure-audio.mjs measures each of them.
Kit.sound.define({
  effects: {
    // A player jumps.
    jump: { level: 'action', trim: 3.5, wave: 'pulse25', note: 'A3', slide: 12, length: 0.1, decay: 0.1, sustain: 0.3 },
    // A player hits the ball. Play with { pitch: 4 } for the right side.
    bump: { level: 'action', trim: 4, vary: 0.1, wave: 'pulse50', note: 'G4', slide: 7, length: 0.09, decay: 0.09, sustain: 0.3 },
    // The ball touches the top of the net.
    net: { level: 'action', trim: 4, wave: 'pulse50', note: 'F#3', length: 0.08, decay: 0.08, sustain: 0.3 },
    // The ball lands.
    land: { level: 'impact', trim: 2, wave: 'noise', note: 'A6', length: 0.2, decay: 0.2, sustain: 0 },
    // A side gets a point.
    point: { level: 'reward', trim: -0.5, parts: [
      { wave: 'pulse25', note: 'E5', length: 0.08 },
      { wave: 'pulse25', note: 'A5', length: 0.12, decay: 0.12, sustain: 0.3 },
    ] },
  },
});
