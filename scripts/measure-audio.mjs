// measure-audio.mjs: measure the songs and effects of each game against the sound standard.
//
// Use: node scripts/measure-audio.mjs [--cross-check] [GAME ... | menu]   (or: just measure-audio)
//
// The script opens a headless Chromium, loads games/.kit/kit-audio.js and
// each game's sound.js (Kit.sound.define() data), and renders each song and
// each effect through the kit's own mixer in an OfflineAudioContext at
// 48 kHz. It prints one table for each game and exits with status 1 when a
// number is outside the standard (docs/sound-and-feel.md). The targets come
// from Kit.sound.STANDARD in kit-audio.js, so the meter and the kit have the
// same numbers.
//
// What it measures, all on the mono sum (L + R) / 2 unless it says so:
// - Loudness (LUFS): K-weighted, gated integrated loudness (ITU-R BS.1770-4),
//   over one pass of a song.
// - Peak loudness (LUFS): the highest K-weighted loudness of any 100 ms
//   window, for an effect.
// - True peak (dBFS): 4x oversampled peak of the left and right channels.
// - Sub-bass (dB): the energy below the high-pass, before the high-pass,
//   relative to all energy of the song.
// - Loop seam: the largest jump between two samples at the loop point,
//   relative to the largest jump in the rest of the song (a click is larger).
// - Timing: each note against its time on the grid of rows (with swing,
//   steps inside a row, and the tempo of each pattern).
// - Voices: the most notes that sound at one time in a song (each is one to
//   four audio nodes), for the cost on the Pi.
// - Channel balance: the loudness of each channel alone.
// - Ducking: with the reference song, how far the music goes down under a
//   silent effect of each class that ducks, and that it comes back.
// - The worst case: the loudest song with every effect started at one time,
//   as often as its limit lets it: true peak before and after the limiter.
// - The scheduler: a real AudioContext plays the reference song while the
//   page stops for 100 ms at a time; no note may start late or off the grid.
// - The menu: each effect of rootfs/opt/arcade/selector/ui/sound.js, at the
//   loudness of the `ui` class, so that the menu and the games match.
// All renders are the same in each run: the random numbers of `vary` come
// from a fixed seed (Kit.sound.render), so a result near a limit is stable.
//
// Requirements: Node 20 or later, and Playwright with its Chromium. When
// Node cannot import 'playwright', set PLAYWRIGHT_FROM to a folder whose
// node_modules has it. --cross-check also needs ffmpeg with the ebur128
// filter (Fedora: sudo dnf install ffmpeg-free): it measures each song and
// the worst case again with ffmpeg and prints both numbers, to check the
// meter's own loudness and true peak.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHROMIUM_ARGS, loadPlaywright } from './browser.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const GAMES = join(REPO, 'games');
const KIT_AUDIO = join(GAMES, '.kit', 'kit-audio.js');
const MENU_SOUND = join(REPO, 'rootfs', 'opt', 'arcade', 'selector', 'ui', 'sound.js');
const CROSS_CHECK_LIMIT = 0.5;  // LU and dB: the most the meter and ffmpeg may differ.
const CALIBRATION_LIMIT = 0.25; // LU: the most the unit voice may differ from UNIT_LOUDNESS.
const DUCK_LIMIT = 0.5;         // dB: the most the ducked music may differ from its target.
const MAX_VOICES = 24;          // Notes of one song that sound at one time at most (with the effects, the Pi plays about 100 nodes well).

const args = process.argv.slice(2);
const crossCheck = args.includes('--cross-check');
const only = args.filter((arg) => !arg.startsWith('--'));

if (crossCheck) {
  const probe = spawnSync('ffmpeg', ['-hide_banner', '-filters'], { encoding: 'utf8' });
  if (probe.status !== 0 || !probe.stdout.includes('ebur128')) {
    console.error('measure-audio: --cross-check needs ffmpeg with the ebur128 filter (Fedora: sudo dnf install ffmpeg-free).');
    process.exit(2);
  }
}

/**
 * The measurements, run in the page. `job` names what to render; the
 * function returns numbers only (and samples for the cross-check).
 */
