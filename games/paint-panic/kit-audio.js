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
    lowestNote: 'A2',           // No tone goes below this note (110 Hz).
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
    // dB that the music goes down while the effect plays.
    classes: Object.freeze({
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
  const RELEASE_MIN = 0.005;
  const DEFAULT_RELEASE = 0.02;
  const ARP_HZ = 30;            // Arpeggio notes per second: one every two frames of 60 Hz.
  const VIBRATO_RISE = 0.1;     // s: the vibrato grows to its depth in this time.
  const NOISE_FULL_HZ = 4186.01;  // C8: noise at this note or higher is full-band white noise.
  const NOISE_STEPS = 32767;    // The period of the long noise sequence.
  const LOOKAHEAD = 0.15;       // s: the scheduler puts notes this far ahead on the clock.
  const TICK_MS = 25;           // How often the scheduler runs.
  const START_DELAY = 0.05;     // s: a song starts this long after play(), inside the look-ahead.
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

  // ----------------------------------------------------------- definitions

  const PART_KEYS = ['wave', 'note', 'volume', 'attack', 'decay', 'sustain', 'release',
    'slide', 'slideTime', 'arp', 'arpRate', 'vibrato', 'vibratoDelay'];
  const EFFECT_PART_KEYS = [...PART_KEYS, 'at', 'length'];
  const EFFECT_KEYS = ['level', 'priority', 'limit', 'vary', 'trim', 'gap', 'parts', ...EFFECT_PART_KEYS];
  const SONG_KEYS = ['tempo', 'rows', 'trim', 'instruments', 'channels', 'patterns', 'order', 'loop'];
  const CHANNEL_KEYS = ['instrument', 'role', 'layer'];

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

  /** Return the frequency of a note name or a number of Hz; throw when it is neither. */
  function frequency(where, value) {
    const hz = typeof value === 'number' ? value : noteFrequency(value);
    if (!(hz > 0 && hz < 20000)) fail(where, `'${value}' is not a note like 'A4' or a frequency in Hz`);
    return hz;
  }

  /**
   * Check one sound part (an instrument, or a part of an effect) and return it
   * with all defaults filled. `keys` are the fields it may have.
   */
  function parsePart(where, data, keys) {
    checkKeys(where, data, keys);
    if (!WAVES.includes(data.wave)) fail(where, `wave must be one of ${WAVES.join(', ')}`);
    const decay = number(`${where}.decay`, data.decay, 0, 0, 10);
    const sustain = number(`${where}.sustain`, data.sustain, 1, 0, 1);
    if (sustain < 1 && decay === 0) fail(where, 'sustain below 1 needs a decay time');
    const arp = data.arp === undefined ? null : data.arp;
    if (arp !== null && !(Array.isArray(arp) && arp.length > 0 && arp.every((n) => Number.isInteger(n) && Math.abs(n) <= 24))) {
      fail(`${where}.arp`, 'must be a list of semitones, for example [0, 4, 7]');
    }
    const vibrato = data.vibrato === undefined ? null : data.vibrato;
    if (vibrato !== null && !(Array.isArray(vibrato) && vibrato.length === 2
      && vibrato[0] > 0 && vibrato[0] <= 1 && vibrato[1] > 0 && vibrato[1] <= 12)) {
      fail(`${where}.vibrato`, 'must be [depth in semitones (up to 1), rate in Hz (up to 12)]');
    }
    return {
      wave: data.wave,
      frequency: data.note === undefined ? 0 : frequency(`${where}.note`, data.note),
      volume: number(`${where}.volume`, data.volume, 1, 0, 1),
      attack: Math.max(ATTACK_MIN, number(`${where}.attack`, data.attack, ATTACK_MIN, 0, 10)),
      decay,
      sustain,
      release: Math.max(RELEASE_MIN, number(`${where}.release`, data.release, DEFAULT_RELEASE, 0, 10)),
      slide: number(`${where}.slide`, data.slide, 0, -48, 48),
      slideTime: number(`${where}.slideTime`, data.slideTime, 0, 0, 10),
      arp: arp && arp.map((semitones) => 2 ** (semitones / 12)),
      arpLow: arp ? Math.min(...arp) : 0,
      arpRate: number(`${where}.arpRate`, data.arpRate, ARP_HZ, 1, 60),
      vibrato,
      vibratoDelay: number(`${where}.vibratoDelay`, data.vibratoDelay, 0, 0, 10),
    };
  }

  /** Throw when `part` played at `hz` (with its slide and arpeggio) goes below the lowest note. */
  function checkRange(where, part, hz, slideSemitones = part.slide) {
    if (part.wave === 'noise') return;
    const lowest = hz * 2 ** ((Math.min(0, slideSemitones) + Math.min(0, part.arpLow)) / 12);
    if (lowest < LOWEST_HZ * 0.999) {
      fail(where, `goes down to ${lowest.toFixed(0)} Hz; small speakers do not play below ${STANDARD.lowestNote} (${LOWEST_HZ} Hz)`);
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

  /**
   * Read one row token of a pattern. Return null for '.', 'off' for '-', or
   * { part, frequency, slide } for a note or a drum.
   */
  function parseToken(where, token, instruments, channel) {
    if (token === '.') return null;
    if (token === '-') return 'off';
    if (instruments[token]) {
      const part = instruments[token];
      if (!part.frequency) fail(where, `instrument '${token}' has no note, so it needs one: 'C4:${token}'`);
      return { part, frequency: part.frequency, slide: null };
    }
    const match = /^([A-G][#b]?\d)(?:>([A-G][#b]?\d))?(?::(\w+))?$/.exec(token);
    if (!match) fail(where, `'${token}' is not a note ('C4', 'C4>E4', 'C4:lead'), an instrument, '.' or '-'`);
    const name = match[3] || channel.instrument;
    if (!name) fail(where, `'${token}' has no instrument and the channel has none`);
    const part = instruments[name];
    if (!part) fail(where, `instrument '${name}' is not in the song`);
    const hz = noteFrequency(match[1]);
    const slide = match[2] ? 12 * Math.log2(noteFrequency(match[2]) / hz) : null;
    checkRange(where, part, hz, slide === null ? part.slide : slide);
    return { part, frequency: hz, slide };
  }

  /** Check one song and return it flattened: one list of events for each channel. */
  function parseSong(name, data) {
    const where = `songs.${name}`;
    checkKeys(where, data, SONG_KEYS);
    const tempo = number(`${where}.tempo`, data.tempo, NaN, 40, 300);
    if (Number.isNaN(tempo)) fail(where, 'needs a tempo in beats per minute');
    const rows = number(`${where}.rows`, data.rows, 4, 1, 8);
    const rowSeconds = 60 / tempo / rows;

    checkKeys(`${where}.instruments`, data.instruments);
    const instruments = {};
    for (const [key, part] of Object.entries(data.instruments)) {
      if (NOTE.test(key) || !/^\w+$/.test(key)) fail(`${where}.instruments.${key}`, 'an instrument name is a word that is not a note');
      instruments[key] = parsePart(`${where}.instruments.${key}`, part, PART_KEYS);
    }

    const channelData = data.channels;
    checkKeys(`${where}.channels`, channelData);
    const channels = Object.entries(channelData).map(([key, channel]) => {
      const at = `${where}.channels.${key}`;
      checkKeys(at, channel, CHANNEL_KEYS);
      if (!ROLES.includes(channel.role)) fail(`${at}.role`, `must be one of ${ROLES.join(', ')}`);
      if (channel.instrument !== undefined && !instruments[channel.instrument]) fail(`${at}.instrument`, `'${channel.instrument}' is not in the song`);
      return { name: key, role: channel.role, instrument: channel.instrument, layer: number(`${at}.layer`, channel.layer, 0, 0, 3) };
    });
    if (channels.length === 0 || channels.length > STANDARD.maxChannels) fail(`${where}.channels`, `must have 1 to ${STANDARD.maxChannels} channels`);

    const order = data.order;
    if (!Array.isArray(order) || order.length === 0) fail(`${where}.order`, 'must be a list of pattern names');
    const patterns = {};
    checkKeys(`${where}.patterns`, data.patterns);
    for (const [key, pattern] of Object.entries(data.patterns)) {
      checkKeys(`${where}.patterns.${key}`, pattern, channels.map((channel) => channel.name));
      let length = 0;
      const tokens = {};
      for (const [channelName, text] of Object.entries(pattern)) {
        if (typeof text !== 'string') fail(`${where}.patterns.${key}.${channelName}`, 'must be a string of rows');
        tokens[channelName] = text.split(/\s+/).filter((token) => token && token !== '|');
        if (length && tokens[channelName].length !== length) {
          fail(`${where}.patterns.${key}`, `all channels must have the same number of rows (${length} and ${tokens[channelName].length})`);
        }
        length = tokens[channelName].length;
      }
      if (!length) fail(`${where}.patterns.${key}`, 'has no rows');
      patterns[key] = { length, tokens };
    }
    for (const key of order) if (!patterns[key]) fail(`${where}.order`, `pattern '${key}' is not in patterns`);
    const loopIndex = data.loop === undefined ? 0 : data.loop;
    if (loopIndex !== null && !(Number.isInteger(loopIndex) && loopIndex >= 0 && loopIndex < order.length)) {
      fail(`${where}.loop`, 'must be an index in the order list, or null to play the song once');
    }

    // Flatten the order list into one row list.
    const length = order.reduce((sum, key) => sum + patterns[key].length, 0);
    const loopRow = loopIndex === null ? null
      : order.slice(0, loopIndex).reduce((sum, key) => sum + patterns[key].length, 0);
    const events = channels.map(() => new Array(length).fill(null));
    const marks = channels.map(() => []);   // Rows where a note starts or stops, for the gates.
    let row = 0;
    for (const key of order) {
      const pattern = patterns[key];
      channels.forEach((channel, c) => {
        const list = pattern.tokens[channel.name];
        if (!list) return;    // A channel that is not in a pattern does nothing in it.
        list.forEach((token, i) => {
          const event = parseToken(`${where}.patterns.${key}.${channel.name}[${i}]`, token, instruments, channel);
          if (event === null) return;
          marks[c].push(row + i);
          if (event !== 'off') events[c][row + i] = event;
        });
      });
      row += pattern.length;
    }
    // A note sounds until the next note or '-' in its channel, across the loop.
    channels.forEach((channel, c) => {
      const list = marks[c];
      list.forEach((start, i) => {
        const event = events[c][start];
        if (!event) return;
        let gate;
        if (i + 1 < list.length) gate = list[i + 1] - start;
        else if (loopRow === null) gate = length - start;
        else {
          const first = list.find((mark) => mark >= loopRow);
          gate = length - start + (first === undefined ? length - loopRow : first - loopRow);
          if (first === start) gate = length - loopRow;
        }
        event.gate = gate;
      });
    });
    return {
      name,
      rowSeconds,
      trim: number(`${where}.trim`, data.trim, 0, -TRIM_LIMIT_DB, TRIM_LIMIT_DB),
      channels,
      events,
      length,
      loopRow,
      /** Seconds of one pass: the intro and the loop once. */
      seconds: length * rowSeconds,
      /** Seconds of the part that repeats, or 0 for a song that plays once. */
      loopSeconds: loopRow === null ? 0 : (length - loopRow) * rowSeconds,
      tail: Math.max(...Object.values(instruments).map((part) => part.release)),
    };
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
    const triangle = [];
    for (let i = 15; i >= 0; i--) triangle.push(i);
    for (let i = 0; i <= 15; i++) triangle.push(i);
    const period = shortPeriod();
    const waves = {
      pulse12: stepWave(context, [1, 0, 0, 0, 0, 0, 0, 0]),
      pulse25: stepWave(context, [1, 1, 0, 0, 0, 0, 0, 0]),
      pulse50: stepWave(context, [1, 1, 1, 1, 0, 0, 0, 0]),
      triangle: stepWave(context, triangle),
      metal: stepWave(context, noiseBits(6, 100 + period).slice(100)),
    };
    const bits = noiseBits(1, NOISE_STEPS);
    const buffer = context.createBuffer(1, NOISE_STEPS, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < NOISE_STEPS; i++) data[i] = bits[i] ? WAVE_RMS : -WAVE_RMS;
    return { waves, noise: buffer };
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
   * them out, for the meter), trace (a list that gets each song note).
   */
  function createEngine(context, options = {}) {
    const { limiter = true, highpass = true, trace = null } = options;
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
     * Shape the volume of one note on `param`: attack, decay to sustain, hold
     * to the end of the gate, release. Return the time the note is silent.
     */
    function envelope(param, t, gate, part, peak) {
      const { attack, decay, sustain, release } = part;
      param.setValueAtTime(0, t);
      if (gate <= attack) {
        param.linearRampToValueAtTime(peak * (gate / attack), t + gate);
        param.linearRampToValueAtTime(0, t + gate + release);
        return t + gate + release;
      }
      param.linearRampToValueAtTime(peak, t + attack);
      let level = peak;
      if (decay > 0) {
        if (gate <= attack + decay) {
          const value = peak + (sustain * peak - peak) * ((gate - attack) / decay);
          param.linearRampToValueAtTime(value, t + gate);
          param.linearRampToValueAtTime(0, t + gate + release);
          return t + gate + release;
        }
        level = sustain * peak;
        param.linearRampToValueAtTime(level, t + attack + decay);
        if (level === 0) return t + attack + decay;
      }
      param.setValueAtTime(level, t + gate);
      param.linearRampToValueAtTime(0, t + gate + release);
      return t + gate + release;
    }

    /**
     * Start one note of `part` at `hz` at time `t` for `gate` seconds into
     * `out`. `cents` moves the whole note; `slide` (semitones) and
     * `slideTime` replace the part's own slide when given.
     * Return the voice: { source, lfo, end }.
     */
    function startVoice(part, hz, t, gate, cents, out, slide, slideTime) {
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
        source.setPeriodicWave(waves[part.wave]);
        pitch = source.frequency;
        base = hz;
      }
      const env = context.createGain();
      const end = envelope(env.gain, t, gate, part, part.volume);
      pitch.setValueAtTime(part.arp ? base * part.arp[0] : base, t);
      const slideBy = slide === undefined || slide === null ? part.slide : slide;
      source.detune.setValueAtTime(cents, t);
      if (slideBy) {
        const time = slideTime || part.slideTime || gate;
        source.detune.linearRampToValueAtTime(cents + slideBy * 100, t + Math.min(time, end - t));
      }
      if (part.arp) {
        const steps = Math.ceil((end - t) * part.arpRate);
        for (let k = 1; k < steps; k++) pitch.setValueAtTime(base * part.arp[k % part.arp.length], t + k / part.arpRate);
      }
      let lfo = null;
      if (part.vibrato) {
        const from = t + part.vibratoDelay;
        if (from < end) {
          lfo = context.createOscillator();
          lfo.frequency.value = part.vibrato[1];
          const depth = context.createGain();
          depth.gain.setValueAtTime(0, from);
          depth.gain.linearRampToValueAtTime(part.vibrato[0] * 100, from + VIBRATO_RISE);
          lfo.connect(depth).connect(source.detune);
          lfo.start(from);
          lfo.stop(end);
        }
      }
      source.connect(env).connect(out);
      source.start(t);
      source.stop(end);
      source.onended = () => env.disconnect();
      return { source, lfo, end };
    }

    /** Stop a voice at time `t`. */
    function stopVoice(voice, t) {
      if (voice.end <= t) return;
      voice.source.stop(t);
      if (voice.lfo) voice.lfo.stop(t);
      voice.end = t;
    }

    /** Lower the music by `db` from `at` to `until`, then let it come back. */
    function duckMusic(at, until, db) {
      const param = duck.gain;
      param.cancelAndHoldAtTime(at);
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
     */
    function setCrowd(at) {
      const param = effectsBus.gain;
      param.cancelScheduledValues(at);
      const ends = playing.map((item) => item.end).sort((a, b) => a - b);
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
      if (last !== undefined && at - last < effect.gap) return false;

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
      const cents = pitch * 100 + (effect.vary ? (Math.random() * 2 - 1) * effect.vary * 100 : 0);
      const voices = effect.parts.map((part) => startVoice(part, part.frequency, at + part.at, part.length, cents, out));
      playing.push({ effect, at, end: at + effect.duration, out, voices });
      setCrowd(at);
      lastStart.set(effect.name, at);
      if (effect.duck) duckMusic(at, at + effect.duration, effect.duck);
      return true;
    }

    /**
     * Start `song` at time `at` with the channels of layer `intensity` and
     * below audible. `solo` (a channel name) plays only that channel.
     * Return the player of the song.
     */
    function startSong(song, at, intensity, solo = null) {
      const out = gainNode(dbToGain(song.trim), musicBus);
      const audible = song.channels.map((channel) => (solo ? channel.name === solo : channel.layer <= intensity));
      const gains = song.channels.map((channel, c) => gainNode(audible[c] ? 1 : 0, out));
      return { song, out, gains, audible, start: at, rowCount: 0, position: 0, stopAt: Infinity, done: false, voices: [] };
    }

    /** Put the notes of the song player `player` on the clock up to time `until`. */
    function scheduleSong(player, until) {
      const { song } = player;
      const { events, channels } = song;
      // Forget the voices that have stopped.
      let keep = 0;
      for (let i = 0; i < player.voices.length; i++) {
        if (player.voices[i].end > until - LOOKAHEAD) player.voices[keep++] = player.voices[i];
      }
      player.voices.length = keep;
      while (!player.done) {
        const t = player.start + player.rowCount * song.rowSeconds;
        if (t >= until) break;
        if (t >= player.stopAt) { player.done = true; break; }
        for (let c = 0; c < channels.length; c++) {
          const event = events[c][player.position];
          if (!event || !player.audible[c]) continue;
          const gate = event.gate * song.rowSeconds;
          player.voices.push(startVoice(event.part, event.frequency, t, gate, 0, player.gains[c], event.slide, song.rowSeconds));
          if (trace) trace.push({ time: t, row: player.rowCount, channel: channels[c].name, frequency: event.frequency });
        }
        player.rowCount += 1;
        player.position += 1;
        if (player.position >= song.length) {
          if (song.loopRow === null) player.done = true;
          else player.position = song.loopRow;
        }
      }
    }

    /** Fade the song player out from `at` over `fade` seconds, then stop it. */
    function stopSong(player, at, fade) {
      const param = player.out.gain;
      param.cancelAndHoldAtTime(at);
      param.linearRampToValueAtTime(0, at + fade);
      player.stopAt = Math.min(player.stopAt, at + fade);
      for (const voice of player.voices) stopVoice(voice, at + fade);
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
  let timer = 0;
  let current = null;           // The song player that plays now, or null.
  const fading = [];            // Song players that fade out.
  let intensity = 0;

  /** Return the engine of the page, made on first use; null in a demo or without WebAudio. */
  function ready() {
    if (attract) return null;
    if (!engine) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) return null;
      engine = createEngine(new Context({ latencyHint: 'interactive' }));
    }
    return engine;
  }

  /** Put the notes of the songs on the clock; stop the timer when no song plays. */
  function tick() {
    const until = engine.context.currentTime + LOOKAHEAD;
    if (current) {
      engine.scheduleSong(current, until);
      if (current.done) current = null;
    }
    let keep = 0;
    for (const player of fading) {
      engine.scheduleSong(player, until);
      if (!player.done) fading[keep++] = player;
    }
    fading.length = keep;
    if (!current && fading.length === 0) {
      clearInterval(timer);
      timer = 0;
    }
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
    const e = ready();
    if (e && e.context.state === 'suspended') e.context.resume().catch(() => {});
  }

  /**
   * Play the effect `name` now. `options`: pitch (semitones up, for example
   * one step for each player), pan (-1 is left, 1 is right). While the
   * browser holds the audio (before the first input on a computer) the
   * effect is left out, so that effects do not pile up and play together.
   */
  function play(name, options) {
    const effect = find('effects', name);
    const e = ready();
    if (!e || e.context.state !== 'running') return;
    e.playEffect(effect, e.context.currentTime, options);
  }

  /**
   * Render sound offline, for the meter and the tests, and return a promise
   * of the AudioBuffer (2 channels). `options`: seconds, song (a name),
   * intensity, solo (a channel name), effects (a list of { name, at, pitch,
   * pan }), limiter, highpass (false to leave out), trace (a list for the
   * song notes), sampleRate.
   */
  function render(options) {
    const { seconds, song, intensity: level = 0, solo = null, effects = [], sampleRate = STANDARD.sampleRate } = options;
    const context = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
    const e = createEngine(context, options);
    if (song) e.scheduleSong(e.startSong(find('songs', song), 0, level, solo), seconds);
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
  };

  Kit.music = {
    /**
     * Play the song `name` from its start. The song that plays fades out
     * over `options.fade` seconds. A song that already plays goes on.
     */
    play(name, options = {}) {
      const song = find('songs', name);
      const e = ready();
      if (!e || (current && current.song === song)) return;
      const now = e.context.currentTime;
      if (current) {
        e.stopSong(current, now, options.fade === undefined ? SWITCH_FADE : options.fade);
        fading.push(current);
      }
      current = e.startSong(song, now + START_DELAY, intensity);
      tick();
      if (!timer) timer = setInterval(tick, TICK_MS);
    },
    /** Fade the song out over `fade` seconds and stop it. */
    stop(fade = STOP_FADE) {
      if (!engine || !current) return;
      engine.stopSong(current, engine.context.currentTime, fade);
      fading.push(current);
      current = null;
    },
    /**
     * Set the intensity: the channels with `layer` at or below it play.
     * 0 is the start; a game sets 1 for its last seconds, for example.
     */
    intensity(level) {
      intensity = level;
      if (engine && current) engine.setIntensity(current, engine.context.currentTime, level);
    },
    /** The name of the song that plays, or null. */
    get playing() {
      return current && !current.done ? current.song.name : null;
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
