// audio.test.mjs: the song and effect data of kit-audio.js, its checks, and the numbers of the standard.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { load } from './load.mjs';

const DOC = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'docs', 'sound-and-feel.md'), 'utf8');
const soundOf = () => load(['kit-audio.js']).Kit.sound;

/** A small valid song; `change` replaces parts of it. */
function song(change = {}) {
  return {
    tempo: 120,
    instruments: { lead: { wave: 'pulse25' }, k: { wave: 'triangle', note: 'A4', slide: -24, decay: 0.1, sustain: 0 } },
    channels: { lead: { instrument: 'lead', role: 'lead' }, drums: { role: 'drums' } },
    patterns: { a: { lead: 'C4 . . - | E4 . G4 .', drums: 'k . k . | k . k .' } },
    order: ['a'],
    ...change,
  };
}

test('note names give equal-tempered frequencies', () => {
  const sound = soundOf();
  assert.equal(sound.noteFrequency('A4'), 440);
  assert.ok(Math.abs(sound.noteFrequency('C4') - 261.626) < 0.001);
  assert.equal(sound.noteFrequency('Bb3'), sound.noteFrequency('A#3'));
  assert.equal(sound.noteFrequency('H4'), null);
});

/** Return the gates (in rows) of the first event of each row of channel `c`, or null for a row with no attack. */
function gates(song, c) {
  return Array.from(song.events[c], (list) => list && Math.round(list[0].gate / song.rowSeconds[0] * 1000) / 1000);
}

test('a note sounds until the next note or "-" in its channel, and across the loop', () => {
  const sound = soundOf();
  sound.define({ songs: { s: song() } });
  const s = sound.library.songs.s;
  assert.equal(s.rowSeconds[0], 60 / 120 / 4);
  assert.equal(s.length, 8);
  assert.equal(s.loopRow, 0);
  assert.equal(s.beats, 2);
  assert.deepEqual(gates(s, 0), [3, null, null, null, 2, null, 2, null]);
  assert.deepEqual(gates(s, 1), [2, null, 2, null, 2, null, 2, null]);
});

test('a song that plays once ends its last note at the end of the song', () => {
  const sound = soundOf();
  sound.define({ songs: { s: song({ loop: null }) } });
  assert.equal(gates(sound.library.songs.s, 0)[6], 2);
  assert.equal(sound.library.songs.s.loopSeconds, 0);
});

test('a slide in a pattern goes over one row', () => {
  const sound = soundOf();
  sound.define({ songs: { s: song({ patterns: { a: { lead: 'C4>G4 . . .' } } }) } });
  const event = sound.library.songs.s.events[0][0][0];
  assert.ok(Math.abs(event.slide - 7) < 1e-9);
  assert.equal(event.slideTime, sound.library.songs.s.rowSeconds[0]);
});

test('the checks name the field that is wrong', () => {
  const sound = soundOf();
  const fails = (data, pattern) => assert.throws(() => sound.define(data), pattern);
  fails({ effects: { e: { level: 'loud', wave: 'pulse25', note: 'A4', length: 0.1 } } }, /effects\.e\.level/);
  fails({ effects: { e: { level: 'ui', wave: 'pulse25', note: 'A4', length: 0.1, lenght: 1 } } }, /unknown field 'lenght'/);
  fails({ effects: { e: { level: 'ui', wave: 'pulse25', note: 'A1', length: 0.1 } } }, /below C2/);
  fails({ effects: { e: { level: 'ui', wave: 'pulse25', note: 'A3', slide: -13, length: 0.1 } } }, /below A2/);
  fails({ effects: { e: { level: 'ui', wave: 'pulse25', note: 'A4', length: 0.1, sustain: 0.5 } } }, /needs a decay/);
  fails({ effects: { e: { level: 'ui', wave: 'pulse25', note: 'A4' } } }, /needs a length/);
  fails({ effects: { e: { level: 'ui', trim: 20, wave: 'pulse25', note: 'A4', length: 0.1 } } }, /trim/);
  fails({ songs: { s: song({ patterns: { a: { lead: 'C4 .', drums: 'k . k' } } }) } }, /same number of rows/);
  fails({ songs: { s: song({ patterns: { a: { lead: 'C4 X4' } } }) } }, /'X4' is not/);
  fails({ songs: { s: song({ patterns: { a: { lead: 'G2 .' } } }) } }, /below A2/);
  fails({ songs: { s: song({ patterns: { a: { drums: 'C4 .' } } }) } }, /has no instrument/);
  fails({ songs: { s: song({ order: ['b'] }) } }, /pattern 'b'/);
  fails({ songs: { s: song({ channels: { lead: { instrument: 'lead', role: 'melody' } } }) } }, /role/);
});

