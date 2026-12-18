// sound.js: the sound check of Gamepad Test, as data for Kit.sound.define().
//
// One effect for each level class, a tone for the left and the right
// speaker, a short reference song at the music level ('check'), and a song
// that uses each part of the song format ('groove': tables, a synth bass, a
// pump, an echo, legato, chords, steps inside a row, swing, a triplet bar,
// a fill and a key change). They are the reference of docs/sound-and-feel.md:
// each one is at the target of its class, and scripts/measure-audio.mjs
// measures them.
/**
 * The feature song: chip dance music in A minor at 118 beats a minute, 12
 * bars (24.4 s), as a test of the song format from end to end. Bars: A (4),
 * B (4, with the pulse bass muted), a bar of triplets, and A with a drum fill.
 *
 * The method of modern Game Boy dance music, in this engine:
 * - the bass is a gritty wave with little fundamental (a synth), so it can go
 *   down to F2 and still sound on small speakers; the kick chokes it, and the
 *   bass comes back on the next 16th with a fresh attack;
 * - a pulse bass an octave up, with a duty "bite" over its first 67 ms, is
 *   a pair: left, and an echo of it at the same time on the right with
 *   another bite (the mono sum is the two together, at the same pitch);
 * - the kick is a near-sine that drops fast to A2 with a noise click, killed
 *   at 89 ms; the clap has a two-stage decay and a pan flick;
 * - tables count in ticks of 1/180 s: an octave zip, a minor-third shimmer.
 */
const GROOVE = {
  tempo: 118,
  swing: 0.06,
  trim: -2,
  tables: {
    zip: { transpose: [12, 0, 12, 24, 0], ticks: 2 },                        // Octave zip: 5 steps of 11 ms.
    bite: { duty: [0.125, 0.25, 0.5, 0.25], volume: [1, 0.9, 0.75, 0.6], ticks: 4 },   // 67 ms of duty change, then hold.
    bite2: { duty: [0.125, 0.125, 0.5, 0.25], volume: [1, 0.9, 0.75, 0.6], ticks: 4 },
    drop: { pitch: [26, 19, 14, 10, 7, 5, 3, 2, 1, 0], volume: [1, 1, 0.95, 0.85, 0.7, 0.55, 0.4, 0.25, 0.12, 0], ticks: 2, kill: 16 },
    flick: { pan: [-0.6, 0.6, 0], ticks: 1 },                                  // Left, right, middle in 17 ms.
    shimmer: { transpose: [0, 3], ticks: 6, loop: 0 },                         // A minor-third trill at 15 Hz.
  },
  instruments: {
    lead: { wave: 'pulse25', decay: 0.2, sustain: 0.7, release: 0.04, glide: 0.03, vibrato: [0.15, 6], vibratoDelay: 0.25 },
    bass: { wave: 'synth', decay: 0.2, sustain: 0.7, release: 0.01,
      synth: { base: 'saw', filter: 'bandpass', cutoff: 0.55, resonance: 0.5, drive: 0.5, frames: 1 } },
    pluck: { wave: 'synth', decay: 0.14, sustain: 0, release: 0.01,
      synth: { base: 'square', filter: 'lowpass', cutoff: [0.95, 0.2], resonance: 0.7, drive: 0.5, frames: 16, time: 0.1 } },
    pulse: { wave: 'pulse12', table: 'bite', release: 0.01 },
    pulse2: { wave: 'pulse12', table: 'bite2', release: 0.01 },
    k: { wave: 'triangle', note: 'A2', table: 'drop', release: 0.005, with: 'click' },
    click: { wave: 'noise', note: 'C8', volume: 0.5, envelope: [[1, 0.001], [0, 0.025]] },
    c: { wave: 'noise', note: 'A6', volume: 0.8, table: 'flick', envelope: [[1, 0.001], [0.35, 0.02], [0, 0.18]] },
    h: { wave: 'noise', note: 'C8', volume: 0.3, envelope: [[1, 0.001], [0, 0.03]] },
  },
  channels: {
    lead: { instrument: 'lead', role: 'lead' },
    bass: { instrument: 'bass', role: 'bass', choke: { by: 'drums', instrument: 'k' } },
    left: { instrument: 'pulse', role: 'bass', pan: -1 },
    right: { instrument: 'pulse2', role: 'bass', pan: 1, echo: { from: 'left', rows: 0, volume: 1 } },
    drums: { role: 'drums' },
  },
  patterns: {
    a: {
      lead: 'E5 . . A5 . G5,A5 . E5 . . D5 ~E5 . . C5 . | D5 . . F5 . E5,F5 . C5 . . A4 ~C5 . . - . | E5 . . G5 . C6=1 . B5,C6 . . G5 . E5 . D5 . | B4 . D5 . G5@shimmer . . . . . . . - . . .',
      bass: '- A2 A2 A3=0.5 A2 . - C3 - A2 A2@zip E3 A2 A3=0.5 - G2 | - F2 F2 F3=0.5 F2 . - A2 - F2 F2@zip C3 F2 F3=0.5 - E2 | - C3 C3 C4=0.5 C3 . - E3 - C3:pluck C3 G3 C3 C4=0.5 - B2 | - G2 G2 G3=0.5 G2 . - B2 - G3:pluck G2 D3 G2 G3=0.5 - G2>A2',
      left: '. . A3 . . . . . . . A3 . . . . . | . . F3 . . . . . . . F3 . . . . . | . . C4 . . . . . . . C4 . . . . . | . . G3 . . . . . . . G3 . . . . .',
      drums: 'k . h . c . k h k . h . c . k h | k . h . c . k h k . h . c . k h | k . h . c . k h k . h . c . k h | k . h . c . k h k . h . c h k h',
    },
    b: {
      lead: 'C6 . . B5 . A5 . . G5,A5 . E5 . - . E5 F5 | G5 . . F5 . E5 . . D5^2 . . . - . . . | A5 . . G5 . F5 . . E5 . F5 . G5 . A5 . | B5 . . . G#5 . . . E5* . . . . . - .',
      bass: '- F2 F2 F3=0.5 F2 . - A2 - F2 F2 C3 F2 F3=0.5 - G2 | - E2 E2 E3=0.5 E2 . - G2 - E2 E2@zip B2 E2 E3=0.5 - E2 | - D3 D3 D4=0.5 D3 . - F3 - D3:pluck D3 A3 D3 D4=0.5 - D3 | - E2 E2 E3=0.5 E2 . - G#2 - E2 E2@zip B2 E2 E3=0.5 - E2',
      drums: 'k . h . c . k h k . h . c . k h | k . h . c . k h k . h . c . k h | k . h . c . k h k . h . c . k h | k . h . c . k h k . c,c . c . c c',
    },
    // One bar of triplet sixteenths: 12 rows, a run back to A minor.
    t: {
      rows: 3,
      lead: 'E5 F5 G#5 B5 C6 E6 D6 C6 B5 G#5 F5 E5',
      bass: '- E2 E2 E3=0.5 - E2 - E2 E2 B2 E2 E3',
      drums: 'k h h c h h k h h c,c c c',
    },
    fill: { drums: 'k . c . k c . c k k c c c,c c,c c,c c,c' },
  },
  order: ['a', 'b!left', 't', 'a/fill'],
  loop: 0,
};

Kit.sound.define({
  effects: {
    // texture: a soft tick, as one footstep.
    texture: { level: 'texture', trim: 8.8, wave: 'noise', note: 'E6', length: 0.04, decay: 0.04, sustain: 0 },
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
    groove: GROOVE,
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
