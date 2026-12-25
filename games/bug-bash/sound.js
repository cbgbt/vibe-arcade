// sound.js: the songs and effects of Bug Bash, as data for Kit.sound.define().
// docs/sound.md tells the format, the level classes and the targets;
// scripts/measure-audio.mjs measures each of them.
//
// As in the arcade shooters that the game follows, play has no song: the
// effects are the music of a stage. Songs: 'lobby' (the ready screen, E
// minor, 132 beats a minute), 'sprint' (the start of a stage), 'hackathon'
// (the start of a bonus stage) and 'over' (the end of the game). All of it
// is original and is in a function so that its names do not meet the names
// of game.js.
(() => {
  const CHIP = {
    lead: { wave: 'pulse25', volume: 1, decay: 0.25, sustain: 0.7, release: 0.05, vibrato: [0.15, 6], vibratoDelay: 0.2 },
    bass: { wave: 'triangle', volume: 0.55, release: 0.03 },
    min: { wave: 'pulse12', volume: 0.45, arp: [0, 3, 7], arpRate: 30, decay: 0.4, sustain: 0.5 },
    maj: { wave: 'pulse12', volume: 0.45, arp: [0, 4, 7], arpRate: 30, decay: 0.4, sustain: 0.5 },
    k: { wave: 'triangle', note: 'A4', slide: -24, slideTime: 0.08, decay: 0.09, sustain: 0 },
    s: { wave: 'noise', note: 'C7', volume: 0.7, decay: 0.1, sustain: 0 },
    h: { wave: 'noise', note: 'C8', volume: 0.3, decay: 0.03, sustain: 0 },
  };
  const CHANNELS = {
    lead: { instrument: 'lead', role: 'lead' },
    bass: { instrument: 'bass', role: 'bass' },
    drums: { role: 'drums' },
    arp: { role: 'harmony' },
  };
  const join = (...bars) => bars.join(' | ');
  const chords = (...list) => list.map((c) => `${c} . . . . . . . . . . . . . . .`).join(' | ');
  const BEAT = 'k . h . s . h . k . k . s . h .';
  const FILL = 'k . h . s . s . k . s . s s s s';

  // The ready screen: E minor, 16 bars (29.1 s). Chords: Em C G D | Em C Am B.
  const LOBBY = {
    tempo: 132,
    trim: -0.8,
    instruments: CHIP,
    channels: CHANNELS,
    patterns: {
      a: {
        lead: join('E5 . . . G5 . B5 . . . A5 . G5 . . .', 'E5 . . . . . G5 . C6 . . . B5 . . .', 'D5 . . . . . G5 . B5 . . . D6 . . .', 'C6 . B5 . A5 . . . F#5 . . . . . . -'),
        bass: join('E3 . E3 . E4 . E3 . E3 . E3 . E4 . E3 .', 'C3 . C3 . C4 . C3 . C3 . C3 . C4 . C3 .', 'G3 . G3 . G4 . G3 . G3 . G3 . G4 . G3 .', 'D3 . D3 . D4 . D3 . D3 . D3 . D4 . D3 .'),
        drums: join(BEAT, BEAT, BEAT, BEAT),
        arp: chords('E4:min', 'C4:maj', 'G4:maj', 'D4:maj'),
      },
      b: {
        lead: join('G5 . . . E5 . . . B5 . . . A5 . G5 .', 'E5 . . . . . . . G5 . E5 . C5 . . .', 'A4 . . . C5 . E5 . A5 . . . G5 . E5 .', 'D#5 . . . F#5 . . . B5 . . . . . . -'),
        bass: join('E3 . E3 . E4 . E3 . E3 . E3 . E4 . E3 .', 'C3 . C3 . C4 . C3 . C3 . C3 . C4 . C3 .', 'A2 . A2 . A3 . A2 . A2 . A2 . A3 . A2 .', 'B2 . B2 . B3 . B2 . B2 . B2 . B3 . B2 .'),
        drums: join(BEAT, BEAT, BEAT, FILL),
        arp: chords('E4:min', 'C4:maj', 'A3:min', 'B3:maj'),
      },
    },
    order: ['a', 'b', 'a', 'b'],
    loop: 0,
  };

  // The start of a stage: a rising call in E minor and a held answer (2 bars at 160).
  const SPRINT = {
    tempo: 160,
    trim: 0,
    instruments: CHIP,
    channels: CHANNELS,
    patterns: {
      a: {
        lead: join('E5 . G5 . B5 . E6 . D6 . B5 . G5 . A5 .', 'B5 . . . . . . . E6 . . . . . . -'),
        bass: join('E3 . . . E3 . . . G3 . . . D3 . . .', 'E3 . . . . . . . E3 . . . . . . -'),
        drums: join('k . h . s . h . k . h . s . s s', 'k . . . s . . . k . . . . . . .'),
        arp: join('E4:min . . . . . . . G4:maj . . . . . . .', 'E4:min . . . . . . . . . . . . . . -'),
      },
    },
    order: ['a'],
    loop: null,
  };

  // The start of a bonus stage: a bright major fanfare (2 bars at 160).
  const HACKATHON = {
    tempo: 160,
    trim: 0,
    instruments: CHIP,
    channels: CHANNELS,
    patterns: {
      a: {
        lead: join('G5 . B5 . D6 . G6 . F#6 . D6 . E6 . F#6 .', 'G6 . . . D6 . G6 . . . . . . . . -'),
        bass: join('G3 . G3 . D3 . G3 . D3 . D3 . A3 . D3 .', 'G3 . . . D3 . G3 . . . . . . . . -'),
        drums: join('k . h . s . h . k . h . s . s s', 's s s s k . s . k . . . . . . .'),
        arp: join('G4:maj . . . . . . . D4:maj . . . . . . .', 'G4:maj . . . . . . . . . . . . . . -'),
      },
    },
    order: ['a'],
    loop: null,
  };

  // The end of the game: the lobby's call, slow and falling (2 bars at 100).
  const OVER = {
    tempo: 100,
    trim: 0,
    instruments: CHIP,
    channels: { lead: CHANNELS.lead, bass: CHANNELS.bass, arp: CHANNELS.arp },
    patterns: {
      a: {
        lead: join('B5 . . . A5 . . . G5 . . . F#5 . . .', 'E5 . . . . . . . . . . . . . . -'),
        bass: join('C3 . . . . . . . B2 . . . . . . .', 'E3 . . . . . . . . . . . . . . -'),
        arp: join('C4:maj . . . . . . . B3:maj . . . . . . .', 'E4:min . . . . . . . . . . . . . . -'),
      },
    },
    order: ['a'],
    loop: null,
  };

  Kit.sound.define({
    effects: {
      // A shot: a thin zip up. Player 2's is a little higher.
      shot: { level: 'action', trim: 3.1, vary: 0.08, wave: 'pulse12', note: 'E6', slide: 7, slideTime: 0.05, length: 0.07, decay: 0.07, sustain: 0.2 },
      // A hit on a hallucination that is not yet gone: a metal clink.
      damage: { level: 'action', trim: 7.2, vary: 0.1, parts: [
        { wave: 'metal', note: 'B5', length: 0.08, decay: 0.08, sustain: 0 },
        { wave: 'pulse25', note: 'E6', at: 0, length: 0.06, decay: 0.06, sustain: 0, volume: 0.5 },
      ] },
      // A bug is fixed: a short crunch and a falling chirp.
      kill: { level: 'action', trim: 3.2, vary: 0.15, parts: [
        { wave: 'noise', note: 'A6', length: 0.09, decay: 0.09, sustain: 0 },
        { wave: 'pulse25', note: 'B5', at: 0, slide: -12, length: 0.1, decay: 0.1, sustain: 0, volume: 0.6 },
      ] },
      // A hallucination is gone: a longer burst that falls an octave.
      killboss: { level: 'action', vary: 0.1, parts: [
        { wave: 'noise', note: 'E6', length: 0.2, decay: 0.2, sustain: 0 },
        { wave: 'pulse25', note: 'E6', at: 0, slide: -12, length: 0.22, decay: 0.22, sustain: 0, volume: 0.7 },
      ] },
      // An enemy leaves the formation to dive: a quiet swoop down (it comes often).
      dive: { level: 'texture', vary: 0.1, wave: 'pulse12', note: 'B6', slide: -12, length: 0.3, decay: 0.3, sustain: 0.3 },
      // The beam comes out: a warble that rises and falls.
      beam: { level: 'ui', parts: [
        { wave: 'pulse50', note: 'E5', slide: 5, length: 0.45, decay: 0.2, sustain: 0.6, vibrato: [0.8, 9] },
        { wave: 'pulse50', note: 'A5', slide: -5, length: 0.45, decay: 0.2, sustain: 0.6, vibrato: [0.8, 9] },
      ] },
      // A ship is caught in the beam: a falling warble.
      captured: { level: 'impact', parts: [
        { wave: 'pulse50', note: 'B5', slide: -19, length: 0.7, decay: 0.7, sustain: 0.2, vibrato: [1, 10] },
        { wave: 'noise', note: 'G6', at: 0, length: 0.2, decay: 0.2, sustain: 0, volume: 0.4 },
      ] },
      // A ship is hit. Each kind of enemy has its own crash, so the ear tells who hit you.
      // By a syntax bug: the crash, then keys that type down a scale and stop.
      lostbug: { level: 'impact', trim: -2.4, parts: [
        { wave: 'noise', note: 'D6', length: 0.35, decay: 0.35, sustain: 0 },
        { wave: 'triangle', note: 'A4', at: 0, slide: -24, length: 0.35, decay: 0.35, sustain: 0 },
        { wave: 'pulse12', note: 'E6', at: 0.05, length: 0.03, decay: 0.03, sustain: 0, volume: 0.6 },
        { wave: 'pulse12', note: 'C6', at: 0.13, length: 0.03, decay: 0.03, sustain: 0, volume: 0.6 },
        { wave: 'pulse12', note: 'A5', at: 0.21, length: 0.03, decay: 0.03, sustain: 0, volume: 0.6 },
        { wave: 'pulse12', note: 'E5', at: 0.29, length: 0.06, decay: 0.06, sustain: 0, volume: 0.6 },
      ] },
      // By a race condition: the crash in two copies that fall apart, a little out of time and tune.
      lostmoth: { level: 'impact', trim: -2.4, parts: [
        { wave: 'noise', note: 'D6', length: 0.4, decay: 0.4, sustain: 0 },
        { wave: 'pulse25', note: 'E5', at: 0, slide: -12, length: 0.4, decay: 0.4, sustain: 0, volume: 0.6 },
        { wave: 'pulse25', note: 'E5', at: 0.06, slide: -19, length: 0.4, decay: 0.4, sustain: 0, volume: 0.6 },
      ] },
      // By a hallucination: the crash, and a metal warble that stutters away.
      lostboss: { level: 'impact', trim: 0.4, parts: [
        { wave: 'noise', note: 'D6', length: 0.35, decay: 0.35, sustain: 0 },
        { wave: 'metal', note: 'B5', at: 0, slide: -14, length: 0.5, decay: 0.5, sustain: 0, vibrato: [1, 12], volume: 0.7 },
      ] },
      // An enemy shoots. Quiet (it comes often), and each kind's own: a tick, a double tick, a shiver.
      shotbug: { level: 'texture', trim: 7.6, vary: 0.08, wave: 'pulse12', note: 'A6', length: 0.03, decay: 0.03, sustain: 0 },
      shotmoth: { level: 'texture', trim: 5.4, vary: 0.08, parts: [
        { wave: 'pulse12', note: 'F6', length: 0.025, decay: 0.025, sustain: 0 },
        { wave: 'pulse12', note: 'F6', at: 0.045, length: 0.025, decay: 0.025, sustain: 0 },
      ] },
      shotboss: { level: 'texture', trim: 4.1, vary: 0.08, wave: 'pulse25', note: 'C6', length: 0.09, decay: 0.09, sustain: 0, vibrato: [1, 12] },
      // The captive is shot by its own side: a sour two-note drop.
      captivelost: { level: 'action', parts: [
        { wave: 'pulse25', note: 'F5', length: 0.08 },
        { wave: 'pulse25', note: 'B4', length: 0.2, decay: 0.2, sustain: 0 },
      ] },
      // The captive is free: E minor climbs.
      freed: { level: 'reward', trim: -1.3, parts: [
        { wave: 'pulse25', note: 'E5', length: 0.05 },
        { wave: 'pulse25', note: 'G5', length: 0.05 },
        { wave: 'pulse25', note: 'B5', length: 0.05 },
        { wave: 'pulse25', note: 'E6', length: 0.18, decay: 0.18, sustain: 0.2 },
      ] },
      // The subagent docks: a major chord rings.
      dual: { level: 'reward', trim: -1.8, parts: [
        { wave: 'pulse25', note: 'G5', length: 0.06 },
        { wave: 'pulse25', note: 'B5', length: 0.06 },
        { wave: 'pulse25', note: 'D6', length: 0.06 },
        { wave: 'pulse25', note: 'G6', length: 0.3, decay: 0.3, sustain: 0.2, vibrato: [0.2, 7] },
      ] },
      // A capsule is taken: a quick E minor run up, brighter than the freed climb.
      pickup: { level: 'reward', trim: -2.8, parts: [
        { wave: 'pulse12', note: 'B5', length: 0.04 },
        { wave: 'pulse12', note: 'E6', length: 0.04 },
        { wave: 'pulse12', note: 'G6', length: 0.04 },
        { wave: 'pulse25', note: 'B6', length: 0.14, decay: 0.14, sustain: 0.2 },
      ] },
      // The shield takes a hit: a hard knock and a ring that falls a fourth, softer than a lost ship.
      shieldhit: { level: 'action', trim: 4.9, parts: [
        { wave: 'noise', note: 'G6', length: 0.08, decay: 0.08, sustain: 0, volume: 0.6 },
        { wave: 'metal', note: 'E5', at: 0, slide: -5, length: 0.25, decay: 0.25, sustain: 0, volume: 0.6 },
      ] },
      // A shot power-up runs out: two quiet notes down.
      expire: { level: 'ui', parts: [
        { wave: 'pulse25', note: 'B5', length: 0.05 },
        { wave: 'pulse25', note: 'E5', length: 0.1, decay: 0.1, sustain: 0 },
      ] },
      // An extra ship at a score step.
      extra: { level: 'reward', trim: -0.9, parts: [
        { wave: 'pulse12', note: 'B5', arp: [0, 5, 12], arpRate: 30, length: 0.3, decay: 0.3, sustain: 0.3 },
      ] },
      // The next ship comes in.
      respawn: { level: 'ui', parts: [
        { wave: 'pulse50', note: 'B5', length: 0.05 },
        { wave: 'pulse50', note: 'E6', length: 0.08, decay: 0.08, sustain: 0 },
      ] },
      // A bonus stage with every bug fixed.
      perfect: { level: 'big', trim: -1.5, parts: [
        { wave: 'pulse25', note: 'G5', length: 0.08 },
        { wave: 'pulse25', note: 'B5', length: 0.08 },
        { wave: 'pulse25', note: 'D6', length: 0.08 },
        { wave: 'pulse25', note: 'G6', length: 0.5, decay: 0.5, sustain: 0.3, vibrato: [0.25, 7] },
      ] },
      // The end screen goes back to the ready screen.
      select: { level: 'ui', parts: [
        { wave: 'pulse25', note: 'B5', length: 0.05 },
        { wave: 'pulse25', note: 'E6', length: 0.08, decay: 0.08, sustain: 0 },
      ] },
    },
    songs: { lobby: LOBBY, sprint: SPRINT, hackathon: HACKATHON, over: OVER },
  });
})();
