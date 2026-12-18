// clock.test.mjs: the song clock (Kit.music.beat), quantize, tempo and the pump on a fake audio
// context that has only the calls of both Chromium and Firefox; and a sound failure that must not stop a game.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fakeAudioContext } from './fake-audio.mjs';
import { load } from './load.mjs';

const ROW = 60 / 120 / 4;
const SONG = {
  tempo: 120,
  instruments: { lead: { wave: 'pulse25' }, bass: { wave: 'triangle' }, k: { wave: 'triangle', note: 'A4', decay: 0.05, sustain: 0 } },
  channels: { lead: { instrument: 'lead', role: 'lead' }, bass: { instrument: 'bass', role: 'bass', pump: { by: 'drums', depth: 1, hold: 0.06, release: 0 } }, drums: { role: 'drums' } },
  patterns: { a: { lead: 'C5 C5 C5 C5 C5 C5 C5 C5', bass: 'C3 . . . . . . .', drums: 'k . . . k . . .' } },
  order: ['a'],
};

/** Load the kit's audio with a fake context; return { Kit, clock, page, errors }. */
function setup(contextOptions = {}, globals = {}) {
  const page = { ms: 0, timers: [] };
  const errors = [];
  const Context = fakeAudioContext(contextOptions);
  const { Kit } = load(['kit-audio.js'], {
    AudioContext: Context,
    setInterval: (fn) => { page.timers.push(fn); return page.timers.length; },
    clearInterval: () => {},
    performance: { now: () => page.ms },
    console: { ...console, error: (...args) => errors.push(args.join(' ')) },
    ...globals,
  });
  Kit.sound.define({ songs: { s: SONG, t: SONG }, effects: { blip: { level: 'ui', wave: 'pulse50', note: 'A5', length: 0.05 }, hit: { level: 'impact', wave: 'noise', note: 'C7', length: 0.2 } } });
  return { Kit, Context, page, errors, tick: () => page.timers.forEach((fn) => fn()) };
}

/** The start times of the notes of a song (oscillators with a frequency of C5) after time `from`. */
function leadTimes(context, from = 0) {
  return context.started.filter((s) => s.kind === 'oscillator' && s.time >= from && s.node.frequency.calls.some(([, v]) => Math.abs(v - 523.25) < 0.1)).map((s) => s.time);
}

test('the beat counts on the audio clock from the first row, below 0 before it', () => {
  const { Kit, Context } = setup();
  Kit.music.play('s');
  const context = Context.last;
  assert.ok(Math.abs(Kit.music.beat - -0.1) < 1e-9, 'the song starts 50 ms after play()');
  context.currentTime = 0.55;
  assert.ok(Math.abs(Kit.music.beat - 1) < 1e-9);
  context.currentTime = 4.55;     // Two passes later: the beat does not go back at the loop.
  assert.ok(Math.abs(Kit.music.beat - 9) < 1e-9);
  assert.equal(Kit.sound.off, false, 'no call that Firefox does not have');
});

test('quantize starts an effect on the next beat, and a new song on the next bar of the old one', () => {
  const { Kit, Context, tick } = setup();
  Kit.music.play('s');
  const context = Context.last;
  context.currentTime = 0.3;
  tick();
  Kit.sound.play('blip', { quantize: 1 });
  const blip = context.started.filter((s) => s.time > 0.5 && s.time < 0.6);
  assert.ok(blip.length && Math.abs(blip[0].time - 0.55) < 1e-9, 'the effect is on beat 1');
  Kit.music.play('t', { quantize: 4 });
  assert.equal(Kit.music.playing, 't');
  assert.ok(Math.abs(Kit.music.beat - (0.3 - 2.05) / 0.5) < 1e-9, 'the new song starts on beat 4 of the old one (2.05 s)');
  assert.equal(Kit.sound.off, false);
});

test('a tempo change keeps the rows that are on the clock and moves the next ones', () => {
  const { Kit, Context, tick } = setup();
  Kit.music.play('s');
  const context = Context.last;
  context.currentTime = 0.3;
  tick();                       // Rows up to 0.45 s are on the clock.
  Kit.music.tempo(2);
  context.currentTime = 0.6;
  tick();
  const times = leadTimes(context).map((t) => Math.round(t * 1e6) / 1e6);
  assert.deepEqual(times.slice(0, 7), [0.05, 0.175, 0.3, 0.425, 0.55, 0.6125, 0.675]);
  context.currentTime = 0.6125;
  assert.ok(Math.abs(Kit.music.beat - 1.25) < 1e-9, 'the beat follows the new tempo');
  Kit.music.stop(0.2);
  Kit.sound.play('hit');        // An effect that ducks the music.
  assert.equal(Kit.sound.off, false);
});

test('a pumped channel goes silent at each note of its source channel and comes back after the hold', () => {
  const { Kit, Context, tick } = setup();
  Kit.music.play('s');
  const context = Context.last;
  context.currentTime = 1;
  tick();
  const pump = context.log.filter(([name, kind]) => name === 'gain.gain' && (kind === 'target' || kind === 'set'));
  const downs = pump.filter(([, kind, value]) => kind === 'target' && value === 0).map(([, , , time]) => Math.round(time * 1e6) / 1e6);
  assert.deepEqual(downs.slice(0, 2), [0.05, 0.05 + 4 * ROW]);
  assert.ok(pump.some(([, kind, value, time]) => kind === 'set' && value === 1 && Math.abs(time - 0.11) < 1e-9), 'back after 60 ms (a hard gate)');
});

test('a sound failure turns the sound off once and the song clock goes on', () => {
  const { Kit, page, errors } = setup({ failOn: 'start' });
  assert.doesNotThrow(() => Kit.music.play('s'));
  assert.equal(Kit.sound.off, true);
  assert.equal(errors.length, 1, 'one error in the console');
  assert.doesNotThrow(() => { Kit.sound.play('blip'); Kit.music.intensity(1); Kit.music.tempo(1.1); Kit.sound.unlock(); });
  page.ms = 100;                // After the start of the song.
  const before = Kit.music.beat;
  page.ms += 1000;
  assert.ok(Math.abs(Kit.music.beat - before - 2.2) < 1e-6, '2.2 beats in one second at tempo 1.1, on the page clock');
  Kit.music.play('t');
  assert.equal(Kit.music.playing, 't');
  assert.equal(errors.length, 1);
});

test('a failure while the audio context is made also leaves the game running', () => {
  const { Kit, errors } = setup({ failOn: 'createGain' });
  assert.doesNotThrow(() => Kit.music.play('s'));
  assert.equal(Kit.sound.off, true);
  assert.equal(errors.length, 1);
  assert.notEqual(Kit.music.beat, null);
});

test('in a demo the songs are silent but their clock runs, with tempo and quantize', () => {
  const { Kit, Context, page } = setup({}, { navigator: { arcade: { attract: true } } });
  Kit.music.play('s');
  assert.equal(Context.last, undefined, 'no audio context in a demo');
  page.ms = 550;
  assert.ok(Math.abs(Kit.music.beat - 1) < 1e-9);
  Kit.music.tempo(2);
  page.ms = 800;                // Row 4 (beat 1) begins at 0.55 s, at the new tempo: 4 beats a second.
  assert.ok(Math.abs(Kit.music.beat - 2) < 1e-9);
  Kit.music.play('t', { quantize: 1 });
  assert.equal(Kit.music.playing, 't');
  assert.ok(Kit.music.beat < 0);
});