async function measureInPage(job) {
  const { STANDARD } = Kit.sound;
  const RATE = STANDARD.sampleRate;

  // K-weighting at 48 kHz (BS.1770-4): a high shelf, then a high-pass.
  const SHELF = { b: [1.53512485958697, -2.69169618940638, 1.19839281085285], a: [-1.69065929318241, 0.73248077421585] };
  const RLB = { b: [1, -2, 1], a: [-1.99004745483398, 0.99007225036621] };

  /** Run a biquad over `x` and return the result. */
  function biquad(x, { b, a }) {
    const y = new Float64Array(x.length);
    let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
    for (let n = 0; n < x.length; n++) {
      const v = b[0] * x[n] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2;
      x2 = x1; x1 = x[n]; y2 = y1; y1 = v; y[n] = v;
    }
    return y;
  }

  /** Return the mono sum of a 2-channel buffer from `from` to `to` seconds. */
  function mono(buffer, from = 0, to = buffer.duration) {
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    const start = Math.floor(from * RATE);
    const end = Math.min(left.length, Math.ceil(to * RATE));
    const out = new Float64Array(end - start);
    for (let i = start; i < end; i++) out[i - start] = (left[i] + right[i]) / 2;
    return out;
  }

  /** Return the prefix sums of the squared K-weighted signal. */
  function weightedEnergy(x) {
    const y = biquad(biquad(x, SHELF), RLB);
    const sums = new Float64Array(y.length + 1);
    for (let i = 0; i < y.length; i++) sums[i + 1] = sums[i] + y[i] * y[i];
    return sums;
  }

  const lufs = (meanSquare) => (meanSquare > 0 ? -0.691 + 10 * Math.log10(meanSquare) : -Infinity);

  /**
   * Integrated loudness with the gates of BS.1770-4: 400 ms blocks, 75 %
   * overlap. `y` (a second channel) makes it the loudness of a stereo
   * signal: the sum of the two channels' energies.
   */
  function integrated(x, y = null) {
    const sums = weightedEnergy(x);
    if (y) {
      const other = weightedEnergy(y);
      for (let i = 0; i < sums.length; i++) sums[i] += other[i];
    }
    const block = Math.round(0.4 * RATE);
    const hop = Math.round(0.1 * RATE);
    const blocks = [];
    for (let start = 0; start + block <= x.length; start += hop) blocks.push((sums[start + block] - sums[start]) / block);
    const loud = blocks.filter((z) => lufs(z) > -70);
    if (!loud.length) return -Infinity;
    const relative = lufs(loud.reduce((s, z) => s + z, 0) / loud.length) - 10;
    const gated = loud.filter((z) => lufs(z) > relative);
    return lufs(gated.reduce((s, z) => s + z, 0) / gated.length);
  }

  /** The highest K-weighted loudness of any window of STANDARD.effects.window seconds (10 ms steps). */
  function peakLoudness(x) {
    const sums = weightedEnergy(x);
    const window = Math.round(STANDARD.effects.window * RATE);
    const hop = Math.round(0.01 * RATE);
    let best = 0;
    for (let start = 0; start + window <= x.length; start += hop) best = Math.max(best, (sums[start + window] - sums[start]) / window);
    if (x.length < window) best = sums[x.length] / window;
    return lufs(best);
  }

  // True peak: 4x oversampling with a windowed-sinc interpolator of 48 taps.
  const TAPS = 12;              // Input samples on each side of a point.
  const PHASES = [0.25, 0.5, 0.75].map((phase) => {
    const kernel = [];
    for (let k = -TAPS + 1; k <= TAPS; k++) {
      const t = k - phase;
      const sinc = Math.sin(Math.PI * t) / (Math.PI * t);
      const window = 0.5 + 0.5 * Math.cos((Math.PI * t) / (TAPS + 0.5));
      kernel.push(sinc * window);
    }
    return kernel;
  });

  /** Return the true peak in dBFS of one channel. */
  function truePeak(x) {
    let peak = 0;
    for (let n = 0; n < x.length; n++) {
      peak = Math.max(peak, Math.abs(x[n]));
      if (n < TAPS || n + TAPS >= x.length) continue;
      for (const kernel of PHASES) {
        let v = 0;
        for (let j = 0; j < kernel.length; j++) v += kernel[j] * x[n + j - TAPS + 1];
        peak = Math.max(peak, Math.abs(v));
      }
    }
    return peak > 0 ? 20 * Math.log10(peak) : -Infinity;
  }

  /** The true peak of both channels of `buffer`. */
  const bufferPeak = (buffer) => Math.max(truePeak(buffer.getChannelData(0)), truePeak(buffer.getChannelData(1)));

  /** Return one channel of a buffer from `from` to `to` seconds. */
  function channel(buffer, index, to) {
    return Float64Array.from(buffer.getChannelData(index).subarray(0, Math.min(buffer.length, Math.ceil(to * RATE))));
  }

  /** The largest difference of the two channels: 0 when the sound is mono. */
  function side(buffer) {
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    let most = 0;
    for (let i = 0; i < left.length; i++) most = Math.max(most, Math.abs(left[i] - right[i]));
    return most;
  }

  /** Energy below `hz` relative to all energy, in dB (a 4th-order low-pass). */
  function lowShare(x, hz) {
    const w = Math.tan((Math.PI * hz) / RATE);
    const sections = [0.5412, 1.3066].map((q) => {
      const n = 1 / (1 + w / q + w * w);
      return { b: [w * w * n, 2 * w * w * n, w * w * n], a: [2 * (w * w - 1) * n, (1 - w / q + w * w) * n] };
    });
    const low = biquad(biquad(x, sections[0]), sections[1]);
    let lowEnergy = 0; let all = 0;
    for (let i = 0; i < x.length; i++) { lowEnergy += low[i] * low[i]; all += x[i] * x[i]; }
    return all > 0 ? 10 * Math.log10(lowEnergy / all + 1e-12) : -Infinity;
  }

  /** The largest jump between two samples near `at` seconds, and in all of `x` far from it. */
  function seam(x, at) {
    const near = Math.round(0.002 * RATE);
    const center = Math.round(at * RATE);
    let jump = 0; let edge = 0;
    for (let i = 1; i < x.length; i++) {
      const d = Math.abs(x[i] - x[i - 1]);
      if (Math.abs(i - center) <= near) jump = Math.max(jump, d);
      else edge = Math.max(edge, d);
    }
    return { jump, edge };
  }

  /** Base64 of the mono sum, as 32-bit floats, for the cross-check. */
  function samples(x) {
    const bytes = new Uint8Array(new Float32Array(x).buffer);
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(text);
  }

  const library = Kit.sound.library;
  const result = {};

  if (job.calibrate) {
    const level = STANDARD.classes.ui;
    const unitTone = { level: 'ui', wave: 'pulse25', note: 'A4', length: 1 };
    const loud = { level: 'big', trim: 12, wave: 'pulse50', note: 'A4', length: 1 };
    Kit.sound.define({ effects: { unitTone, loud } });
    const classDb = level.loudness - Kit.sound.UNIT_LOUDNESS;
    const plain = await Kit.sound.render({ seconds: 1.2, effects: [{ name: 'unitTone', at: 0.1 }], limiter: false });
    const limited = await Kit.sound.render({ seconds: 1.2, effects: [{ name: 'unitTone', at: 0.1 }] });
    const over = await Kit.sound.render({ seconds: 1.2, effects: [{ name: 'loud', at: 0.1 }] });
    const overPlain = await Kit.sound.render({ seconds: 1.2, effects: [{ name: 'loud', at: 0.1 }], limiter: false });
    result.calibration = {
      unit: peakLoudness(mono(plain)) - classDb,
      limiterGain: peakLoudness(mono(limited)) - peakLoudness(mono(plain)),
      overIn: bufferPeak(overPlain),
      overOut: bufferPeak(over),
    };
    delete library.effects.unitTone;
    delete library.effects.loud;
  }

  result.effects = [];
  for (const name of job.effects) {
    const effect = library.effects[name];
    const buffer = await Kit.sound.render({ seconds: effect.duration + 0.3, effects: [{ name, at: 0.05 }], limiter: false });
    const x = mono(buffer);
    result.effects.push({
      name, level: effect.level, trim: effect.trim, duration: effect.duration,
      loudness: peakLoudness(x), peak: bufferPeak(buffer), side: side(buffer),
    });
  }

  result.songs = [];
  const maxLayer = (song) => Math.max(...song.channels.map((channel) => channel.layer));
  for (const name of job.songs) {
    const song = library.songs[name];
    const seconds = song.seconds + (song.loopSeconds ? song.loopSeconds : 0) + song.tail + 0.5;
    const trace = [];
    const buffer = await Kit.sound.render({ seconds, song: name, limiter: false, trace });
    const pass = mono(buffer, 0, song.seconds);
    const full = mono(buffer);
    const raw = await Kit.sound.render({ seconds: song.seconds, song: name, limiter: false, highpass: false });
    const top = await Kit.sound.render({ seconds: song.seconds, song: name, limiter: false, intensity: maxLayer(song) });
    const channels = [];
    for (const channel of song.channels) {
      const solo = await Kit.sound.render({ seconds: song.seconds, song: name, limiter: false, solo: channel.name });
      channels.push({ name: channel.name, role: channel.role, layer: channel.layer, loudness: integrated(mono(solo)), peak: bufferPeak(solo) });
    }
    let timing = 0;
    for (const note of trace) timing = Math.max(timing, Math.abs(note.time - note.expected));
    // The most notes that sound at one time: each note from its start to its end.
    const edges = trace.flatMap((note) => [[note.time, 1], [note.end, -1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let voices = 0;
    let mostVoices = 0;
    for (const [, change] of edges) { voices += change; mostVoices = Math.max(mostVoices, voices); }
    result.songs.push({
      name, trim: song.trim, seconds: song.seconds, loopSeconds: song.loopSeconds,
      loudness: integrated(pass), topLoudness: integrated(mono(top)), peak: bufferPeak(buffer),
      // What the song loses when its two channels play as one: 0 for a song in the middle, 3 dB for
      // two different lines hard left and right, much more for sound that cancels (a phase trick).
      monoLoss: integrated(channel(buffer, 0, song.seconds), channel(buffer, 1, song.seconds)) - integrated(pass) - 10 * Math.log10(2),
      subBass: lowShare(mono(raw), STANDARD.highpass),
      seam: song.loopSeconds ? seam(full, song.seconds) : null,
      timing, notes: trace.length, channels, voices: mostVoices,
      passPeak: job.crossCheck ? truePeak(pass) : null,
      samples: job.crossCheck ? samples(pass) : null,
    });
  }

  if (job.duck) {
    // A silent effect of each class that ducks, over the song: the music
    // must go down by the class's dB while it plays and come back after.
    const AT = 4;
    const LENGTH = 1;
    const energy = (x, from, to) => {
      let sum = 0;
      for (let i = Math.floor(from * RATE); i < to * RATE; i++) sum += x[i] * x[i];
      return sum;
    };
    const plain = mono(await Kit.sound.render({ seconds: AT + 3, song: job.duck, limiter: false }));
    result.duck = [];
    for (const [level, { duck }] of Object.entries(STANDARD.classes)) {
      if (!duck) continue;
      Kit.sound.define({ effects: { silent: { level, wave: 'pulse50', note: 'A4', volume: 0, length: LENGTH } } });
      const ducked = mono(await Kit.sound.render({ seconds: AT + 3, song: job.duck, limiter: false, effects: [{ name: 'silent', at: AT }] }));
      const change = (from, to) => 10 * Math.log10(energy(ducked, from, to) / energy(plain, from, to));
      result.duck.push({ level, duck, during: change(AT + 0.1, AT + LENGTH), after: change(AT + LENGTH + 0.6, AT + LENGTH + 1.6) });
      delete library.effects.silent;
    }
  }

  if (job.mix) {
    // The loudest song at its top intensity, and at 1 s every effect, each
    // as many times as its limit, in the order of priority (highest first).
    const song = job.mix.song;
    const intensity = song ? maxLayer(library.songs[song]) : 0;
    const start = 1;
    const effects = [];
    const names = [...job.mix.effects].sort((a, b) => library.effects[b].priority - library.effects[a].priority);
    for (const name of names) {
      const effect = library.effects[name];
      for (let copy = 0; copy < effect.limit; copy++) effects.push({ name, at: start + copy * (effect.gap + 0.001) });
    }
    const seconds = start + Math.max(...names.map((name) => library.effects[name].duration)) + 0.6;
    const before = await Kit.sound.render({ seconds, song, intensity, effects, limiter: false });
    const after = await Kit.sound.render({ seconds, song, intensity, effects });
    result.mix = {
      song, count: effects.length, before: bufferPeak(before), after: bufferPeak(after),
      loudness: peakLoudness(mono(after)),
      monoPeak: job.crossCheck ? truePeak(mono(after)) : null,
      samples: job.crossCheck ? samples(mono(after)) : null,
    };
  }
  if (job.menu) {
    // The menu's own effects (an ES module): each one rendered alone with its schedule().
    const menu = await import(URL.createObjectURL(new Blob([job.menu], { type: 'text/javascript' })));
    result.menu = { loudness: menu.LOUDNESS, effects: [] };
    for (const name of menu.soundNames) {
      const seconds = menu.soundLengths[name] + 0.3;
      const context = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
      menu.schedule(context, context.destination, name, 0.05);
      const buffer = await context.startRendering();
      result.menu.effects.push({ name, duration: menu.soundLengths[name], loudness: peakLoudness(mono(buffer)), peak: bufferPeak(buffer) });
    }
  }
  return result;
}

/**
 * Play a song on a real AudioContext while the page stops for 100 ms again
 * and again, and return the start times of its notes as the scheduler set
 * them, with the audio time at the moment it set each one.
 */
async function schedulerInPage({ song, seconds, stall, every }) {
  const notes = [];
  const realStart = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function start(when) {
    notes.push({ when, now: this.context.currentTime });
    return realStart.call(this, when);
  };
  Kit.music.play(song);
  const timer = setInterval(() => {
    const until = performance.now() + stall;
    while (performance.now() < until) { /* Stop the page, as a slow frame does. */ }
  }, every);
  await new Promise((resolve) => { setTimeout(resolve, seconds * 1000); });
  clearInterval(timer);
  Kit.music.stop(0.05);
  OscillatorNode.prototype.start = realStart;
  return { notes, rowSeconds: Kit.sound.library.songs[song].rowSeconds[0] };
}

// ------------------------------------------------------------- report

const STANDARD_PAGE_SCRIPT = readFileSync(KIT_AUDIO, 'utf8');
const fmt = (value, digits = 1) => (Number.isFinite(value) ? value.toFixed(digits) : '-inf');
const rows = [];
let failures = 0;

/** Print a table: `head` is the list of column names, `lines` the rows. */
function table(head, lines) {
  const widths = head.map((title, i) => Math.max(title.length, ...lines.map((line) => String(line[i]).length)));
  const show = (line) => console.log('  ' + line.map((cell, i) => String(cell).padEnd(widths[i])).join('  ').trimEnd());
  show(head);
  show(widths.map((w) => '-'.repeat(w)));
  lines.forEach(show);
}

/** Return 'ok', or a note of what is wrong; count the failures. */
function verdict(problems) {
  const list = problems.filter(Boolean);
  failures += list.length ? 1 : 0;
  return list.length ? `FAIL ${list.join('; ')}` : 'ok';
}

/** Write mono 32-bit float samples (base64) as a WAV file and return its loudness and true peak by ffmpeg. */
function ffmpegMeasure(folder, name, base64) {
  const data = Buffer.from(base64, 'base64');
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(3, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(48000, 24); header.writeUInt32LE(48000 * 4, 28); header.writeUInt16LE(4, 32); header.writeUInt16LE(32, 34);
  header.write('data', 36); header.writeUInt32LE(data.length, 40);
  const file = join(folder, `${name}.wav`);
  writeFileSync(file, Buffer.concat([header, data]));
  const run = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-filter_complex', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const summary = run.stderr.slice(run.stderr.lastIndexOf('Summary:'));
  return { loudness: Number(/I:\s+(-?[\d.]+) LUFS/.exec(summary)?.[1]), peak: Number(/Peak:\s+(-?[\d.inf]+) dBFS/.exec(summary)?.[1]) };
}

const { chromium } = await loadPlaywright('measure-audio');
const browser = await chromium.launch({ args: CHROMIUM_ARGS });
const work = crossCheck ? mkdtempSync(join(tmpdir(), 'measure-audio-')) : null;

/**
 * Open a blank page with the kit's audio and the scripts in `files`. The
 * page keeps the kit's own effects as Kit.defaults, to find the effects
 * that a game's sound.js adds or replaces.
 */
async function openPage(files) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('about:blank');
  await page.addScriptTag({ content: STANDARD_PAGE_SCRIPT });
  await page.addScriptTag({ content: 'Kit.defaults = { ...Kit.sound.library.effects };' });
  for (const file of files) await page.addScriptTag({ content: readFileSync(file, 'utf8') });
  if (errors.length) throw new Error(errors.join('\n'));
  return page;
}

// The standard and the calibration of the kit.
const kitPage = await openPage([]);
const STANDARD = await kitPage.evaluate(() => Kit.sound.STANDARD);
const kitEffects = await kitPage.evaluate(() => Object.keys(Kit.sound.library.effects));
const kitResult = await kitPage.evaluate(measureInPage, { calibrate: true, effects: kitEffects, songs: [] });
const unitLoudness = await kitPage.evaluate(() => Kit.sound.UNIT_LOUDNESS);

console.log('Sound standard (games/.kit/kit-audio.js, docs/sound-and-feel.md)');
const classes = Object.entries(STANDARD.classes);
table(['what', 'target'], [
  ['music loudness', `${STANDARD.music.loudness} LUFS +-${STANDARD.music.tolerance}, true peak <= ${STANDARD.music.peak} dBFS`],
  ...classes.map(([name, level]) => [`effect ${name}`, `${level.loudness} LUFS +-${STANDARD.effects.tolerance} peak loudness, priority ${level.priority}, limit ${level.limit}, music down ${level.duck} dB`]),
  ['effect true peak', `<= ${STANDARD.effects.peak} dBFS`],
  ['master', `true peak <= ${STANDARD.ceiling} dBFS, limiter from ${STANDARD.limiterThreshold} dBFS, worst-case reduction <= ${STANDARD.mixReduction} dB`],
  ['song', `sub-bass <= ${STANDARD.music.subBass} dB, loop ${STANDARD.loop.min} to ${STANDARD.loop.max} s, no seam jump`],
]);

console.log('\nCalibration');
const cal = kitResult.calibration;
table(['check', 'value', 'result'], [
  ['unit voice (pulse25 A4, volume 1, 0 dB)', `${fmt(cal.unit, 2)} LUFS`, verdict([Math.abs(cal.unit - unitLoudness) > CALIBRATION_LIMIT && `UNIT_LOUDNESS is ${unitLoudness}`])],
  ['limiter gain below threshold', `${fmt(cal.limiterGain, 2)} dB`, verdict([Math.abs(cal.limiterGain) > 0.1 && 'the limiter changes quiet sound'])],
  ['limiter with a 0 dBFS tone', `${fmt(cal.overIn)} -> ${fmt(cal.overOut)} dBFS`, verdict([cal.overOut > STANDARD.ceiling && `above the ceiling ${STANDARD.ceiling}`])],
]);

/** Print the effects table of one page. */
function effectTable(effects) {
  table(['effect', 'class', 'length s', 'peak loudness', 'target', 'true peak', 'trim', 'result'], effects.map((e) => {
    const target = STANDARD.classes[e.level].loudness;
    const off = e.loudness - target;
    return [e.name, e.level, fmt(e.duration, 2), `${fmt(e.loudness)} LUFS`, `${target}`, `${fmt(e.peak)} dBFS`, fmt(e.trim, 1),
      verdict([
        Math.abs(off) > STANDARD.effects.tolerance && `${off > 0 ? '+' : ''}${fmt(off)} LU: set trim to ${fmt(e.trim - off)}`,
        e.peak > STANDARD.effects.peak && `true peak above ${STANDARD.effects.peak}`,
        e.side > 1e-6 && 'not mono',
      ])];
  }));
}

console.log('\nKit effects (any game can replace one)');
effectTable(kitResult.effects);
await kitPage.close();

// Each game: the effects its sound.js adds or replaces, its songs, and the worst case.
const games = readdirSync(GAMES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && existsSync(join(GAMES, entry.name, 'sound.js')))
  .map((entry) => entry.name)
  .filter((name) => !only.length || only.includes(name));
const unknown = only.filter((name) => name !== 'menu' && !existsSync(join(GAMES, name, 'sound.js')));
if (unknown.length) {
  console.error(`measure-audio: no game ${unknown.join(', ')} (a folder of games/ with a sound.js, or 'menu')`);
  process.exit(2);
}

let reference = null;
for (const game of games) {
  const page = await openPage([join(GAMES, game, 'sound.js')]);
  const effects = await page.evaluate(() => Object.keys(Kit.sound.library.effects)
    .filter((name) => Kit.sound.library.effects[name] !== Kit.defaults[name]));
  const songs = await page.evaluate(() => Object.keys(Kit.sound.library.songs));
  const allEffects = await page.evaluate(() => Object.keys(Kit.sound.library.effects));
  const first = await page.evaluate(measureInPage, { effects, songs, crossCheck });
  const loudest = first.songs.reduce((best, song) => (!best || song.topLoudness > best.topLoudness ? song : best), null);
  const { mix } = await page.evaluate(measureInPage, { effects: [], songs: [], mix: { song: loudest && loudest.name, effects: allEffects }, crossCheck });
  console.log(`\n${game}`);
  if (effects.length) effectTable(first.effects);
  else console.log('  (no effects of its own)');
  for (const song of first.songs) {
    const off = song.loudness - STANDARD.music.loudness;
    const loops = song.loopSeconds > 0;
    console.log(`\n  song '${song.name}': ${fmt(song.seconds)} s a pass, ${loops ? `loop ${fmt(song.loopSeconds)} s` : 'plays once'}, ${song.notes} notes`);
    table(['measure', 'value', 'result'], [
      ['loudness', `${fmt(song.loudness)} LUFS (top intensity ${fmt(song.topLoudness)})`, verdict([Math.abs(off) > STANDARD.music.tolerance && `${off > 0 ? '+' : ''}${fmt(off)} LU: set trim to ${fmt(song.trim - off)}`])],
      ['true peak', `${fmt(song.peak)} dBFS`, verdict([song.peak > STANDARD.music.peak && `above ${STANDARD.music.peak}`])],
      ['mono sum', `${fmt(Math.max(0, song.monoLoss))} dB lost in one speaker`, verdict([song.monoLoss > STANDARD.monoLoss && `more than ${STANDARD.monoLoss} dB: the left and right parts cancel or are too different`])],
      ['sub-bass', `${fmt(song.subBass)} dB`, verdict([song.subBass > STANDARD.music.subBass && `above ${STANDARD.music.subBass} dB: move the bass up`])],
      ['loop', loops ? `${fmt(song.loopSeconds)} s, seam jump ${fmt(song.seam.jump, 4)} (largest elsewhere ${fmt(song.seam.edge, 4)})` : 'none',
        verdict(loops ? [(song.loopSeconds < STANDARD.loop.min || song.loopSeconds > STANDARD.loop.max) && `loop must be ${STANDARD.loop.min} to ${STANDARD.loop.max} s`,
          song.seam.jump > song.seam.edge && 'click at the loop point'] : [])],
      ['timing', `notes off the grid by ${fmt(song.timing * 1e6, 3)} us at most`, verdict([song.timing > 1e-6 && 'notes off the grid'])],
      ['voices', `${song.voices} notes at one time at most`, verdict([song.voices > MAX_VOICES && `more than ${MAX_VOICES}: too many audio nodes for the Pi`])],
    ]);
    const lead = song.channels.find((channel) => channel.role === 'lead');
    table(['channel', 'role', 'layer', 'loudness alone', 'true peak alone', 'result'], song.channels.map((channel) => [
      channel.name, channel.role, channel.layer, `${fmt(channel.loudness)} LUFS`, `${fmt(channel.peak)} dBFS`,
      verdict([lead && channel !== lead && channel.loudness > lead.loudness && 'louder than the lead']),
    ]));
    if (crossCheck) {
      const ff = ffmpegMeasure(work, `${game}-${song.name}`, song.samples);
      rows.push([`${game} ${song.name}`, fmt(song.loudness, 2), fmt(ff.loudness, 2), fmt(song.passPeak, 2), fmt(ff.peak, 2)]);
    }
    if (game === 'pad-test' && song.name === 'check') {
      reference = song.name;
      const { duck } = await page.evaluate(measureInPage, { effects: [], songs: [], duck: song.name });
      table(['ducking under', 'music during', 'music 0.6 s after', 'result'], duck.map((d) => [
        d.level, `${fmt(d.during)} dB (target -${d.duck})`, `${fmt(d.after)} dB`,
        verdict([Math.abs(d.during + d.duck) > DUCK_LIMIT && 'wrong depth', Math.abs(d.after) > DUCK_LIMIT && 'the music does not come back']),
      ]));
    }
  }
  const reduction = Math.max(0, mix.before - mix.after);
  console.log(`\n  worst case: ${mix.song ? `song '${mix.song}' at top intensity` : 'no song'} and ${mix.count} effect starts at one time`);
  table(['measure', 'value', 'result'], [
    ['true peak before the limiter', `${fmt(mix.before)} dBFS`, ''],
    ['true peak at the master', `${fmt(mix.after)} dBFS`, verdict([mix.after > STANDARD.ceiling && `above the ceiling ${STANDARD.ceiling}`])],
    ['limiter reduction', `${fmt(reduction)} dB`, verdict([reduction > STANDARD.mixReduction && `more than ${STANDARD.mixReduction} dB: fewer or quieter effects`])],
    ['peak loudness', `${fmt(mix.loudness)} LUFS`, ''],
  ]);
  if (crossCheck) {
    const ff = ffmpegMeasure(work, `${game}-mix`, mix.samples);
    rows.push([`${game} worst case`, '', '', fmt(mix.monoPeak, 2), fmt(ff.peak, 2)]);
  }
  await page.close();
}

// The scheduler on a real audio clock, with the reference song of pad-test.
if (reference) {
  const page = await openPage([join(GAMES, 'pad-test', 'sound.js')]);
  const STALL_MS = 100;
  const { notes, rowSeconds } = await page.evaluate(schedulerInPage, { song: reference, seconds: 4, stall: STALL_MS, every: 300 });
  const songNotes = notes.filter((note) => note.when > 0);
  const origin = songNotes.length ? songNotes[0].when : 0;
  let offGrid = 0;
  let late = 0;
  for (const note of songNotes) {
    const rows = (note.when - origin) / rowSeconds;
    offGrid = Math.max(offGrid, Math.abs(rows - Math.round(rows)) * rowSeconds);
    late = Math.max(late, note.now - note.when);
  }
  console.log(`\nScheduler (real AudioContext, the page stops ${STALL_MS} ms every 300 ms)`);
  table(['measure', 'value', 'result'], [
    ['notes', String(songNotes.length), verdict([songNotes.length < 10 && 'the song did not play'])],
    ['off the grid', `${fmt(offGrid * 1e6, 3)} us at most`, verdict([offGrid > 1e-6 && 'notes off the grid'])],
    ['set after their time', late > 0 ? `${fmt(late * 1000)} ms` : 'none', verdict([late > 0 && 'a note started late'])],
  ]);
  await page.close();
}

// The menu: its effects at the loudness of the `ui` class of the games.
if (!only.length || only.includes('menu')) {
  const page = await openPage([]);
  const { menu } = await page.evaluate(measureInPage, { effects: [], songs: [], menu: readFileSync(MENU_SOUND, 'utf8') });
  const target = STANDARD.classes.ui.loudness;
  console.log(`\nmenu (rootfs/opt/arcade/selector/ui/sound.js): every effect at the \`ui\` class, ${target} LUFS`);
  table(['effect', 'length s', 'peak loudness', 'target', 'true peak', 'result'], menu.effects.map((e) => {
    const off = e.loudness - target;
    return [e.name, fmt(e.duration, 2), `${fmt(e.loudness)} LUFS`, `${target}`, `${fmt(e.peak)} dBFS`,
      verdict([
        Math.abs(off) > STANDARD.effects.tolerance && `${off > 0 ? '+' : ''}${fmt(off)} LU: change its trim by ${fmt(-off)} dB`,
        e.peak > STANDARD.effects.peak && `true peak above ${STANDARD.effects.peak}`,
      ])];
  }));
  table(['check', 'value', 'result'], [['LOUDNESS of the menu', `${menu.loudness} LUFS`, verdict([menu.loudness !== target && `must be ${target}, the ui class`])]]);
  await page.close();
}

await browser.close();
if (crossCheck) {
  console.log('\nCross-check with ffmpeg ebur128 (mono sum)');
  table(['sound', 'meter LUFS', 'ffmpeg LUFS', 'meter peak', 'ffmpeg peak'], rows);
  for (const [, a, b, c, d] of rows) {
    const off = (x, y) => x !== '' && Math.abs(Number(x) - Number(y)) > CROSS_CHECK_LIMIT;
    if (off(a, b) || off(c, d)) failures += 1;
  }
  rmSync(work, { recursive: true });
}
console.log(failures ? `\n${failures} checks failed.` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
