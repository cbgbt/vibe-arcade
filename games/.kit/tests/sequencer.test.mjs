// sequencer.test.mjs: the row syntax, the order list, tables, synths, echo and swing of the song format.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

const soundOf = () => load(['kit-audio.js']).Kit.sound;
const ROW = 60 / 120 / 4;     // s: one row at 120 beats a minute, 4 rows a beat.
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} is not ${b}`);

/** Define a song of one channel 'lead' (and a 'bass' and 'drums') with `patterns` and return it parsed. */
function parse(patterns, change = {}) {
  const sound = soundOf();
  sound.define({ songs: { s: {
    tempo: 120,
    tables: { blip: { transpose: [12, 0], ticks: 2 }, pluck: { volume: [1, 0.6, 0.3], duty: [0.125, 0.25], ticks: 4, loop: 1 } },
    instruments: {
      lead: { wave: 'pulse25', glide: 0.03 },
      bass: { wave: 'triangle', table: 'blip' },
      k: { wave: 'triangle', note: 'A4', slide: -24, decay: 0.08, sustain: 0 },
    },
    channels: { lead: { instrument: 'lead', role: 'lead' }, bass: { instrument: 'bass', role: 'bass' }, drums: { role: 'drums' } },
    patterns,
    order: ['a'],
    ...change,
  } } });
  return sound.library.songs.s;
}

test('steps split by commas share the row; a "-" step cuts the note inside the row', () => {
  const s = parse({ a: { lead: 'C5,D5,E5 . G5,- .' } });
  const row0 = s.events[0][0];
  assert.equal(row0.length, 3);
  row0.forEach((event, i) => near(event.offset, (i * ROW) / 3, `step ${i}`));
  near(row0[2].gate, ROW / 3 + ROW, 'the last step lasts to the next note');
  near(s.events[0][2][0].gate, ROW / 2, 'the cut ends the note in the middle of its row');
});

test('a legato step changes the pitch of the note that sounds, with no new attack', () => {
  const s = parse({ a: { lead: 'C5 ~E5 ~G5 -' } });
  assert.equal(s.events[0][1], null);
  const event = s.events[0][0][0];
  near(event.gate, 3 * ROW, 'one note for the three steps');
  assert.deepEqual(Array.from(event.steps, (step) => Math.round(step.semitones)), [4, 7]);
  near(event.steps[0].at, ROW, 'the first legato step');
  near(event.steps[0].glide, 0.03, 'the glide of the instrument');
});

test('the marks after a note: chord, table, volume, length, bend, fall, vibrato', () => {
  const s = parse({ a: { lead: 'C5+maj7%50=0.5^2_3* . . .', bass: 'C3 . . .', drums: 'C5:lead@pluck . . .' } });
  const event = s.events[0][0][0];
  assert.deepEqual(Array.from(event.chord, (ratio) => Math.round(12 * Math.log2(ratio))), [0, 4, 7, 11]);
  assert.equal(event.volume, 0.5);
  near(event.gate, ROW / 2, 'the length in rows');
  assert.equal(event.bend, 2);
  assert.equal(event.fall, 3);
  assert.equal(event.vibrato, true);
  assert.equal(s.events[1][0][0].table.ticks, 2);
  assert.equal(s.events[2][0][0].table.ticks, 4);
});

test('swing moves the second row of each pair later; the loop point stays', () => {
  const s = parse({ a: { lead: 'C5 D5 E5 F5' } }, { swing: 1 / 3 });
  near(s.events[0][1][0].offset, ROW / 3, 'the off-beat row');
  near(s.events[0][2][0].offset, 0, 'the beat row');
  near(s.events[0][0][0].gate, ROW * (4 / 3), 'the note before the off-beat is longer');
  near(s.seconds, 4 * ROW, 'a pass');
});

test('a pattern can have its own rows in a beat (triplets) and its own tempo', () => {
  const s = parse({ a: { lead: 'C5 D5 E5 F5' }, t: { rows: 3, lead: 'C5 D5 E5' }, slow: { tempo: 60, lead: 'C5 . . .' } },
    { order: ['a', 't', 'slow'] });
  assert.equal(s.beats, 3);
  near(s.rowSeconds[4], 60 / 120 / 3, 'a triplet row');
  near(s.rowSeconds[7], 60 / 60 / 4, 'a row of the slow pattern');
});

test('the order list repeats, lays a fill over the end, moves the key and mutes a channel', () => {
  const s = parse({
    a: { lead: 'C5 . D5 .', bass: 'C3 . . .', drums: 'k k k k' },
    f: { drums: 'k,k k,k' },
  }, { order: ['a*2/f+5!bass', 'a'], loop: 1 });
  assert.equal(s.length, 12);
  assert.equal(s.loopRow, 8);
  near(s.events[0][0][0].frequency, Kit0().noteFrequency('F5'), 'the lead is up a fourth');
  near(s.events[2][0][0].frequency, Kit0().noteFrequency('A4'), 'a drum keeps its own note');
  assert.equal(s.events[1][0], null, 'the bass is muted');
  assert.equal(s.events[2][2].length, 2, 'the fill is over the last two rows');
  near(s.events[0][8][0].frequency, Kit0().noteFrequency('C5'), 'the loop is in the key of the song');
});

/** The kit's note names, from a fresh kit. */
function Kit0() {
  return soundOf();
}

test('an echo channel plays the notes of its source later and quieter, around the loop', () => {
  const sound = soundOf();
  sound.define({ songs: { s: {
    tempo: 120,
    instruments: { lead: { wave: 'pulse25' }, soft: { wave: 'pulse12' } },
    channels: { lead: { instrument: 'lead', role: 'lead' }, echo: { role: 'harmony', instrument: 'soft', echo: { from: 'lead', rows: 3, volume: 0.3 } } },
    patterns: { a: { lead: 'C5 . . . E5 . . .' } },
    order: ['a'],
  } } });
  const s = sound.library.songs.s;
  assert.equal(s.events[1][3][0].part.wave, 'pulse12');
  assert.equal(s.events[1][3][0].volume, 0.3);
  assert.ok(s.events[1][7], 'the echo of E5');
  assert.equal(s.events[1][0], null);
});

test('a synth builds its frames once: 32 samples, 4-bit steps, the loudest at the level of every wave', () => {
  const sound = soundOf();
  sound.define({ effects: { growl: { level: 'action', wave: 'synth', note: 'A2', length: 0.2,
    synth: { base: 'saw', cutoff: [1, 0.2], resonance: 0.6, frames: 16 } } } });
  const { frames, smooth } = sound.library.effects.growl.parts[0].synth;
  assert.equal(frames.length, 16);
  assert.equal(frames[0].length, 32);
  assert.equal(smooth, false);
  const levels = new Set(frames.flatMap((frame) => [...frame].map((v) => v.toFixed(6))));
  assert.ok(frames.every((frame) => new Set([...frame].map((v) => v.toFixed(6))).size <= 16), 'at most 16 levels in a frame');
  assert.ok(levels.size > 16, 'the frames are not all the same');
  const rms = (frame) => Math.sqrt(frame.reduce((sum, v) => sum + v * v, 0) / frame.length);
  assert.ok(Math.abs(Math.max(...frames.map(rms)) - 0.25) < 1e-6, 'the loudest frame');
});

test('wrong song data throws an error that names the field', () => {
  const fails = (patterns, pattern, change = {}) => assert.throws(() => parse(patterns, change), pattern);
  fails({ a: { lead: 'C5+maj13 .' } }, /'maj13' is not a chord/);
  fails({ a: { lead: '~C5 .' } }, /legato step/);
  fails({ a: { lead: 'C5%300 .' } }, /'%' needs a number from 0 to 200/);
  fails({ a: { lead: 'C5@none .' } }, /'none' is not in the song's tables/);
  fails({ a: { lead: 'A2^3 .' } }, /below A2/);
  fails({ a: { lead: 'C5 .' } }, /order\[0\]/, { order: ['a**2'] });
  fails({ a: { lead: 'C5 .' } }, /'x' is not a channel/, { order: ['a!x'] });
  fails({ a: { lead: 'C5 .' } }, /tables\.t\.duty/, { tables: { t: { duty: [0.9] } } });
  fails({ a: { lead: 'C5 .' } }, /table\.duty.*pulse/, { instruments: { lead: { wave: 'triangle', table: { duty: [0.25] } } } });
  fails({ a: { lead: 'C5 .' } }, /channels\.lead\.pump\.by/, { channels: { lead: { instrument: 'lead', role: 'lead', pump: { by: 'nobody' } } } });
  fails({ a: { lead: 'C5 .' } }, /synth\.cutoff/, { instruments: { lead: { wave: 'synth', synth: { cutoff: [2, 0] } } } });
});

test('the worked example of docs/sound-and-feel.md is a valid song', async () => {
  const { readFileSync } = await import('node:fs');
  const doc = readFileSync(new URL('../../../docs/sound-and-feel.md', import.meta.url), 'utf8');
  const code = /```js\n(const example = \{[\s\S]*?\n\};)\n```/.exec(doc);
  assert.ok(code, 'the document has the example');
  const sound = soundOf();
  const example = new Function(`${code[1]}; return example;`)();
  sound.define({ songs: { example } });
  assert.equal(sound.library.songs.example.length, 64);
});