test('noise may use any note: it sets the brightness', () => {
  const sound = soundOf();
  sound.define({ effects: { rumble: { level: 'impact', wave: 'noise', note: 'C2', length: 0.2 } } });
  assert.ok(sound.library.effects.rumble);
});

test('the level class gives the priority, the limit and the ducking', () => {
  const sound = soundOf();
  sound.define({ effects: { boom: { level: 'big', wave: 'noise', note: 'C6', length: 0.5 } } });
  const boom = sound.library.effects.boom;
  assert.deepEqual([boom.priority, boom.limit, boom.duck], [5, 1, 6]);
});

test('the game sound files are valid', () => {
  for (const game of ['star-catcher', 'moon-volley', 'rooftop-dash', 'paint-panic', 'pad-test']) {
    load(['kit-audio.js', `${game}/sound.js`]);
  }
});

test('docs/sound-and-feel.md has the numbers of the kit', () => {
  const { Kit } = load(['kit-audio.js', 'kit-feel.js']);
  const { STANDARD } = Kit.sound;
  const { FEEL } = Kit.feel;
  const ms = (seconds) => `${Math.round(seconds * 1000)} ms`;
  const rows = [
    ['Music loudness', `${STANDARD.music.loudness} LUFS ± ${STANDARD.music.tolerance} LU`],
    ['Music true peak', `${STANDARD.music.peak} dBFS or lower`],
    ['Effect tolerance', `± ${STANDARD.effects.tolerance} LU`],
    ['Effect true peak', `${STANDARD.effects.peak} dBFS or lower`],
    ['Peak loudness window', ms(STANDARD.effects.window)],
    ['Effects at one time', `${STANDARD.effects.maxPlaying}`],
    ['Same effect again', `${ms(STANDARD.effects.gap)} or later`],
    ['Master ceiling', `${STANDARD.ceiling} dBFS true peak`],
    ['Limiter threshold', `${STANDARD.limiterThreshold} dBFS`],
    ['Worst-case limiter reduction', `${STANDARD.mixReduction} dB or less`],
    ['High-pass', `${STANDARD.highpass} Hz`],
    ['Lowest note', `${STANDARD.lowestNote} (110 Hz); ${STANDARD.floorNote} (65 Hz) for a wave with ${STANDARD.floorShare * 100} % or less of its energy in the fundamental`],
    ['Mono sum', `${STANDARD.monoLoss} dB lost at most`],
    ['Tick of sound design', `${Math.round(Kit.sound.TICK * 1e5) / 100} ms (180 a second)`],
    ['Sub-bass', `${STANDARD.music.subBass} dB or lower`],
    ['Song loop', `${STANDARD.loop.min} to ${STANDARD.loop.max} s`],
    ['Channels in a song', `${STANDARD.maxChannels} or fewer`],
    ['Hitstop', `${ms(FEEL.hitstop.light)}, ${ms(FEEL.hitstop.medium)}, ${ms(FEEL.hitstop.heavy)}; ${ms(FEEL.hitstop.max)} at most`],
    ['Coyote time', ms(FEEL.coyote)],
    ['Jump buffer', ms(FEEL.jumpBuffer)],
    ['Input buffer', ms(FEEL.buffer)],
    ['Shake', `${FEEL.shake.max} px at most, half gone in ${ms(FEEL.shake.halfLife)}`],
    ['Flash', `${FEEL.flash.max * 100} % opacity at most, ${FEEL.flash.perSecond} in a second at most`],
  ];
  for (const [name, level] of Object.entries(STANDARD.classes)) {
    rows.push([`\`${name}\``, `${level.loudness} LUFS | ${level.priority} | ${level.limit} | ${level.duck} dB`]);
  }
  for (const [label, value] of rows) assert.ok(DOC.includes(`| ${label} | ${value} |`), `the document needs the row "| ${label} | ${value} |"`);
});
