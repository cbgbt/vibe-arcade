// kit-audio.js: the sound of a game, made in the page with WebAudio.
//
// It has four parts:
// - The mixer: an effects bus and a music bus go into a master bus, then a
//   high-pass filter for small speakers and a limiter. The gains are fixed
//   (docs/sound-and-feel.md, "Gain structure").
// - Chip voices: pulse waves (12.5, 25 and 50 % duty), a stepped triangle,
//   white noise and periodic ("metal") noise, with volume envelopes, slides,
//   arpeggios and vibrato.
// - A pattern sequencer: a song is plain data (tempo, channels, patterns, an
//   order list and a loop point). A look-ahead scheduler puts the notes on
//   the audio clock, so a slow frame does not move a note.
// - Named effects: each effect has a level class that sets its loudness, a
//   priority and a limit of copies that play at one time.
//
// A game gives its songs and effects to Kit.sound.define() in its sound.js,
// then calls Kit.sound.play('jump') and Kit.music.play('main'). In a demo on
// the menu (navigator.arcade.attract) the kit makes no audio at all.
// The file has no dependencies and also loads in Node, for the tests.
(() => {
  const Kit = (globalThis.Kit = globalThis.Kit || {});

  // ----------------------------------------------------------- the standard

  /**
   * The numbers of the sound standard. docs/sound-and-feel.md shows the same
   * numbers, and a test compares the two. Loudness is in LUFS: K-weighted,
   * of the mono sum (ITU-R BS.1770). Peaks are true peaks in dBFS.
   */
  const STANDARD = Object.freeze({
    sampleRate: 48000,          // Hz: the rate of the meter.
    ceiling: -1,                // dBFS: no sample of the master goes above this.
    limiterThreshold: -2,       // dBFS: the limiter starts here.
    highpass: 80,               // Hz: the master cuts below this.
    lowestNote: 'A2',           // No tone of a plain wave goes below this note (110 Hz)...
    floorNote: 'C2',            // ...and no tone at all below this one (65 Hz),
    floorShare: 0.3,            // for a wave with at most this part of its energy in the fundamental.
    monoLoss: 2,                // dB: a song loses at most this much when its two channels are summed to one.
    music: Object.freeze({
      loudness: -18,            // LUFS, integrated over one pass of the song.
      tolerance: 1.5,           // LU, plus or minus.
      peak: -3,                 // dBFS: the highest true peak of a song alone.
      subBass: -15,             // dB: the most energy below the high-pass, relative to all.
    }),
    effects: Object.freeze({
      tolerance: 2,             // LU, plus or minus, around the class loudness.
      peak: -2,                 // dBFS: the highest true peak of one effect alone: below the limiter.
      window: 0.1,              // s: the window of "peak loudness".
      maxPlaying: 6,            // Effects that play at one time, of all names.
      gap: 0.03,                // s: one effect name starts at most once in this time.
    }),
    // For each level class: the peak loudness (LUFS), the priority (higher
    // wins a voice), how many copies of one effect play at one time, and the
    // dB that the music goes down while the effect plays. Effects of priority
    // 0 (texture) do not count in the crowd of the effects bus.
    classes: Object.freeze({
      texture: Object.freeze({ loudness: -26, priority: 0, limit: 3, duck: 0 }),
      ui: Object.freeze({ loudness: -18, priority: 1, limit: 2, duck: 0 }),
      action: Object.freeze({ loudness: -16, priority: 2, limit: 3, duck: 0 }),
      reward: Object.freeze({ loudness: -14, priority: 3, limit: 3, duck: 0 }),
      impact: Object.freeze({ loudness: -13, priority: 4, limit: 2, duck: 3 }),
      big: Object.freeze({ loudness: -12, priority: 5, limit: 1, duck: 6 }),
    }),
    mixReduction: 6,            // dB: the most gain reduction of the limiter in the worst case.
    loop: Object.freeze({ min: 20, max: 90 }),   // s: the length of the loop of a game song.
    maxChannels: 6,
  });

  // ----------------------------------------------------------- gain structure

  /** RMS level of every wave at volume 1: all waves are equally strong. */
  const WAVE_RMS = 0.25;
  /**
   * Peak loudness (LUFS) of the unit voice: a 25 % pulse at A4 and volume 1
   * through a bus at 0 dB. Measured by scripts/measure-audio.mjs ("calibration").
   */
  const UNIT_LOUDNESS = -11.7;
  /** The reference song (pad-test 'check') at trim 0 is this much louder than the unit voice. */
  const SONG_DENSITY_DB = 0.5;
  /** The gain of the music bus, so that a usual song at trim 0 is near the music loudness. */
  const MUSIC_BUS_DB = STANDARD.music.loudness - UNIT_LOUDNESS - SONG_DENSITY_DB;
  /** The gain of each level class on the effects bus, so that the unit voice is at the class loudness. */
  const CLASS_DB = Object.fromEntries(Object.entries(STANDARD.classes)
    .map(([name, level]) => [name, level.loudness - UNIT_LOUDNESS]));
  const TRIM_LIMIT_DB = 12;     // A song or effect trim is in this range, plus or minus.

  // ----------------------------------------------------------- engine constants

  const HARMONICS = 256;        // Partials of each wave table: enough above A2 to reach 24 kHz.
  const ATTACK_MIN = 0.002;     // s: the shortest attack and release, so that no note clicks.
  const RELEASE_MIN = 0.001;   // A release of 0 is a hard gate of 1 ms.
  const DEFAULT_RELEASE = 0.02;
  const ARP_HZ = 30;            // Arpeggio notes per second: one every two frames of 60 Hz.
  const VIBRATO_RISE = 0.1;     // s: the vibrato grows to its depth in this time.
  const NOISE_FULL_HZ = 4186.01;  // C8: noise at this note or higher is full-band white noise.
  const NOISE_STEPS = 32767;    // The period of the long noise sequence.
  const LOOKAHEAD = 0.15;       // s: the scheduler puts notes this far ahead on the clock.
  const TICK_MS = 25;           // How often the scheduler runs.
  const START_DELAY = 0.05;     // s: a song starts this long after play(), inside the look-ahead.
  const TEMPO_RANGE = [0.5, 2]; // The tempo scale of a song is in this range.
  const QUANTIZE_EARLY = 0.002; // s: a beat this near after now still counts as the next beat.
  const RENDER_SEED = 1;        // The seed of the random numbers of an offline render (vary).
  const SWITCH_FADE = 0.3;      // s: the old song fades out in this time when a new one starts.
  const STOP_FADE = 0.5;        // s: the default fade of Kit.music.stop().
  const LAYER_TIME = 0.03;      // s: time constant of a channel that goes on or off.
  const DUCK_DOWN_TIME = 0.01;  // s: time constant of the music going down under an effect.
  const DUCK_UP_TIME = 0.12;    // s: time constant of the music coming back.
  const STEAL_FADE = 0.012;     // s: an effect that loses its voice fades out in this time.
  const LIMITER = { knee: 0, ratio: 20, attack: 0.001, release: 0.1 };
  const CLIP_START_DB = -3;     // dBFS: the safety clipper after the limiter is straight below this.
  const CLIP_POINTS = 4097;     // Points of the clipper's curve, from -1 to 1.
  const CLIP_MARGIN_DB = 0.3;   // The clipper stops this far below the ceiling: a true peak between samples is higher.
  const CROWD_FREE = 2;         // Effects that play together at full level; with more, each is quieter.
  const CROWD_DOWN_TIME = 0.001;  // s: time constant of the effects bus going down: before the attack ends.
  const CROWD_UP_TIME = 0.05;     // s: time constant of the effects bus coming back.
  // Butterworth fourth order as two second-order sections: flat above the cut.
  const HIGHPASS_Q = [0.5412, 1.3066];
  const WAVES = ['pulse12', 'pulse25', 'pulse50', 'triangle', 'noise', 'metal'];
  const ROLES = ['lead', 'harmony', 'bass', 'drums'];
  const NOTE = /^([A-G])([#b]?)(\d)$/;
  const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  const attract = Boolean(globalThis.navigator && navigator.arcade && navigator.arcade.attract);

  /** Return the gain for `db` decibels. */
  function dbToGain(db) {
    return 10 ** (db / 20);
  }

  /** Return the frequency in Hz of a note name such as 'A4', 'C#5' or 'Bb3', or null. */
  function noteFrequency(name) {
    const match = NOTE.exec(name);
    if (!match) return null;
    const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0;
    const midi = (Number(match[3]) + 1) * 12 + SEMITONE[match[1]] + accidental;
    return 440 * 2 ** ((midi - 69) / 12);
  }

  const LOWEST_HZ = noteFrequency(STANDARD.lowestNote);
  const FLOOR_HZ = noteFrequency(STANDARD.floorNote);
  /** The steps of one cycle of each chip wave (the wave tables are made from them). */
  const WAVE_STEPS = {
    pulse12: [1, 0, 0, 0, 0, 0, 0, 0],
    pulse25: [1, 1, 0, 0, 0, 0, 0, 0],
    pulse50: [1, 1, 1, 1, 0, 0, 0, 0],
    triangle: [...Array.from({ length: 16 }, (_, i) => 15 - i), ...Array.from({ length: 16 }, (_, i) => i)],
  };
  /** The part of each chip wave's energy that is in its fundamental: pulse12 27 %, pulse25 54 %, pulse50 81 %, triangle 99 %. */
  const WAVE_SHARES = Object.freeze({
    ...Object.fromEntries(Object.entries(WAVE_STEPS).map(([wave, steps]) => [wave, harmonicShare(steps)])),
    metal: harmonicShare(noiseBits(6, 100 + shortPeriod()).slice(100)),
    noise: 0,
  });

  // ----------------------------------------------------------- definitions

  const PART_KEYS = ['wave', 'note', 'volume', 'attack', 'decay', 'sustain', 'release',
    'slide', 'slideTime', 'arp', 'arpRate', 'arpMode', 'vibrato', 'vibratoDelay', 'glide', 'envelope', 'table', 'synth', 'waves'];
  const INSTRUMENT_KEYS = [...PART_KEYS, 'with'];   // A song's instrument can sound together with another one.
  const EFFECT_PART_KEYS = [...PART_KEYS, 'at', 'length'];
  const EFFECT_KEYS = ['level', 'priority', 'limit', 'vary', 'trim', 'gap', 'parts', ...EFFECT_PART_KEYS];
  const SONG_KEYS = ['tempo', 'rows', 'swing', 'trim', 'tables', 'instruments', 'channels', 'patterns', 'order', 'loop'];
  const CHANNEL_KEYS = ['instrument', 'role', 'layer', 'pan', 'echo', 'pump', 'choke'];
  const PATTERN_KEYS = ['rows', 'tempo'];         // The fields of a pattern that are not channels.
  const TABLE_COLUMNS = ['transpose', 'pitch', 'volume', 'duty', 'wave', 'pan'];
  const TABLE_KEYS = [...TABLE_COLUMNS, 'ticks', 'loop', 'kill'];
  const SYNTH_KEYS = ['base', 'filter', 'cutoff', 'resonance', 'drive', 'fold', 'shift', 'phase', 'level', 'frames', 'bits', 'time', 'loop'];
  const ARP_MODES = ['up', 'down', 'updown'];
  const SYNTH_BASES = ['saw', 'square', 'triangle', 'sine'];
  const SYNTH_FILTERS = ['lowpass', 'bandpass', 'highpass'];
  const PULSE_WAVES = ['pulse12', 'pulse25', 'pulse50'];
  /** The chords that a row token names (`C4+maj7`), as semitones from the note. */
  const CHORDS = {
    maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7],
    5: [0, 7], oct: [0, 12], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11],
    m7: [0, 3, 7, 10], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9], 9: [0, 4, 7, 10, 14], maj9: [0, 4, 7, 11, 14],
    m9: [0, 3, 7, 10, 14], add9: [0, 4, 7, 14], trill: [0, 2], mtrill: [0, 1],
  };
  // The tick of sound design: tables, kills and envelopes count in ticks of
  // 1/180 s (5.6 ms) on the audio clock. It does not depend on the tempo or
  // the rows of a song, so a 10 ms blip is 2 ticks in any song. 180 Hz is the
  // clock of modern Game Boy dance music, where these timings come from.
  const TICK = 1 / 180;
  const TABLE_TICKS = 3;        // Ticks of one table step by default: about 17 ms, a frame of a game console.
  const STEPPED_LIMIT = 12000;  // Hz: a synth wave plays stepped (gritty) while 32 times its pitch is below this; above, smooth.
  // A bend into a note (`^`) and a fall off a note (`_`) are curves, as a
  // player's are. A straight, fast pitch move at full level is heard as a
  // second note, not as an inflection of the first.
  const BEND_TIME = 0.09;       // s: a bend in takes this long, or the instrument's glide when that is longer. It moves fast at first and settles.
  const FALL_LEAD = 0.03;       // s: a fall starts this long before the end of the note's gate...
  const FALL_RELEASE = 0.18;    // s: ...and goes on through a release of at least this long, so the note fades as it falls and never rests on the low pitch.
  const CURVE_POINTS = 6;       // A curved pitch move is this many straight pieces.
  const NOTE_VIBRATO = [0.25, 6];   // A note marked `*` gets this vibrato when its instrument has none.
  const SYNTH_SAMPLES = 32;     // Samples in one frame of a synth wave, as the Game Boy's wave channel.

  /** Throw an error that names the place in the data. */
  function fail(where, message) {
    throw new Error(`Kit.sound.define: ${where}: ${message}`);
  }

  /**
   * Throw when `data` is not a plain object, or has a field that is not in
   * `allowed` (leave `allowed` out to allow all names).
   */
  function checkKeys(where, data, allowed = null) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) fail(where, 'must be an object');
    if (!allowed) return;
    for (const key of Object.keys(data)) {
      if (!allowed.includes(key)) fail(where, `unknown field '${key}' (allowed: ${allowed.join(', ')})`);
    }
  }

  /** Return `value`, or `fallback` when it is absent; throw when it is not a number in [low, high]. */
  function number(where, value, fallback, low, high) {
    if (value === undefined) return fallback;
    if (typeof value !== 'number' || !(value >= low && value <= high)) fail(where, `must be a number from ${low} to ${high}`);
    return value;
  }

  /** Return `value` (a list of numbers in [low, high]), or null when it is absent. */
  function numbers(where, value, low, high, integers = false) {
    if (value === undefined) return null;
    if (!Array.isArray(value) || value.length === 0 || value.length > 256
      || !value.every((v) => typeof v === 'number' && v >= low && v <= high && (!integers || Number.isInteger(v)))) {
      fail(where, `must be a list of ${integers ? 'whole ' : ''}numbers from ${low} to ${high}`);
    }
    return value;
  }

  /** Return a [start, end] pair of numbers in [low, high] (a number is both), or `fallback`. */
  function sweep(where, value, fallback, low, high) {
    if (value === undefined) return fallback;
    const pair = typeof value === 'number' ? [value, value] : value;
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every((v) => typeof v === 'number' && v >= low && v <= high)) {
      fail(where, `must be a number from ${low} to ${high}, or [start, end]`);
    }
    return pair;
  }

  /** Return the frequency of a note name or a number of Hz; throw when it is neither. */
  function frequency(where, value) {
    const hz = typeof value === 'number' ? value : noteFrequency(value);
    if (!(hz > 0 && hz < 20000)) fail(where, `'${value}' is not a note like 'A4' or a frequency in Hz`);
    return hz;
  }

  /**
   * Check a table: short sequences that a note steps through, one value for
   * each step of `ticks` ticks (1/180 s each). Columns: transpose (whole
   * semitones), pitch (semitones, for bends and vibrato), volume (0 to 1),
   * duty (pulse width, 0.05 to 0.5), wave (an index in a synth's waves), pan
   * (-1 left to 1 right). A column that ends holds its last value; `loop`
   * is the step that the columns go back to (a number for all columns, or
   * { column: step } so that columns loop at different lengths; null holds).
   * `kill`: the note stops this many ticks after its start.
   */
  function parseTable(where, data) {
    checkKeys(where, data, TABLE_KEYS);
    const ranges = { transpose: [-36, 36, true], pitch: [-36, 36], volume: [0, 1], duty: [0.05, 0.5], wave: [0, 63, true], pan: [-1, 1] };
    const table = { ticks: number(`${where}.ticks`, data.ticks, TABLE_TICKS, 1, 64), kill: number(`${where}.kill`, data.kill, null, 1, 10000), loops: {} };
    if (!Number.isInteger(table.ticks)) fail(`${where}.ticks`, 'must be a whole number of ticks');
    for (const key of TABLE_COLUMNS) table[key] = numbers(`${where}.${key}`, data[key], ...ranges[key]);
    const columns = TABLE_COLUMNS.filter((key) => table[key]);
    if (!columns.length && table.kill === null) fail(where, 'needs a column (transpose, pitch, volume, duty, wave, pan) or a kill');
    const loop = data.loop === undefined ? null : data.loop;
    for (const key of columns) {
      const step = loop !== null && typeof loop === 'object' ? loop[key] : loop;
      if (step === undefined || step === null) { table.loops[key] = null; continue; }
      if (!(Number.isInteger(step) && step >= 0 && step < table[key].length)) fail(`${where}.loop`, `the loop of ${key} must be a step from 0 to ${table[key].length - 1}`);
      table.loops[key] = step;
    }
    if (loop !== null && typeof loop === 'object') {
      checkKeys(`${where}.loop`, loop, columns);
    } else if (loop !== null && typeof loop !== 'number') fail(`${where}.loop`, 'must be a step, { column: step }, or null');
    // The tick after which no column changes (Infinity when one loops).
    table.still = Math.max(0, ...columns.map((key) => (table.loops[key] === null ? table[key].length * table.ticks : Infinity)));
    // The lowest pitch the table reaches, for the check of the lowest note.
    table.low = Math.min(0, ...(table.transpose || [0])) + Math.min(0, ...(table.pitch || [0]));
    return table;
  }

  /** Return the value of column `key` of `table` at tick `tick` (its loop applied), or `fallback` when the table has no such column. */
  function tableValue(table, key, tick, fallback) {
    const column = table[key];
    if (!column) return fallback;
    const step = Math.floor(tick / table.ticks);
    if (step < column.length) return column[step];
    const loop = table.loops[key];
    if (loop === null) return column[column.length - 1];
    return column[loop + ((step - column.length) % (column.length - loop))];
  }

  /**
   * Build the frames of a synth voice once, when the song is defined. The
   * frames are single cycles of 32 samples: from `waves` (lists of 32 values
   * from 0 to 15, as the Game Boy's wave channel takes them), or made from a
   * base wave through a resonant filter, drive (clipping), shift (an offset
   * before the clip), fold and phase compression, each with a start and an
   * end value over the frames. `bits` steps the values (4: the grit of the
   * Game Boy; null: smooth). A note plays the frames from the first to the
   * last in `time` seconds (`loop`: hold, loop or pingpong), unless its table
   * has a wave column, which picks the frame at each step.
   */
  function parseSynth(where, data = {}, waves = undefined) {
    checkKeys(where, data, SYNTH_KEYS);
    const bits = data.bits === undefined ? 4 : data.bits;
    if (bits !== null && !(Number.isInteger(bits) && bits >= 2 && bits <= 8)) fail(`${where}.bits`, 'must be a whole number from 2 to 8, or null (smooth)');
    const loop = data.loop === undefined ? 'hold' : data.loop;
    if (!['hold', 'loop', 'pingpong'].includes(loop)) fail(`${where}.loop`, "must be 'hold', 'loop' or 'pingpong'");
    let frames;
    if (waves !== undefined) {
      const generator = Object.keys(data).filter((key) => !['bits', 'time', 'loop'].includes(key));
      if (generator.length) fail(`${where}.${generator[0]}`, 'a synth with its own waves takes only bits, time and loop');
      if (!Array.isArray(waves) || waves.length === 0 || waves.length > 64) fail(`${where.replace(/\.synth$/, '')}.waves`, 'must be a list of 1 to 64 waves');
      frames = waves.map((wave, i) => {
        if (!Array.isArray(wave) || wave.length !== SYNTH_SAMPLES || !wave.every((v) => Number.isInteger(v) && v >= 0 && v <= 15)) {
          fail(`${where.replace(/\.synth$/, '')}.waves[${i}]`, `must be ${SYNTH_SAMPLES} whole numbers from 0 to 15`);
        }
        return Float32Array.from(wave, (v) => v / 7.5 - 1);
      });
    } else {
      const base = data.base === undefined ? 'saw' : data.base;
      if (!SYNTH_BASES.includes(base)) fail(`${where}.base`, `must be one of ${SYNTH_BASES.join(', ')}`);
      const filter = data.filter === undefined ? 'lowpass' : data.filter;
      if (!SYNTH_FILTERS.includes(filter)) fail(`${where}.filter`, `must be one of ${SYNTH_FILTERS.join(', ')}`);
      const count = number(`${where}.frames`, data.frames, 16, 1, 64);
      const params = {
        cutoff: sweep(`${where}.cutoff`, data.cutoff, [1, 1], 0, 1),
        resonance: sweep(`${where}.resonance`, data.resonance, [0, 0], 0, 1),
        drive: sweep(`${where}.drive`, data.drive, [0, 0], 0, 1),
        shift: sweep(`${where}.shift`, data.shift, [0, 0], -1, 1),
        fold: sweep(`${where}.fold`, data.fold, [0, 0], 0, 1),
        phase: sweep(`${where}.phase`, data.phase, [0, 0], 0, 1),
        level: sweep(`${where}.level`, data.level, [1, 1], 0, 1),
      };
      frames = [];
      for (let f = 0; f < count; f++) {
        const t = count === 1 ? 0 : f / (count - 1);
        const at = (key) => params[key][0] + (params[key][1] - params[key][0]) * t;
        const frame = synthFrame(base, filter, at('cutoff'), at('resonance'), at('drive'), at('shift'), at('fold'), at('phase'));
        for (let i = 0; i < SYNTH_SAMPLES; i++) frame[i] *= at('level');
        frames.push(frame);
      }
    }
    // Step the values, take away each frame's offset, and scale all frames
    // together so that the loudest has the RMS level of every other wave.
    let peak = 0;
    for (const frame of frames) for (let i = 0; i < SYNTH_SAMPLES; i++) peak = Math.max(peak, Math.abs(frame[i]));
    const steps = bits === null ? 0 : 2 ** bits;
    for (const frame of frames) {
      for (let i = 0; i < SYNTH_SAMPLES; i++) {
        let v = peak > 0 ? frame[i] / peak : 0;
        if (steps) v = (Math.round(((v + 1) / 2) * (steps - 1)) / (steps - 1)) * 2 - 1;
        frame[i] = v;
      }
      const mean = frame.reduce((sum, v) => sum + v, 0) / SYNTH_SAMPLES;
      for (let i = 0; i < SYNTH_SAMPLES; i++) frame[i] -= mean;
    }
    const loudest = Math.max(...frames.map((frame) => Math.sqrt(frame.reduce((sum, v) => sum + v * v, 0) / SYNTH_SAMPLES)));
    const scale = loudest > 0 ? WAVE_RMS / loudest : 0;
    for (const frame of frames) for (let i = 0; i < SYNTH_SAMPLES; i++) frame[i] *= scale;
    return {
      frames,
      smooth: bits === null,
      time: number(`${where}.time`, data.time, 0.25, 0, 10),
      loop,
      /** The largest part of a frame's energy that is in its fundamental (for the lowest note). */
      share: Math.max(...frames.map((frame) => harmonicShare(frame))),
    };
  }

  /** Return the part (0 to 1) of the energy of one cycle `values` (equal steps) that is in its fundamental. */
  function harmonicShare(values) {
    const n = values.length;
    let total = 0;
    let first = 0;
    // The harmonics of the stepped wave, as the wave tables play it (HARMONICS of them).
    for (let k = 1; k <= HARMONICS; k++) {
      let re = 0;
      let im = 0;
      for (let i = 0; i < n; i++) { re += values[i] * Math.cos((2 * Math.PI * k * i) / n); im -= values[i] * Math.sin((2 * Math.PI * k * i) / n); }
      // A step that holds for 1/n of the cycle weights harmonic k by sinc(k / n).
      const hold = Math.sin((Math.PI * k) / n) / ((Math.PI * k) / n);
      const energy = (re * re + im * im) * hold * hold;
      total += energy;
      if (k === 1) first = energy;
    }
    return total > 0 ? first / total : 1;
  }

  /** Return one frame (32 samples, about -1 to 1) of a synth: the base wave through the filter and the shapers. */
  function synthFrame(base, filter, cutoff, resonance, drive, shift, fold, phase) {
    const n = SYNTH_SAMPLES;
    const wave = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      // Phase compression: the first part of the cycle goes faster.
      let x = i / n;
      if (phase > 0) x = Math.min(1, x * (1 + phase * 3));
      if (base === 'saw') wave[i] = 1 - 2 * x;
      else if (base === 'square') wave[i] = x < 0.5 ? 1 : -1;
      else if (base === 'triangle') wave[i] = x < 0.5 ? 4 * x - 1 : 3 - 4 * x;
      else wave[i] = Math.sin(2 * Math.PI * x);
    }
    // A resonant two-pole filter (a state-variable filter of the trapezoid kind, which is stable at
    // any cutoff), run over the cycle until it repeats. Cutoff 1 is the top of the 32-sample frame.
    const g = Math.tan(Math.PI * (0.01 + cutoff ** 2 * 0.48));
    const k = 2 * (1 - resonance * 0.95);
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    let s1 = 0;
    let s2 = 0;
    const out = new Float64Array(n);
    for (let pass = 0; pass < 32; pass++) {
      for (let i = 0; i < n; i++) {
        const v3 = wave[i] - s2;
        const v1 = a1 * s1 + a2 * v3;
        const v2 = s2 + a2 * s1 + a3 * v3;
        s1 = 2 * v1 - s1;
        s2 = 2 * v2 - s2;
        out[i] = filter === 'lowpass' ? v2 : filter === 'bandpass' ? v1 : wave[i] - k * v1 - v2;
      }
    }
    const frame = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let v = out[i];
      v += shift;
      if (drive > 0) v = Math.max(-1, Math.min(1, v * (1 + drive * 8)));
      if (fold > 0) {
        v *= 1 + fold * 4;
        while (Math.abs(v) > 1) v = Math.sign(v) * 2 - v;
      }
      frame[i] = v;
    }
    return frame;
  }

  /**
   * Check one sound part (an instrument, or a part of an effect) and return it
   * with all defaults filled. `keys` are the fields it may have. `tables`
   * are the named tables of the song (an instrument may name one).
   */
  function parsePart(where, data, keys, tables = {}) {
    checkKeys(where, data, keys);
    const synth = data.wave === 'synth';
    if (!WAVES.includes(data.wave) && !synth) fail(where, `wave must be one of ${WAVES.join(', ')}, synth`);
    if (synth && data.synth === undefined && data.waves === undefined) fail(where, "wave 'synth' needs a synth: { base, filter, cutoff, ... } or waves: [[32 values from 0 to 15], ...]");
    if (!synth && data.synth !== undefined) fail(`${where}.synth`, "needs wave: 'synth'");
    if (!synth && data.waves !== undefined) fail(`${where}.waves`, "needs wave: 'synth'");
    // A level envelope of stages: [[level, seconds], ...] from 0; the last level holds to the end of the note.
    const envelope = data.envelope === undefined ? null : data.envelope;
    if (envelope !== null && !(Array.isArray(envelope) && envelope.length > 0 && envelope.length <= 16 && envelope.every((stage) => Array.isArray(stage)
      && stage.length === 2 && stage[0] >= 0 && stage[0] <= 1 && stage[1] >= 0 && stage[1] <= 10))) {
      fail(`${where}.envelope`, 'must be a list of [level from 0 to 1, seconds] stages, for example [[1, 0.001], [0.4, 0.02], [0, 0.15]]');
    }
    const decay = number(`${where}.decay`, data.decay, 0, 0, 10);
    const sustain = number(`${where}.sustain`, data.sustain, 1, 0, 1);
    if (sustain < 1 && decay === 0) fail(where, 'sustain below 1 needs a decay time');
    const arp = data.arp === undefined ? null : data.arp;
    if (arp !== null && !(Array.isArray(arp) && arp.length > 0 && arp.every((n) => Number.isInteger(n) && Math.abs(n) <= 24))) {
      fail(`${where}.arp`, 'must be a list of semitones, for example [0, 4, 7]');
    }
    const arpMode = data.arpMode === undefined ? 'up' : data.arpMode;
    if (!ARP_MODES.includes(arpMode)) fail(`${where}.arpMode`, `must be one of ${ARP_MODES.join(', ')}`);
    const vibrato = data.vibrato === undefined ? null : data.vibrato;
    if (vibrato !== null && !(Array.isArray(vibrato) && vibrato.length === 2
      && vibrato[0] > 0 && vibrato[0] <= 1 && vibrato[1] > 0 && vibrato[1] <= 12)) {
      fail(`${where}.vibrato`, 'must be [depth in semitones (up to 1), rate in Hz (up to 12)]');
    }
    let table = null;
    if (typeof data.table === 'string') {
      table = tables[data.table];
      if (!table) fail(`${where}.table`, `'${data.table}' is not in the song's tables`);
    } else if (data.table !== undefined) {
      table = parseTable(`${where}.table`, data.table);
    }
    if (table && table.duty && !PULSE_WAVES.includes(data.wave)) fail(`${where}.table.duty`, `needs a pulse wave (${PULSE_WAVES.join(', ')})`);
    if (table && table.wave && !synth) fail(`${where}.table.wave`, "needs wave: 'synth'");
    const synthData = synth ? parseSynth(`${where}.synth`, data.synth, data.waves) : null;
    if (table && table.wave && Math.max(...table.wave) >= synthData.frames.length) fail(`${where}.table.wave`, `the synth has ${synthData.frames.length} waves (0 to ${synthData.frames.length - 1})`);
    return {
      wave: data.wave,
      synth: synthData,
      /** The part of the wave's energy that is in its fundamental: a wave with little may play below A2. */
      share: synth ? synthData.share : WAVE_SHARES[data.wave],
      envelope,
      frequency: data.note === undefined ? 0 : frequency(`${where}.note`, data.note),
      volume: number(`${where}.volume`, data.volume, 1, 0, 1),
      attack: Math.max(ATTACK_MIN, number(`${where}.attack`, data.attack, ATTACK_MIN, 0, 10)),
      decay,
      sustain,
      release: Math.max(RELEASE_MIN, number(`${where}.release`, data.release, DEFAULT_RELEASE, 0, 10)),
      slide: number(`${where}.slide`, data.slide, 0, -48, 48),
      slideTime: number(`${where}.slideTime`, data.slideTime, 0, 0, 10),
      arp: arp && orderArp(arp, arpMode),
      arpLow: arp ? Math.min(...arp) : 0,
      arpRate: number(`${where}.arpRate`, data.arpRate, ARP_HZ, 1, 60),
      arpMode,
      vibrato,
      vibratoDelay: number(`${where}.vibratoDelay`, data.vibratoDelay, 0, 0, 10),
      glide: number(`${where}.glide`, data.glide, 0, 0, 2),
      table,
    };
  }

  /** Return the frequency ratios of an arpeggio of `semitones` in the order of `mode`. */
  function orderArp(semitones, mode) {
    const up = [...semitones];
    const list = mode === 'down' ? up.reverse() : mode === 'updown' && up.length > 2 ? [...up, ...up.slice(1, -1).reverse()] : up;
    return list.map((n) => 2 ** (n / 12));
  }

  /**
   * Throw when `part` played at `hz` (with its slide, arpeggio, table and
   * `extra` semitones down) goes too low for small speakers: below A2 for a
   * wave with much of its energy in its fundamental, below C2 for any wave.
   * A wave with little fundamental (a thin pulse, a gritty synth wave) gets
   * its weight from its harmonics, which small speakers play.
   */
  function checkRange(where, part, hz, slideSemitones = part.slide, extra = 0) {
    if (part.wave === 'noise') return;
    const tableLow = part.table ? part.table.low : 0;
    const lowest = hz * 2 ** ((Math.min(0, slideSemitones) + Math.min(0, part.arpLow) + tableLow + Math.min(0, extra)) / 12);
    if (lowest < FLOOR_HZ * 0.999) {
      fail(where, `goes down to ${lowest.toFixed(0)} Hz; no tone goes below ${STANDARD.floorNote} (${FLOOR_HZ.toFixed(0)} Hz)`);
    }
    if (lowest < LOWEST_HZ * 0.999 && part.share > STANDARD.floorShare) {
      fail(where, `goes down to ${lowest.toFixed(0)} Hz with ${Math.round(part.share * 100)} % of its energy in the fundamental; `
        + `below ${STANDARD.lowestNote} (${LOWEST_HZ} Hz) a wave may have ${STANDARD.floorShare * 100} % at most (pulse12, or a synth with strong harmonics)`);
    }
  }

  /** Check one effect and return it ready to play. */
  function parseEffect(name, data) {
    const where = `effects.${name}`;
    checkKeys(where, data, EFFECT_KEYS);
    const level = STANDARD.classes[data.level];
    if (!level) fail(`${where}.level`, `must be one of ${Object.keys(STANDARD.classes).join(', ')}`);
    let partsData = data.parts;
    if (partsData === undefined) {
      partsData = [Object.fromEntries(Object.entries(data).filter(([key]) => EFFECT_PART_KEYS.includes(key)))];
    } else if (!Array.isArray(partsData) || partsData.length === 0) {
      fail(`${where}.parts`, 'must be a list of parts');
    } else if (EFFECT_PART_KEYS.some((key) => key in data)) {
      fail(where, 'give the sound in "parts" or in the effect itself, not in both');
    }
    let next = 0;
    let duration = 0;
    const parts = partsData.map((partData, index) => {
      const at = `${where}.parts[${index}]`;
      const part = parsePart(at, partData, EFFECT_PART_KEYS);
      if (!part.frequency) fail(at, 'needs a note');
      part.length = number(`${at}.length`, partData.length, NaN, 0.005, 10);
      if (Number.isNaN(part.length)) fail(at, 'needs a length in seconds');
      // A part starts where the part before it stops, unless it gives its own time.
      part.at = number(`${at}.at`, partData.at, next, 0, 10);
      next = part.at + part.length;
      duration = Math.max(duration, part.at + part.length + part.release);
      checkRange(at, part, part.frequency);
      return part;
    });
    const trim = number(`${where}.trim`, data.trim, 0, -TRIM_LIMIT_DB, TRIM_LIMIT_DB);
    return {
      name,
      level: data.level,
      priority: number(`${where}.priority`, data.priority, level.priority, 0, 10),
      limit: number(`${where}.limit`, data.limit, level.limit, 1, 8),
      duck: level.duck,
      gain: dbToGain(CLASS_DB[data.level] + trim),
      trim,
      vary: number(`${where}.vary`, data.vary, 0, 0, 1),
      gap: number(`${where}.gap`, data.gap, STANDARD.effects.gap, 0, 1),
      parts,
      duration,
    };
  }

  // ----------------------------------------------------------- songs

  /**
   * The grammar of one step of a row (a row is one step, or steps split by
   * commas, which share the row equally):
   *   '.' nothing (a note goes on)   '-' the note stops
   *   ['~'] head [mods]
   *   head: NOTE ['>' NOTE] [':' instrument]  |  instrument (a drum, at its own note)
   *   mods: '+' chord  '@' table  '%' volume  '=' length in rows  '^' bend in  '_' fall  '*' vibrato
   */
  const STEP = /^(~)?(?:([A-G][#b]?\d)(?:>([A-G][#b]?\d))?(?::([a-zA-Z][a-zA-Z0-9]*))?|([a-zA-Z][a-zA-Z0-9]*))((?:[+@%=^_*][^+@%=^_*]*)*)$/;
  const MOD = /([+@%=^_*])([^+@%=^_*]*)/g;
  const ORDER_ITEM = /^(\w+)(?:\*(\d+))?(?:\/(\w+))?(?:([+-]\d+))?((?:!\w+)*)$/;

  /**
   * Read one step token. Return null for '.', 'off' for '-', or a step:
   * { legato, part, frequency, slide, chord, table, volume, length, bend, fall, vibrato }.
   * `transpose` moves the note (not a drum's own note) by semitones.
   */
  function parseStep(where, token, song, channel, transpose) {
    if (token === '.') return null;
    if (token === '-') return 'off';
    const match = STEP.exec(token);
    if (!match) {
      fail(where, `'${token}' is not a step: a note ('C4', 'C4>E4', 'C4:lead'), an instrument ('k'), '~' before a note, '.' or '-', with + @ % = ^ _ * after it`);
    }
    const [, legato, note, target, instrumentName, drum, modText] = match;
    let part;
    let hz;
    let slide = null;
    if (drum) {
      part = song.instruments[drum];
      if (!part) fail(where, `'${drum}' is not an instrument of the song`);
      if (!part.frequency) fail(where, `instrument '${drum}' has no note, so it needs one: 'C4:${drum}'`);
      hz = part.frequency;
    } else {
      const name = instrumentName || channel.instrument;
      if (!name) fail(where, `'${token}' has no instrument and the channel has none`);
      part = song.instruments[name];
      if (!part) fail(where, `instrument '${name}' is not in the song`);
      hz = noteFrequency(note) * 2 ** (transpose / 12);
      if (target) slide = 12 * Math.log2(noteFrequency(target) / noteFrequency(note));
    }
    const step = { legato: Boolean(legato), part, frequency: hz, slide, chord: null, table: part.table,
      volume: 1, length: null, kill: null, bend: 0, fall: 0, vibrato: false };
    for (const [, kind, value] of modText.matchAll(MOD)) {
      const at = `${where} '${token}'`;
      const amount = (low, high) => {
        const v = Number(value);
        if (value === '' || !(v >= low && v <= high)) fail(at, `'${kind}' needs a number from ${low} to ${high}`);
        return v;
      };
      if (kind === '+') {
        if (!CHORDS[value]) fail(at, `'${value}' is not a chord (${Object.keys(CHORDS).join(', ')})`);
        step.chord = orderArp(CHORDS[value], part.arpMode);
        step.chordLow = 0;
      } else if (kind === '@') {
        step.table = song.tables[value];
        if (!step.table) fail(at, `'${value}' is not in the song's tables`);
      } else if (kind === '%') step.volume = amount(0, 200) / 100;
      else if (kind === '=') {
        // A length in rows ('=2', '=0.5'), or a kill in ticks of 1/180 s ('=12t').
        if (value.endsWith('t')) {
          const ticks = Number(value.slice(0, -1));
          if (!(Number.isInteger(ticks) && ticks >= 1 && ticks <= 10000)) fail(at, "'=…t' needs a whole number of ticks, for example '=12t'");
          step.kill = ticks;
        } else step.length = amount(0.05, 256);
      }
      else if (kind === '^') step.bend = amount(-24, 24);
      else if (kind === '_') step.fall = amount(0, 36);
      else if (kind === '*') {
        if (value !== '') fail(at, "'*' (vibrato) takes no number");
        step.vibrato = true;
      }
    }
    if (step.table && step.table.duty && !PULSE_WAVES.includes(part.wave)) fail(where, `'${token}': the table's duty needs a pulse wave`);
    if (step.table && step.table.wave && !part.synth) fail(where, `'${token}': the table's wave column needs a synth instrument`);
    const checked = { ...part, table: step.table };
    checkRange(where, checked, hz, slide === null ? part.slide : slide, -Math.max(0, step.bend));
    return step;
  }

  /** Return the rows of a channel's text: each row is a list of step tokens (split at commas). */
  function splitRows(text) {
    return text.split(/\s+/).filter((token) => token && token !== '|').map((row) => row.split(','));
  }

  /** Check one song and return it flattened: one list of note events for each row of each channel. */
  function parseSong(name, data) {
    const where = `songs.${name}`;
    checkKeys(where, data, SONG_KEYS);
    const tempo = number(`${where}.tempo`, data.tempo, NaN, 40, 300);
    if (Number.isNaN(tempo)) fail(where, 'needs a tempo in beats per minute');
    const rows = number(`${where}.rows`, data.rows, 4, 1, 12);
    const swing = number(`${where}.swing`, data.swing, 0, 0, 0.5);

    const tables = {};
    if (data.tables !== undefined) {
      checkKeys(`${where}.tables`, data.tables);
      for (const [key, table] of Object.entries(data.tables)) tables[key] = parseTable(`${where}.tables.${key}`, table);
    }
    checkKeys(`${where}.instruments`, data.instruments);
    const instruments = {};
    for (const [key, part] of Object.entries(data.instruments)) {
      if (NOTE.test(key) || !/^[a-zA-Z][a-zA-Z0-9]*$/.test(key)) fail(`${where}.instruments.${key}`, 'an instrument name is a word that is not a note');
      instruments[key] = parsePart(`${where}.instruments.${key}`, part, INSTRUMENT_KEYS, tables);
      instruments[key].name = key;
    }
    // `with`: another instrument that sounds with each note of this one (a kick's click, a layer). At its own note when it has one.
    for (const [key, part] of Object.entries(data.instruments)) {
      if (part.with === undefined) { instruments[key].with = null; continue; }
      const other = instruments[part.with];
      if (!other || part.with === key) fail(`${where}.instruments.${key}.with`, 'must name another instrument of the song');
      if (data.instruments[part.with].with !== undefined) fail(`${where}.instruments.${key}.with`, `'${part.with}' has a 'with' itself`);
      instruments[key].with = other;
    }
    const song = { tables, instruments };

    const channelData = data.channels;
    checkKeys(`${where}.channels`, channelData);
    const channels = Object.entries(channelData).map(([key, channel]) => {
      const at = `${where}.channels.${key}`;
      checkKeys(at, channel, CHANNEL_KEYS);
      if (PATTERN_KEYS.includes(key)) fail(at, `'${key}' is a field of a pattern, not a channel name`);
      if (!ROLES.includes(channel.role)) fail(`${at}.role`, `must be one of ${ROLES.join(', ')}`);
      if (channel.instrument !== undefined && !instruments[channel.instrument]) fail(`${at}.instrument`, `'${channel.instrument}' is not in the song`);
      let echo = null;
      if (channel.echo !== undefined) {
        checkKeys(`${at}.echo`, channel.echo, ['from', 'rows', 'volume']);
        if (!channelData[channel.echo.from] || channel.echo.from === key) fail(`${at}.echo.from`, 'must name another channel');
        if (channelData[channel.echo.from].echo) fail(`${at}.echo.from`, 'an echo cannot copy an echo');
        echo = { from: channel.echo.from, rows: number(`${at}.echo.rows`, channel.echo.rows, NaN, 0, 64),
          volume: number(`${at}.echo.volume`, channel.echo.volume, 0.4, 0, 1) };
        if (Number.isNaN(echo.rows)) fail(`${at}.echo.rows`, 'needs the delay in rows');
      }
      let pump = null;
      if (channel.pump !== undefined) {
        // The channel goes down while another channel's note sounds: the "pump" of a kick and a bass.
        checkKeys(`${at}.pump`, channel.pump, ['by', 'instrument', 'depth', 'hold', 'release']);
        if (!channelData[channel.pump.by] || channel.pump.by === key) fail(`${at}.pump.by`, 'must name another channel');
        if (channel.pump.instrument !== undefined && !instruments[channel.pump.instrument]) fail(`${at}.pump.instrument`, `'${channel.pump.instrument}' is not in the song`);
        pump = { by: channel.pump.by, instrument: channel.pump.instrument || null,
          depth: number(`${at}.pump.depth`, channel.pump.depth, 1, 0, 1),
          hold: number(`${at}.pump.hold`, channel.pump.hold, 0.06, 0, 2),
          release: number(`${at}.pump.release`, channel.pump.release, 0.04, 0, 2) };
      }
      let choke = null;
      if (channel.choke !== undefined) {
        // A note of another channel cuts the note of this channel that sounds: the kick and the bass of one Game Boy channel.
        checkKeys(`${at}.choke`, channel.choke, ['by', 'instrument']);
        if (!channelData[channel.choke.by] || channel.choke.by === key) fail(`${at}.choke.by`, 'must name another channel');
        if (channel.choke.instrument !== undefined && !instruments[channel.choke.instrument]) fail(`${at}.choke.instrument`, `'${channel.choke.instrument}' is not in the song`);
        choke = { by: channel.choke.by, instrument: channel.choke.instrument || null };
      }
      return { name: key, role: channel.role, instrument: channel.instrument, echo, pump, choke,
        pan: number(`${at}.pan`, channel.pan, 0, -1, 1),
        layer: number(`${at}.layer`, channel.layer, 0, 0, 3) };
    });
    if (channels.length === 0 || channels.length > STANDARD.maxChannels) fail(`${where}.channels`, `must have 1 to ${STANDARD.maxChannels} channels`);

    // Patterns: the text of each channel as rows of step tokens, and the pattern's own rows and tempo.
    const patterns = {};
    checkKeys(`${where}.patterns`, data.patterns);
    for (const [key, pattern] of Object.entries(data.patterns)) {
      const at = `${where}.patterns.${key}`;
      checkKeys(at, pattern, [...PATTERN_KEYS, ...channels.map((channel) => channel.name)]);
      let length = 0;
      const tokens = {};
      for (const [channelName, text] of Object.entries(pattern)) {
        if (PATTERN_KEYS.includes(channelName)) continue;
        if (typeof text !== 'string') fail(`${at}.${channelName}`, 'must be a string of rows');
        if (channels.find((channel) => channel.name === channelName).echo) fail(`${at}.${channelName}`, 'an echo channel plays the notes of its source; it has no rows');
        tokens[channelName] = splitRows(text);
        if (length && tokens[channelName].length !== length) {
          fail(at, `all channels must have the same number of rows (${length} and ${tokens[channelName].length})`);
        }
        length = tokens[channelName].length;
      }
      if (!length) fail(at, 'has no rows');
      patterns[key] = { length, tokens, rows: number(`${at}.rows`, pattern.rows, rows, 1, 12), tempo: number(`${at}.tempo`, pattern.tempo, tempo, 40, 300) };
    }

    // The order: 'name', 'name*2' (twice), 'name/fill' (the fill pattern over the end), 'name+5' (5 semitones up), 'name!bass' (no bass).
    if (!Array.isArray(data.order) || data.order.length === 0) fail(`${where}.order`, 'must be a list of pattern names');
    const order = [];
    const itemStart = [];       // The index in `order` of the first copy of each item of data.order.
    data.order.forEach((item, index) => {
      const at = `${where}.order[${index}]`;
      const match = typeof item === 'string' ? ORDER_ITEM.exec(item) : null;
      if (!match) fail(at, `'${item}' is not 'name', 'name*2', 'name/fill', 'name+5' or 'name!channel'`);
      const [, patternName, repeat = '1', fillName, shift = '0', muteText] = match;
      if (!patterns[patternName]) fail(at, `pattern '${patternName}' is not in patterns`);
      if (fillName && !patterns[fillName]) fail(at, `fill pattern '${fillName}' is not in patterns`);
      if (fillName && patterns[fillName].length > patterns[patternName].length) fail(at, `fill '${fillName}' is longer than '${patternName}'`);
      const mutes = muteText ? muteText.slice(1).split('!') : [];
      for (const mute of mutes) if (!channels.some((channel) => channel.name === mute)) fail(at, `'${mute}' is not a channel`);
      if (Math.abs(Number(shift)) > 24) fail(at, 'a transposition is 24 semitones at most');
      itemStart.push(order.length);
      for (let r = 0; r < Number(repeat); r++) order.push({ pattern: patterns[patternName], name: patternName, fill: fillName ? patterns[fillName] : null, transpose: Number(shift), mutes });
    });
    const loopIndex = data.loop === undefined ? 0 : data.loop;
    if (loopIndex !== null && !(Number.isInteger(loopIndex) && loopIndex >= 0 && loopIndex < data.order.length)) {
      fail(`${where}.loop`, 'must be an index in the order list, or null to play the song once');
    }

    // The rows of the whole song: their length in seconds and in beats, and their time.
    const length = order.reduce((sum, item) => sum + item.pattern.length, 0);
    const rowSeconds = new Float64Array(length);
    const rowBeats = new Float64Array(length);
    const offbeat = new Uint8Array(length);     // 1 for the second row of each pair of a pattern: swing moves it.
    let loopRow = null;
    let row = 0;
    order.forEach((item, index) => {
      if (loopIndex !== null && index === itemStart[loopIndex]) loopRow = row;
      for (let i = 0; i < item.pattern.length; i++) {
        rowSeconds[row + i] = 60 / item.pattern.tempo / item.pattern.rows;
        rowBeats[row + i] = 1 / item.pattern.rows;
        offbeat[row + i] = i % 2;
      }
      row += item.pattern.length;
    });
    const rowStart = new Float64Array(length + 1);
    for (let i = 0; i < length; i++) rowStart[i + 1] = rowStart[i] + rowSeconds[i];
    const seconds = rowStart[length];
    const loopSeconds = loopRow === null ? 0 : seconds - rowStart[loopRow];
    /** The time (s, tempo 1) of row position `p` (a fraction of rows, past the end into the next pass of the loop), with swing. */
    const timeOf = (p) => {
      if (p >= length) {
        if (loopRow === null) return seconds + (p - length) * rowSeconds[length - 1];
        const loopLength = length - loopRow;
        const passes = Math.floor((p - length) / loopLength);
        return seconds + passes * loopSeconds + (timeOf(loopRow + (p - length - passes * loopLength)) - rowStart[loopRow]);
      }
      const r = Math.floor(p);
      const swung = (i) => (i >= length ? seconds : rowStart[i] + (offbeat[i] ? swing * rowSeconds[i] : 0));
      return swung(r) + (p - r) * (swung(r + 1) - swung(r));
    };

    // The marks of each channel: every step at its row position, in order.
    const marks = channels.map(() => []);
    row = 0;
    for (const item of order) {
      const { pattern, fill } = item;
      channels.forEach((channel, c) => {
        if (channel.echo) return;
        let list = pattern.tokens[channel.name];
        if (fill && fill.tokens[channel.name]) {
          list = [...(list || Array.from({ length: pattern.length }, () => ['.']))];
          list.splice(pattern.length - fill.length, fill.length, ...fill.tokens[channel.name]);
        }
        if (item.mutes.includes(channel.name)) list = [['-'], ...Array.from({ length: pattern.length - 1 }, () => ['.'])];
        if (!list) return;    // A channel that is not in a pattern does nothing in it.
        const shift = channel.role === 'drums' ? 0 : item.transpose;
        list.forEach((steps, i) => steps.forEach((token, s) => {
          const step = parseStep(`${where}.patterns.${item.name}.${channel.name}[${i}]`, token, song, channel, shift);
          if (step !== null) marks[c].push({ position: row + i + s / steps.length, step });
        }));
      });
      row += pattern.length;
    }
    // An echo channel: the marks of its source, later and quieter (around the loop; past the end of a song that plays once, left out).
    channels.forEach((channel, c) => {
      if (!channel.echo) return;
      const source = marks[channels.findIndex((other) => other.name === channel.echo.from)];
      const part = channel.instrument ? instruments[channel.instrument] : null;
      const moved = [];
      for (const mark of source) {
        let position = mark.position + channel.echo.rows;
        if (position >= length) {
          if (loopRow === null) continue;
          position = loopRow + ((position - length) % (length - loopRow));
        }
        const step = mark.step === 'off' ? 'off' : { ...mark.step, volume: mark.step.volume * channel.echo.volume, ...(part && !mark.step.legato ? { part, table: part.table } : {}) };
        moved.push({ position, step });
      }
      marks[c] = moved.sort((a, b) => a.position - b.position);
    });

    // Events: each attack with its gate (until the next attack or '-', around the loop) and its legato steps.
    const events = channels.map(() => new Array(length).fill(null));
    const loopLength = loopRow === null ? 0 : length - loopRow;
    channels.forEach((channel, c) => {
      const list = marks[c];
      const next = (i) => {
        // The mark after mark i, around the loop: its position, past the end when it is in the next pass.
        if (i + 1 < list.length) return list[i + 1].position;
        if (loopRow === null) return length;
        const first = list.find((mark) => mark.position >= loopRow);
        return first === undefined ? length + loopLength : length + (first.position - loopRow);
      };
      let open = null;          // The event that a legato step can still change.
      list.forEach((mark, i) => {
        const { step } = mark;
        if (step === 'off') { open = null; return; }
        const at = `${where}: channel ${channel.name}, row ${Math.floor(mark.position)}`;
        if (step.legato) {
          if (!open) fail(at, "a legato step ('~') needs a note that sounds before it");
          const ratio = step.frequency / open.event.frequency;
          open.event.steps.push({ at: timeOf(mark.position) - open.time, semitones: 12 * Math.log2(ratio), glide: open.event.part.glide });
          const end = step.length !== null ? mark.position + step.length : next(i);
          open.event.gate = Math.max(0.005, timeOf(end) - open.time);
          return;
        }
        const time = timeOf(mark.position);
        const end = Math.min(next(i), step.length !== null ? mark.position + step.length : Infinity);
        const r = Math.floor(mark.position);
        const event = { ...step, offset: time - rowStart[r], gate: Math.max(0.005, timeOf(end) - time), steps: [],
          slideTime: step.part.glide || rowSeconds[r] };
        (events[c][r] || (events[c][r] = [])).push(event);
        open = step.length !== null ? null : { event, time };
      });
    });
    const beats = rowBeats.reduce((sum, b) => sum + b, 0);
    let loopBeats = 0;
    if (loopRow !== null) for (let i = loopRow; i < length; i++) loopBeats += rowBeats[i];
    return {
      name,
      /** Rows in one beat of the song's own grid. */
      rows,
      trim: number(`${where}.trim`, data.trim, 0, -TRIM_LIMIT_DB, TRIM_LIMIT_DB),
      channels,
      events,
      length,
      loopRow,
      rowSeconds,
      rowBeats,
      rowStart,
      /** Seconds of one pass at tempo 1: the intro and the loop once. */
      seconds,
      /** Seconds of the part that repeats, or 0 for a song that plays once. */
      loopSeconds,
      /** Beats of one pass, and of the part that repeats. */
      beats,
      loopBeats,
      tail: Math.max(...Object.values(instruments).map((part) => part.release)),
    };
  }

  /** Return the time (s, tempo 1) at which row `count` of the song's plays starts, counted from the song's start across loops. */
  function rowClock(song, count) {
    if (count <= song.length || song.loopRow === null) return song.rowStart[Math.min(count, song.length)];
    const loopLength = song.length - song.loopRow;
    const passes = Math.floor((count - song.length) / loopLength);
    const rest = (count - song.length) - passes * loopLength;
    return song.seconds + passes * song.loopSeconds + song.rowStart[song.loopRow + rest] - song.rowStart[song.loopRow];
  }

  const library = { effects: {}, songs: {} };

  /**
   * Add songs and effects: { effects: { name: effect }, songs: { name: song } }.
   * A name that is already defined (also a kit default) is replaced. Throws
   * an error that names the field when the data is wrong.
   */
  function define(data) {
    checkKeys('define', data, ['effects', 'songs']);
    for (const [name, effect] of Object.entries(data.effects || {})) library.effects[name] = parseEffect(name, effect);
    for (const [name, song] of Object.entries(data.songs || {})) library.songs[name] = parseSong(name, song);
  }

  // ----------------------------------------------------------- waves

  /**
   * Return the wave table of a waveform made of equal steps (`steps` are the
   * levels), as the Fourier series of the stepped shape, scaled to WAVE_RMS.
   */
  function stepWave(context, steps) {
    const count = steps.length;
    const mean = steps.reduce((sum, v) => sum + v, 0) / count;
    const rms = Math.sqrt(steps.reduce((sum, v) => sum + (v - mean) ** 2, 0) / count);
    const scale = WAVE_RMS / rms;
    const real = new Float32Array(HARMONICS + 1);
    const imag = new Float32Array(HARMONICS + 1);
    for (let n = 1; n <= HARMONICS; n++) {
      const theta = (2 * Math.PI * n) / count;
      let sumRe = 0;
      let sumIm = 0;
      for (let k = 0; k < count; k++) {
        sumRe += steps[k] * Math.cos(theta * k);
        sumIm -= steps[k] * Math.sin(theta * k);
      }
      // One step lasts 1/count of the period: (1 - e^{-i theta}) / (2 pi i n).
      const holdRe = Math.sin(theta) / (2 * Math.PI * n);
      const holdIm = (Math.cos(theta) - 1) / (2 * Math.PI * n);
      const re = sumRe * holdRe - sumIm * holdIm;
      const im = sumRe * holdIm + sumIm * holdRe;
      real[n] = 2 * re * scale;
      imag[n] = -2 * im * scale;
    }
    return context.createPeriodicWave(real, imag, { disableNormalization: true });
  }

  /**
   * Return a sawtooth whose difference with a copy of itself, delayed by a
   * part of the period, is a pulse of that width (the duty of a table). Its
   * height gives a 25 % pulse the RMS level of every other wave.
   */
  function sawWave(context) {
    const height = WAVE_RMS / Math.sqrt(0.25 * 0.75);
    const real = new Float32Array(HARMONICS + 1);
    const imag = new Float32Array(HARMONICS + 1);
    for (let n = 1; n <= HARMONICS; n++) imag[n] = height / (Math.PI * n);
    return context.createPeriodicWave(real, imag, { disableNormalization: true });
  }

  /** Return the output bits of the noise shift register: `tap` 1 is long noise, 6 is short ("metal"). */
  function noiseBits(tap, count) {
    let register = 1;
    const bits = new Array(count);
    for (let i = 0; i < count; i++) {
      const feedback = (register & 1) ^ ((register >> tap) & 1);
      register = (register >> 1) | (feedback << 14);
      bits[i] = register & 1;
    }
    return bits;
  }

  /** Return the length of the period of the short noise sequence. */
  function shortPeriod() {
    const bits = noiseBits(6, 400).slice(100);   // Leave the start, which is not yet in the cycle.
    for (let period = 1; period < 200; period++) {
      if (bits.slice(0, 200).every((bit, i) => bit === bits[i + period])) return period;
    }
    return 93;
  }

  /** Make the wave tables and the noise buffer of one audio context. */
  function makeWaves(context) {
    const period = shortPeriod();
    const waves = {
      ...Object.fromEntries(Object.entries(WAVE_STEPS).map(([wave, steps]) => [wave, stepWave(context, steps)])),
      metal: stepWave(context, noiseBits(6, 100 + period).slice(100)),
      saw: sawWave(context),
    };
    const bits = noiseBits(1, NOISE_STEPS);
    const buffer = context.createBuffer(1, NOISE_STEPS, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < NOISE_STEPS; i++) data[i] = bits[i] ? WAVE_RMS : -WAVE_RMS;
    return { waves, noise: buffer };
  }


  // ----------------------------------------------------------- random

  /** Return a function that gives the same random numbers in [0, 1) for the same `seed` (mulberry32). */
  function seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ----------------------------------------------------------- song timeline

  /**
   * Make the timeline of one play of `song` that starts at clock time
   * `start`: which row plays when, and which beat is when. A tempo change
   * moves only the rows that are not yet on the clock. `marks` are the
   * points where the length of a beat changed: { time, beat, beatSeconds }.
   */
  function createTimeline(song, start, scale = 1) {
    return {
      song, start, scale,
      rowCount: 0,              // Rows put on the clock, from the start; it does not go back at the loop.
      beatCount: 0,             // Beats of those rows.
      position: 0,              // The row of the song that comes next (it goes back at the loop).
      next: start,              // The clock time of the row that comes next.
      marks: [{ time: start, beat: 0, beatSeconds: song.rowSeconds[0] / song.rowBeats[0] / scale }],
      stopAt: Infinity,
      endTime: Infinity,        // The clock time after the last row of a song that plays once.
      done: false,
    };
  }

  /** Return the beat (a fraction) of `timeline` at clock time `time`; below 0 before the start. */
  function beatAt(timeline, time) {
    const { marks } = timeline;
    let mark = marks[0];
    for (let i = marks.length - 1; i > 0; i--) if (marks[i].time <= time) { mark = marks[i]; break; }
    return mark.beat + (time - mark.time) / mark.beatSeconds;
  }

  /** Return the clock time of beat `beat` of `timeline`; beats not yet on the clock use the tempo of the next row. */
  function timeAtBeat(timeline, beat) {
    const { song } = timeline;
    if (beat >= timeline.beatCount) {
      const p = timeline.position;
      return timeline.next + (beat - timeline.beatCount) * (song.rowSeconds[p] / song.rowBeats[p] / timeline.scale);
    }
    const { marks } = timeline;
    let mark = marks[0];
    for (let i = marks.length - 1; i > 0; i--) if (marks[i].beat <= beat) { mark = marks[i]; break; }
    return mark.time + (beat - mark.beat) * mark.beatSeconds;
  }

  /** Return the clock time of the next whole multiple of `beats` beats of `timeline` at or after `time`. */
  function nextBeatTime(timeline, time, beats) {
    const beat = beatAt(timeline, time + QUANTIZE_EARLY);
    return timeAtBeat(timeline, Math.max(0, Math.ceil(beat / beats - 1e-9) * beats));
  }

  /**
   * Put the rows of `timeline` on the clock up to time `until`. For each row,
   * `onRow(time, position)` makes its notes (null: a silent timeline, for a
   * demo). Rows keep the length they get here.
   */
  function advanceTimeline(timeline, until, onRow) {
    const { song } = timeline;
    while (!timeline.done) {
      const t = timeline.next;
      if (t >= until) break;
      if (t >= timeline.stopAt) { timeline.done = true; break; }
      const p = timeline.position;
      const rowSeconds = song.rowSeconds[p] / timeline.scale;
      const beatSeconds = rowSeconds / song.rowBeats[p];
      const last = timeline.marks[timeline.marks.length - 1];
      if (Math.abs(last.beatSeconds - beatSeconds) > 1e-12) {
        timeline.marks.push({ time: t, beat: timeline.beatCount, beatSeconds });
        if (timeline.marks.length > 8) timeline.marks.splice(1, 1);   // Keep the start and the recent marks.
      }
      if (onRow) onRow(t, p);
      timeline.rowCount += 1;
      timeline.beatCount += song.rowBeats[p];
      timeline.position += 1;
      timeline.next = t + rowSeconds;
      if (timeline.position >= song.length) {
        if (song.loopRow === null) { timeline.done = true; timeline.endTime = timeline.next; } else timeline.position = song.loopRow;
      }
    }
  }

  // ----------------------------------------------------------- the shape of one note

  /**
   * Return the volume of one note as points [time, value, ramp] (ramp: a
   * straight line from the point before; else a jump) and the time it is
   * silent. In order: a table's volume column steps the volume at each step
   * (the chip way); an envelope of stages goes from level to level; else
   * attack, decay to sustain, hold to the end of the gate. Then the release.
   */
  function volumePoints(t, gate, part, peak, table) {
    const { attack, decay, sustain, release } = part;
    const points = [[t, 0, false]];
    if (table && table.volume) {
      const step = table.ticks * TICK;
      let previous = peak * tableValue(table, 'volume', 0, 1);
      points.push([t + Math.min(ATTACK_MIN, gate), previous, true]);
      for (let k = 1; t + k * step < t + gate && k * table.ticks < table.still && k < 4000; k++) {
        const value = peak * tableValue(table, 'volume', k * table.ticks, 1);
        if (value === previous) continue;
        points.push([t + k * step, previous, false], [t + k * step + 0.001, value, true]);
        previous = value;
      }
      points.push([t + gate, previous, false], [t + gate + release, 0, true]);
      return { points, end: t + gate + release };
    }
    if (part.envelope) {
      let time = t;
      let level = 0;
      for (const [target, seconds] of part.envelope) {
        if (time >= t + gate) break;
        const length = Math.max(0.0005, seconds);
        if (time + length > t + gate) {
          // The gate ends inside this stage: stop where the line is at the end of the gate.
          level += ((target - level) * (t + gate - time)) / length;
          time = t + gate;
          points.push([time, peak * level, true]);
          break;
        }
        time += length;
        level = target;
        points.push([time, peak * level, true]);
      }
      if (level === 0) return { points, end: time };
      points.push([t + gate, peak * level, false], [t + gate + release, 0, true]);
      return { points, end: t + gate + release };
    }
    if (gate <= attack) {
      points.push([t + gate, peak * (gate / attack), true], [t + gate + release, 0, true]);
      return { points, end: t + gate + release };
    }
    points.push([t + attack, peak, true]);
    let level = peak;
    if (decay > 0) {
      if (gate <= attack + decay) {
        const value = peak + (sustain * peak - peak) * ((gate - attack) / decay);
        points.push([t + gate, value, true], [t + gate + release, 0, true]);
        return { points, end: t + gate + release };
      }
      level = sustain * peak;
      points.push([t + attack + decay, level, true]);
      if (level === 0) return { points, end: t + attack + decay };
    }
    points.push([t + gate, level, false], [t + gate + release, 0, true]);
    return { points, end: t + gate + release };
  }

  /** Put volume or pitch points on an AudioParam. */
  function applyPoints(param, points) {
    for (const [time, value, ramp] of points) {
      if (ramp) param.linearRampToValueAtTime(value, time);
      else param.setValueAtTime(value, time);
    }
  }

  /** Return the value of `points` at `time`; `cursor` is { i }, which only moves forward. */
  function pointValue(points, time, cursor) {
    while (cursor.i + 1 < points.length && points[cursor.i + 1][0] <= time) cursor.i += 1;
    const [t0, v0] = points[cursor.i];
    const after = points[cursor.i + 1];
    if (!after || !after[2] || time < t0) return v0;
    return v0 + ((after[1] - v0) * (time - t0)) / (after[0] - t0);
  }

  /**
   * Return a curved pitch move from `from` to `to` cents between two times,
   * as a list of [time, cents]. 'settle' moves fast at first and then slows
   * (a bend into a note); 'drop' starts slow and then speeds up (a fall).
   */
  function curvedPiece(t0, t1, from, to, shape) {
    const list = [];
    for (let k = 0; k <= CURVE_POINTS; k++) {
      const part = k / CURVE_POINTS;
      const done = shape === 'settle' ? 1 - (1 - part) ** 3 : part ** 2;
      list.push([t0 + (t1 - t0) * part, from + (to - from) * done]);
    }
    return list;
  }

  /**
   * Return the plan of one note's pitch, width, wave and pan:
   * - steps: [time, ratio, false] jumps of the frequency from the arpeggio
   *   (or the note's chord) and the table's transpose and pitch columns;
   * - bends: [time, cents, ramp] points of the slide, the bend in, the
   *   legato steps and the fall;
   * - duty: [time, width, false] jumps of the pulse width (the duty column);
   * - waves: [time, index, false] jumps of a synth's wave (the wave column), or null;
   * - pans: [time, pan, false] jumps of the pan (the pan column), or null.
   */
  function pitchPlan(t, gate, end, cents, part, note, scale) {
    const arp = note.chord || part.arp;
    const table = note.table;
    const step = table ? table.ticks * TICK : 1;
    const times = [t];
    if (arp) for (let k = 1; t + k / part.arpRate < end && k < 1500; k++) times.push(t + k / part.arpRate);
    if (table) for (let k = 1; k * table.ticks < table.still && t + k * step < end && k < 4000; k++) times.push(t + k * step);
    times.sort((a, b) => a - b);
    const tickAt = (time) => Math.floor((time - t) / step + 1e-6) * (table ? table.ticks : 1);
    const steps = [];
    const duty = [];
    const waves = table && table.wave ? [] : null;
    const pans = table && table.pan ? [] : null;
    /** Add [time, value] to `list` when the value changed. */
    const add = (list, time, value) => { if (!list.length || list[list.length - 1][1] !== value) list.push([time, value, false]); };
    let last = -1;
    for (const time of times) {
      if (time - last < 1e-6) continue;
      last = time;
      let ratio = arp ? arp[Math.floor((time - t) * part.arpRate + 1e-6) % arp.length] : 1;
      if (table) {
        const tick = tickAt(time);
        ratio *= 2 ** ((tableValue(table, 'transpose', tick, 0) + tableValue(table, 'pitch', tick, 0)) / 12);
        if (table.duty) add(duty, time, tableValue(table, 'duty', tick, 0.5));
        if (waves) add(waves, time, tableValue(table, 'wave', tick, 0));
        if (pans) add(pans, time, tableValue(table, 'pan', tick, 0));
      }
      add(steps, time, ratio);
    }
    // The slides, as a sum of straight pieces: each piece is a list of [time, cents].
    const pieces = [];
    const slide = note.slide === null || note.slide === undefined ? part.slide : note.slide;
    if (slide) pieces.push([[t, 0], [t + Math.min(note.slideTime || part.slideTime || gate, end - t), slide * 100]]);
    if (note.bend) pieces.push(curvedPiece(t, t + Math.min(Math.max(part.glide, BEND_TIME), gate), -note.bend * 100, 0, 'settle'));
    if (note.steps && note.steps.length) {
      const list = [[t, 0]];
      let value = 0;
      for (const legato of note.steps) {
        const at = t + legato.at / scale;
        list.push([at, value]);
        value = legato.semitones * 100;
        list.push([at + Math.max(0.0005, legato.glide), value]);
      }
      pieces.push(list);
    }
    if (note.fall) pieces.push(curvedPiece(Math.max(t, t + gate - FALL_LEAD), end, 0, -note.fall * 100, 'drop'));
    const breaks = [...new Set([t, ...pieces.flat().map(([time]) => time)])].filter((time) => time >= t && time <= end).sort((a, b) => a - b);
    const valueOf = (list, time) => {
      if (time <= list[0][0]) return list[0][1];
      for (let i = 1; i < list.length; i++) {
        if (time <= list[i][0]) return list[i - 1][1] + ((list[i][1] - list[i - 1][1]) * (time - list[i - 1][0])) / Math.max(1e-9, list[i][0] - list[i - 1][0]);
      }
      return list[list.length - 1][1];
    };
    const bends = breaks.map((time, i) => [time, cents + pieces.reduce((sum, list) => sum + valueOf(list, time), 0), i > 0]);
    return { steps, bends, duty, waves, pans };
  }

  // ----------------------------------------------------------- engine

  /**
   * Return the curve of the safety clipper: straight up to CLIP_START_DB,
   * then a soft bend (tanh) that never goes past the ceiling.
   */
  function clipCurve() {
    const knee = dbToGain(CLIP_START_DB);
    const ceiling = dbToGain(STANDARD.ceiling - CLIP_MARGIN_DB);
    const curve = new Float32Array(CLIP_POINTS);
    for (let i = 0; i < CLIP_POINTS; i++) {
      const x = (i / (CLIP_POINTS - 1)) * 2 - 1;
      const size = Math.abs(x);
      const y = size <= knee ? size : knee + (ceiling - knee) * Math.tanh((size - knee) / (ceiling - knee));
      curve[i] = Math.sign(x) * y;
    }
    return curve;
  }

  /**
   * Make the mixer and the players on `context` (an AudioContext or an
   * OfflineAudioContext). `options`: limiter and highpass (false to leave
   * them out, for the meter), trace (a list that gets each song note),
   * random (the random numbers of `vary`; Math.random when absent).
   * It uses only the Web Audio calls that Chromium and Firefox both have.
   */
  function createEngine(context, options = {}) {
    const { limiter = true, highpass = true, trace = null, random = Math.random } = options;
    const { waves, noise } = makeWaves(context);

    /** Make a gain node at `value` and connect it to `to`. */
    function gainNode(value, to) {
      const node = context.createGain();
      node.gain.value = value;
      if (to) node.connect(to);
      return node;
    }

    // master -> high-pass -> limiter -> clipper -> out
    let tail = context.destination;
    if (limiter) {
      // The compressor is not a brick wall: a fast loud start goes past it.
      // A soft clipper after it keeps every sample at or below the ceiling.
      const clipper = context.createWaveShaper();
      clipper.curve = clipCurve();
      clipper.connect(tail);
      tail = clipper;
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = STANDARD.limiterThreshold;
      compressor.knee.value = LIMITER.knee;
      compressor.ratio.value = LIMITER.ratio;
      compressor.attack.value = LIMITER.attack;
      compressor.release.value = LIMITER.release;
      // WebAudio adds a make-up gain to a compressor: (full-range gain)^-0.6. Take it away.
      const fullRangeDb = STANDARD.limiterThreshold * (1 - 1 / LIMITER.ratio);
      const makeup = gainNode(dbToGain(0.6 * fullRangeDb), tail);
      compressor.connect(makeup);
      tail = compressor;
    }
    if (highpass) {
      for (const q of HIGHPASS_Q) {
        const filter = context.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = STANDARD.highpass;
        filter.Q.value = q;
        // Always two channels: the input changes from one to two channels when
        // a note with a pan starts, and a filter that changes its channel
        // count in the middle of the sound can click (Firefox warns of it).
        filter.channelCount = 2;
        filter.channelCountMode = 'explicit';
        filter.connect(tail);
        tail = filter;
      }
    }
    const master = gainNode(1, tail);
    // The effects bus gets quieter when many effects play together: with n
    // effects (more than CROWD_FREE) its gain is sqrt(CROWD_FREE / n), so the
    // sum stays near the level of CROWD_FREE effects.
    const effectsBus = gainNode(1, master);
    const duck = gainNode(1, master);
    const musicBus = gainNode(dbToGain(MUSIC_BUS_DB), duck);

    const playing = [];           // Effects that play: { effect, at, end, out, voices }.
    const lastStart = new Map();  // Effect name -> time of its last start.
    let duckUntil = 0;

    /**
     * Start one note of `part` at `hz` at time `t` for `gate` seconds into
     * `out`. `cents` moves the whole note. `note` is the expression of a song
     * note (volume, chord, table, kill, slide, bend, legato steps, fall,
     * vibrato); an effect part leaves it out. `scale` is the tempo scale of
     * the song (legato steps come later at a slower tempo; tables and kills
     * count in ticks and do not change). Return the voice: { source, lfo, start, end }.
     */
    function startVoice(part, hz, t, gate, cents, out, note = null, scale = 1) {
      const expression = note || { volume: 1, slide: null, slideTime: part.slideTime, chord: null, table: part.table, kill: null, bend: 0, fall: 0, vibrato: false, steps: null };
      const table = expression.table;
      const kill = expression.kill || (table && table.kill);
      const length = kill ? Math.min(gate, kill * TICK) : gate;
      const peak = Math.min(1, part.volume * expression.volume);
      // A note that falls fades while it falls.
      const shaped = expression.fall && part.release < FALL_RELEASE ? { ...part, release: FALL_RELEASE } : part;
      const { points, end } = volumePoints(t, length, shaped, peak, table);
      const plan = pitchPlan(t, length, end, cents, part, expression, scale);
      const vibrato = part.vibrato || (expression.vibrato ? NOTE_VIBRATO : null);
      // A table with a pan column moves this note between the speakers: one panner more for the note.
      let target = out;
      if (plan.pans) {
        const panner = context.createStereoPanner();
        applyPoints(panner.pan, plan.pans);
        panner.connect(out);
        target = panner;
      }
      if (part.synth) return startSynth(part, hz, t, end, points, plan, vibrato, target);

      let source;
      let pitch;
      let base;
      if (part.wave === 'noise') {
        source = context.createBufferSource();
        source.buffer = noise;
        source.loop = true;
        pitch = source.playbackRate;
        base = Math.min(1, hz / NOISE_FULL_HZ);
      } else {
        source = context.createOscillator();
        source.setPeriodicWave(plan.duty.length ? waves.saw : waves[part.wave]);
        pitch = source.frequency;
        base = hz;
      }
      const env = context.createGain();
      env.gain.value = 0;
      applyPoints(env.gain, points);
      for (const [time, ratio] of plan.steps) pitch.setValueAtTime(base * ratio, time);
      applyPoints(source.detune, plan.bends);
      if (plan.duty.length) {
        // A pulse of a changing width: the saw minus a copy of itself, later by width / frequency.
        const delay = context.createDelay(0.02);
        const minus = gainNode(-1, env);
        const times = [...new Set([...plan.steps.map(([time]) => time), ...plan.duty.map(([time]) => time)])].sort((a, b) => a - b);
        const cursorS = { i: 0 };
        const cursorD = { i: 0 };
        for (const time of times) {
          const ratio = pointValue(plan.steps, time, cursorS);
          const width = pointValue(plan.duty, time, cursorD);
          delay.delayTime.setValueAtTime(Math.min(0.019, width / (base * ratio)), time);
        }
        source.connect(delay).connect(minus);
      }
      let lfo = null;
      if (vibrato) {
        const from = t + part.vibratoDelay;
        if (from < end) {
          lfo = context.createOscillator();
          lfo.frequency.value = vibrato[1];
          const depth = context.createGain();
          depth.gain.setValueAtTime(0, from);
          depth.gain.linearRampToValueAtTime(vibrato[0] * 100, from + VIBRATO_RISE);
          lfo.connect(depth).connect(source.detune);
          lfo.start(from);
          lfo.stop(end);
        }
      }
      source.connect(env).connect(target);
      source.start(t);
      source.stop(end);
      source.onended = () => env.disconnect();
      return { source, lfo, start: t, end };
    }

    /**
     * Start one note of a synth instrument: the kit renders the note into
     * one buffer (its waves, its pitch path and its volume), so that the
     * note is one node however much it changes. The wave plays stepped (the
     * grit of the Game Boy) while 32 times the note is below 12 kHz; a
     * higher note plays smooth, so that its steps do not fold back as noise.
     */
    function startSynth(part, hz, t, end, points, plan, vibrato, out) {
      const rate = context.sampleRate;
      const length = Math.max(1, Math.ceil((end - t) * rate));
      const buffer = context.createBuffer(1, length, rate);
      const data = buffer.getChannelData(0);
      const { frames, smooth, time: sweepTime, loop } = part.synth;
      const stepped = !smooth && hz * SYNTH_SAMPLES < STEPPED_LIMIT;
      const last = frames.length - 1;
      const cursors = { volume: { i: 0 }, steps: { i: 0 }, bends: { i: 0 }, waves: { i: 0 } };
      let phase = 0;
      for (let i = 0; i < length; i++) {
        const time = t + i / rate;
        const since = i / rate;
        let cents = pointValue(plan.bends, time, cursors.bends);
        if (vibrato && since >= part.vibratoDelay) {
          const rise = Math.min(1, (since - part.vibratoDelay) / VIBRATO_RISE);
          cents += vibrato[0] * 100 * rise * Math.sin(2 * Math.PI * vibrato[1] * (since - part.vibratoDelay));
        }
        const f = hz * pointValue(plan.steps, time, cursors.steps) * 2 ** (cents / 1200);
        phase += f / rate;
        phase -= Math.floor(phase);
        let index;
        if (plan.waves) index = Math.min(last, pointValue(plan.waves, time, cursors.waves));
        else if (sweepTime <= 0 || last === 0) index = last;
        else {
          const x = since / sweepTime;
          index = Math.round(last * (loop === 'loop' ? x % 1 : loop === 'pingpong' ? 1 - Math.abs((x % 2) - 1) : Math.min(1, x)));
        }
        const frame = frames[index];
        const position = phase * SYNTH_SAMPLES;
        const k = Math.floor(position) % SYNTH_SAMPLES;
        const value = stepped ? frame[k] : frame[k] + (frame[(k + 1) % SYNTH_SAMPLES] - frame[k]) * (position - Math.floor(position));
        data[i] = value * pointValue(points, time, cursors.volume);
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(out);
      source.start(t);
      return { source, lfo: null, start: t, end };
    }

    /** Stop a voice at time `t`. */
    function stopVoice(voice, t) {
      if (voice.end <= t) return;
      voice.source.stop(Math.max(t, voice.start));
      if (voice.lfo) voice.lfo.stop(Math.max(t, voice.start));
      voice.end = t;
    }

    /**
     * Lower the music by `db` from `at` to `until`, then let it come back.
     * Each change is a setTargetAtTime curve, which starts from the value of
     * the moment: so cancelScheduledValues() is enough to change course
     * without a click (no cancelAndHoldAtTime, which Firefox does not have).
     */
    function duckMusic(at, until, db) {
      const param = duck.gain;
      param.cancelScheduledValues(at);
      param.setTargetAtTime(dbToGain(-db), at, DUCK_DOWN_TIME);
      duckUntil = Math.max(duckUntil, until);
      param.setTargetAtTime(1, duckUntil, DUCK_UP_TIME);
    }

    /** Return the gain of the effects bus while `count` effects play. */
    function crowdGain(count) {
      return Math.min(1, Math.sqrt(CROWD_FREE / Math.max(1, count)));
    }

    /**
     * Set the gain of the effects bus from `at` on, for the number of
     * effects that play at each moment (each effect's end is known).
     * Texture effects (priority 0) are quiet and do not count.
     */
    function setCrowd(at) {
      const param = effectsBus.gain;
      param.cancelScheduledValues(at);
      const ends = playing.filter((item) => item.effect.priority > 0).map((item) => item.end).sort((a, b) => a - b);
      param.setTargetAtTime(crowdGain(ends.length), at, CROWD_DOWN_TIME);
      ends.forEach((end, i) => param.setTargetAtTime(crowdGain(ends.length - i - 1), end, CROWD_UP_TIME));
    }

    /** Fade an effect out at `at` and remove it from the list of effects that play. */
    function stealEffect(index, at) {
      const victim = playing[index];
      victim.out.gain.setTargetAtTime(0, at, STEAL_FADE / 3);
      for (const voice of victim.voices) stopVoice(voice, at + STEAL_FADE);
      playing.splice(index, 1);
    }

    /**
     * Play `effect` (from the library) at time `at`. `options`: pitch (in
     * semitones), pan (-1 left to 1 right). Return false when the rules of
     * the mix leave it out: too soon after the same effect, or all voices
     * busy with effects of higher priority.
     */
    function playEffect(effect, at, options = {}) {
      const { pitch = 0, pan = 0 } = options;
      for (let i = playing.length - 1; i >= 0; i--) if (playing[i].end <= at) playing.splice(i, 1);
      const last = lastStart.get(effect.name);
      if (last !== undefined && Math.abs(at - last) < effect.gap) return false;

      let copies = 0;
      let oldestCopy = -1;
      for (let i = 0; i < playing.length; i++) {
        if (playing[i].effect !== effect) continue;
        copies += 1;
        if (oldestCopy < 0) oldestCopy = i;
      }
      if (copies >= effect.limit) stealEffect(oldestCopy, at);
      else if (playing.length >= STANDARD.effects.maxPlaying) {
        let victim = 0;
        for (let i = 1; i < playing.length; i++) if (playing[i].effect.priority < playing[victim].effect.priority) victim = i;
        if (playing[victim].effect.priority > effect.priority) return false;
        stealEffect(victim, at);
      }

      const out = gainNode(effect.gain, null);
      if (pan) {
        const panner = context.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        out.connect(panner).connect(effectsBus);
      } else {
        out.connect(effectsBus);
      }
      const cents = pitch * 100 + (effect.vary ? (random() * 2 - 1) * effect.vary * 100 : 0);
      const voices = effect.parts.map((part) => startVoice(part, part.frequency, at + part.at, part.length, cents, out));
      playing.push({ effect, at, end: at + effect.duration, out, voices });
      setCrowd(at);
      lastStart.set(effect.name, at);
      if (effect.duck) duckMusic(at, at + effect.duration, effect.duck);
      return true;
    }

    /**
     * Start `song` at time `at` at tempo `scale` with the channels of layer
     * `intensity` and below audible. `solo` (a channel name) plays only that
     * channel. Return the player: the song's timeline with its outputs. A
     * channel has one gain (its layer), and a panner when it has a pan, and
     * one more gain when it has a pump.
     */
    function startSong(song, at, intensity, solo = null, scale = 1) {
      const player = createTimeline(song, at, scale);
      player.level = dbToGain(song.trim);
      player.out = gainNode(player.level, musicBus);
      player.audible = song.channels.map((channel) => (solo ? channel.name === solo : channel.layer <= intensity));
      player.pumps = song.channels.map(() => null);
      player.gains = song.channels.map((channel, c) => {
        let to = player.out;
        if (channel.pan) {
          const panner = context.createStereoPanner();
          panner.pan.value = channel.pan;
          panner.connect(to);
          to = panner;
        }
        if (channel.pump) {
          const node = gainNode(1, to);
          player.pumps[c] = { node, ...channel.pump, source: song.channels.findIndex((other) => other.name === channel.pump.by) };
          to = node;
        }
        return gainNode(player.audible[c] ? 1 : 0, to);
      });
      player.chokes = song.channels.map((channel) => (channel.choke
        ? { ...channel.choke, source: song.channels.findIndex((other) => other.name === channel.choke.by) } : null));
      player.voices = [];
      player.channelVoices = song.channels.map(() => []);   // The voices of each channel that may still sound.
      return player;
    }

    /** Lower a pumped channel while a note of its source channel sounds: down at `t`, held, then back. */
    function pumpAt(pump, t) {
      const param = pump.node.gain;
      param.cancelScheduledValues(t);
      param.setTargetAtTime(1 - pump.depth, t, 0.001);
      const up = t + Math.max(pump.hold, 0.004);
      if (pump.release > 0) param.setTargetAtTime(1, up, pump.release / 4);
      else param.setValueAtTime(1, up);
    }

    /** Put the notes of the song player `player` on the clock up to time `until`. */
    function scheduleSong(player, until) {
      const { song } = player;
      const { events, channels } = song;
      // Forget the voices that have stopped.
      const alive = (list) => {
        let keep = 0;
        for (let i = 0; i < list.length; i++) if (list[i].end > until - LOOKAHEAD) list[keep++] = list[i];
        list.length = keep;
      };
      alive(player.voices);
      player.channelVoices.forEach(alive);
      const scale = player.scale;
      advanceTimeline(player, until, (t, position) => {
        const cuts = [];        // [channel, time]: a choke cuts the notes of a channel at this time.
        for (let c = 0; c < channels.length; c++) {
          const list = events[c][position];
          if (!list) continue;
          for (const event of list) {
            const time = t + event.offset / player.scale;
            const gate = event.gate / player.scale;
            const fromThis = (rule) => rule && rule.source === c && (!rule.instrument || rule.instrument === event.part.name);
            for (const pump of player.pumps) if (fromThis(pump)) pumpAt(pump, time);
            player.chokes.forEach((choke, other) => { if (fromThis(choke)) cuts.push([other, time]); });
            if (!player.audible[c]) continue;
            const voice = startVoice(event.part, event.frequency, time, gate, 0, player.gains[c], event, player.scale);
            player.voices.push(voice);
            player.channelVoices[c].push(voice);
            const other = event.part.with;
            if (other) {
              const layer = startVoice(other, other.frequency || event.frequency, time, gate, 0, player.gains[c],
                { ...event, part: other, table: other.table, chord: null, steps: [] }, player.scale);
              player.voices.push(layer);
              player.channelVoices[c].push(layer);
            }
            if (trace) {
              trace.push({ time, expected: player.start + (rowClock(song, player.rowCount) + event.offset) / scale,
                channel: channels[c].name, frequency: event.frequency, get end() { return voice.end; } });
            }
          }
        }
        // A choke is a hard gate: the cut note stops at once; the next note of the channel starts fresh.
        for (const [c, time] of cuts) {
          for (const voice of player.channelVoices[c]) if (voice.start <= time && voice.end > time) stopVoice(voice, time);
        }
      });
    }

    /**
     * Fade the song player out from `at` over `fade` seconds, then stop it.
     * Nothing else changes the song's gain, so its value at `at` is known:
     * hold it there and ramp to 0.
     */
    function stopSong(player, at, fade) {
      if (player.stopAt <= at) return;
      const param = player.out.gain;
      param.cancelScheduledValues(at);
      param.setValueAtTime(player.level, at);
      param.linearRampToValueAtTime(0, at + Math.max(fade, ATTACK_MIN));
      player.stopAt = Math.min(player.stopAt, at + fade);
      for (const voice of player.voices) stopVoice(voice, at + Math.max(fade, ATTACK_MIN));
    }

    /** Make the channels of layer `intensity` and below audible from `at`, the others silent. */
    function setIntensity(player, at, intensity) {
      player.song.channels.forEach((channel, c) => {
        const on = channel.layer <= intensity;
        if (on === player.audible[c]) return;
        player.audible[c] = on;
        player.gains[c].gain.setTargetAtTime(on ? 1 : 0, at, LAYER_TIME);
      });
    }

    return { context, playEffect, startSong, scheduleSong, stopSong, setIntensity };
  }

  // ----------------------------------------------------------- the page's audio

  let engine = null;
  let broken = false;           // A sound call failed: the page has no sound from now on.
  let clockOffset = 0;          // Added to the page clock when there is no audio clock.
  let lastAudioTime = 0;
  let timer = 0;
  let current = null;           // The timeline of the song that plays now (a player when there is audio), or null.
  const fading = [];            // Song players that fade out.
  let intensity = 0;
  const hasPage = typeof globalThis.performance !== 'undefined';

  /**
   * Run `action` and return its result. When it throws, turn the sound of
   * the page off and log the error once: a sound failure never stops a game.
   * After a failure the song clock goes on without sound, as in a demo.
   */
  function safe(action, fallback) {
    try {
      return action();
    } catch (error) {
      turnOff(error);
      return fallback;
    }
  }

  /** Turn the sound of the page off after an error; the song clock goes on on the page clock. */
  function turnOff(error) {
    if (broken) return;
    const audioTime = lastAudioTime;
    broken = true;
    clockOffset = audioTime - pageSeconds();
    if (timer) clearInterval(timer);
    timer = 0;
    fading.length = 0;
    if (engine) {
      try { engine.context.close(); } catch { /* The context is gone already. */ }
    }
    engine = null;
    console.error('Kit: the sound failed and is off for this page; the game goes on.', error);
  }

  /** Return the seconds of the page clock. */
  function pageSeconds() {
    return hasPage ? performance.now() / 1000 : 0;
  }

  /** Return the engine of the page, made on first use; null in a demo, without WebAudio, or after a failure. */
  function ready() {
    if (attract || broken) return null;
    if (!engine) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) return null;
      try {
        engine = createEngine(new Context({ latencyHint: 'interactive' }));
      } catch (error) {
        turnOff(error);
      }
    }
    return engine;
  }

  /**
   * Return the time of the song clock: the audio clock when the page has
   * audio, else the page clock (a demo, or after a failure), so that the
   * beat goes on without sound.
   */
  function now() {
    if (engine && !broken) {
      lastAudioTime = engine.context.currentTime;
      return lastAudioTime;
    }
    return pageSeconds() + clockOffset;
  }

  /** Return the timeline that plays now, or null; a song that played once and ended is no longer current. */
  function live() {
    if (current && current.done && now() >= current.endTime) current = null;
    return current;
  }

  /** Put the notes of the songs on the clock; stop the timer when no song plays. */
  function tick() {
    safe(() => {
      const until = now() + LOOKAHEAD;
      if (current && !current.done) engine.scheduleSong(current, until);
      let keep = 0;
      for (const player of fading) {
        engine.scheduleSong(player, until);
        if (!player.done) fading[keep++] = player;
      }
      fading.length = keep;
      if ((!current || current.done) && fading.length === 0) {
        clearInterval(timer);
        timer = 0;
      }
    });
  }

  /** Return the effect or song `name` of the library; throw a clear error when it is not there. */
  function find(kind, name) {
    const item = library[kind][name];
    if (!item) throw new Error(`Kit: no ${kind === 'songs' ? 'song' : 'effect'} '${name}'. Define it in sound.js with Kit.sound.define().`);
    return item;
  }

  /**
   * Let the audio start. A browser starts audio only after an input, so the
   * kit calls this on each key or button press.
   */
  function unlock() {
    safe(() => {
      const e = ready();
      if (e && e.context.state === 'suspended') e.context.resume().catch(() => {});
    });
  }

  /** Return the clock time of the next whole multiple of `beats` beats of the song that plays, or `time` when none plays. */
  function quantized(time, beats) {
    const timeline = beats ? live() : null;
    if (!timeline) return time;
    if (!engine) advanceTimeline(timeline, time, null);
    return Math.max(time, nextBeatTime(timeline, time, beats));
  }

  /**
   * Play the effect `name`. `options`: pitch (semitones up, for example one
   * step for each player), pan (-1 is left, 1 is right), quantize (beats:
   * start on the next whole multiple of this many beats of the song that
   * plays, for example 1 for the next beat). While the browser holds the
   * audio (before the first input on a computer) the effect is left out, so
   * that effects do not pile up and play together.
   */
  function play(name, options = {}) {
    const effect = find('effects', name);
    safe(() => {
      const e = ready();
      if (!e || e.context.state !== 'running') return;
      e.playEffect(effect, quantized(now(), options.quantize), options);
    });
  }

  /**
   * Render sound offline, for the meter and the tests, and return a promise
   * of the AudioBuffer (2 channels). `options`: seconds, song (a name),
   * intensity, tempo (a scale), solo (a channel name), effects (a list of
   * { name, at, pitch, pan }), limiter, highpass (false to leave out), trace
   * (a list for the song notes), seed (of the random numbers of `vary`;
   * the same seed gives the same samples), sampleRate.
   */
  function render(options) {
    const { seconds, song, intensity: level = 0, tempo = 1, solo = null, effects = [], seed = RENDER_SEED, sampleRate = STANDARD.sampleRate } = options;
    const context = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
    const e = createEngine(context, { ...options, random: seededRandom(seed) });
    if (song) e.scheduleSong(e.startSong(find('songs', song), 0, level, solo, tempo), seconds);
    [...effects].sort((a, b) => a.at - b.at)
      .forEach((item) => e.playEffect(find('effects', item.name), item.at, item));
    return context.startRendering();
  }

  Kit.sound = {
    STANDARD,
    UNIT_LOUDNESS,
    define,
    play,
    unlock,
    render,
    noteFrequency,
    /** The songs and effects that are defined, after the checks: { effects, songs }. */
    library,
    /** The part of each chip wave's energy that is in its fundamental (pulse12 0.27, ..., triangle 0.99). */
    WAVE_SHARES,
    /** Seconds of one tick of sound design: tables and kills count in it. */
    TICK,
    /** True after a sound call failed: the page has no sound, and the games go on. */
    get off() {
      return broken;
    },
  };

  Kit.music = {
    /**
     * Play the song `name` from its start. The song that plays fades out
     * over `options.fade` seconds. A song that already plays goes on.
     * `options.quantize` (beats): start on the next whole multiple of this
     * many beats of the song that plays, and stop that song there; without
     * it the song starts at once. A new song plays at tempo 1. In a demo the
     * song is silent, but its clock (Kit.music.beat) runs.
     */
    play(name, options = {}) {
      const song = find('songs', name);
      safe(() => {
        const old = live();
        if (old && old.song === song) return;
        const e = ready();
        const at = Math.max(now() + START_DELAY, quantized(now(), options.quantize));
        const fade = options.fade === undefined ? SWITCH_FADE : options.fade;
        if (!e) {
          current = createTimeline(song, at);
          return;
        }
        if (old) {
          e.stopSong(old, options.quantize ? at : now(), fade);
          fading.push(old);
        }
        current = e.startSong(song, at, intensity);
        tick();
        if (!timer && !broken) timer = setInterval(tick, TICK_MS);
      });
    },
    /** Fade the song out over `fade` seconds and stop it. */
    stop(fade = STOP_FADE) {
      safe(() => {
        const old = live();
        current = null;
        if (!old || !engine) return;
        engine.stopSong(old, now(), fade);
        fading.push(old);
      });
    },
    /**
     * Set the intensity: the channels with `layer` at or below it play.
     * 0 is the start; a game sets 1 for its last seconds, for example. It
     * stays for the next songs.
     */
    intensity(level) {
      intensity = level;
      safe(() => {
        const timeline = live();
        if (engine && timeline && timeline.gains) engine.setIntensity(timeline, now(), level);
      });
    },
    /**
     * Set the tempo of the song that plays: `scale` times its own tempo
     * (0.5 to 2). The rows that are already on the clock (the look-ahead,
     * 150 ms) keep their time; the next rows come at the new tempo.
     */
    tempo(scale) {
      const value = Math.min(TEMPO_RANGE[1], Math.max(TEMPO_RANGE[0], scale));
      safe(() => {
        const timeline = live();
        if (!timeline) return;
        if (!engine) advanceTimeline(timeline, now(), null);
        timeline.scale = value;
      });
    },
    /**
     * The position of the song that plays, in beats from its first row, on
     * the clock that the kit schedules the notes on (the audio clock). It is
     * below 0 before the song starts, it does not go back at the loop, and
     * it is null when no song plays. An effect that a game plays when the
     * beat passes a whole number is late by one step at most; with
     * `quantize` it is exact.
     */
    get beat() {
      return safe(() => {
        const timeline = live();
        if (!timeline) return null;
        const time = now();
        if (!engine) advanceTimeline(timeline, time, null);
        return beatAt(timeline, time);
      }, null);
    },
    /** The name of the song that plays, or null. */
    get playing() {
      return safe(() => {
        const timeline = live();
        return timeline ? timeline.song.name : null;
      }, null);
    },
  };

  // ----------------------------------------------------------- kit defaults

  // The effects of the parts that all games share. A game can replace one
  // with its own definition of the same name.
  define({
    effects: {
      // A player joins in the lobby. Play with { pitch: 2 * player index }.
      join: { level: 'ui', parts: [
        { wave: 'pulse25', note: 'E5', length: 0.05 },
        { wave: 'pulse25', note: 'A5', length: 0.08, decay: 0.08, sustain: 0 },
      ] },
      // A press on the end screen that goes back to the ready screen.
      select: { level: 'ui', parts: [
        { wave: 'pulse25', note: 'G5', length: 0.05 },
        { wave: 'pulse25', note: 'C6', length: 0.08, decay: 0.08, sustain: 0 },
      ] },
      // One second of a countdown.
      count: { level: 'ui', trim: 4, wave: 'pulse50', note: 'A5', length: 0.08, decay: 0.08, sustain: 0.3 },
      // The round starts.
      go: { level: 'reward', trim: -1, parts: [
        { wave: 'pulse25', note: 'C5', length: 0.06 },
        { wave: 'pulse25', note: 'E5', length: 0.06 },
        { wave: 'pulse25', note: 'G5', length: 0.06 },
        { wave: 'pulse25', note: 'C6', length: 0.22, decay: 0.22, sustain: 0.2, vibrato: [0.2, 7] },
      ] },
      // One second of the last seconds of a round.
      warn: { level: 'ui', trim: 5.5, wave: 'pulse12', note: 'E6', length: 0.04, decay: 0.04, sustain: 0.2 },
      // The round is over and a player won.
      win: { level: 'big', trim: -4.5, parts: [
        { wave: 'pulse25', note: 'C5', length: 0.1 },
        { wave: 'pulse25', note: 'E5', length: 0.1 },
        { wave: 'pulse25', note: 'G5', length: 0.1 },
        { wave: 'pulse25', note: 'C6', length: 0.1 },
        { wave: 'pulse25', note: 'G5', length: 0.1 },
        { wave: 'pulse25', note: 'C6', length: 0.4, decay: 0.4, sustain: 0.3, vibrato: [0.2, 6], vibratoDelay: 0.1 },
        { wave: 'triangle', note: 'C4', at: 0, length: 0.4 },
        { wave: 'triangle', note: 'G3', length: 0.1 },
        { wave: 'triangle', note: 'C4', length: 0.4, decay: 0.4, sustain: 0.3 },
      ] },
    },
  });
})();
