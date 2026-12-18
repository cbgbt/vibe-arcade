// sound.js: the sound effects of the design system.
//
// Each effect is a few short notes from an oscillator, so the kiosk needs no
// sound files. A page calls play('move') and so on. The names are in SOUNDS.
//
// Levels: each effect has its own trim, so that every effect of the menu has
// the loudness of the `ui` level class of the games' sound standard
// (docs/sound-and-feel.md): going from the menu into a game is not a jump in
// loudness. scripts/measure-audio.mjs renders each effect with schedule()
// and fails one that is off its target. The menu has no mixer and no limiter:
// it plays one short effect at a time, and each one stays below -2 dBFS.

/** The loudness of every menu effect (LUFS, peak loudness over 100 ms): the `ui` class of the games. */
export const LOUDNESS = -18;

/** The gain of a menu effect at trim 0. */
const BASE_GAIN = 0.5;

/**
 * Each effect is a trim in dB and a list of notes: [frequency in Hz, start
 * in seconds, length in seconds, wave shape]. A second frequency makes the
 * note slide.
 */
const SOUNDS = {
  move: { trim: 3.1, notes: [[660, 0, 0.05, 'square']] },
  edge: { trim: 2.3, notes: [[150, 0, 0.09, 'square']] },
  select: { trim: -2.9, notes: [[523, 0, 0.07, 'square'], [784, 0.07, 0.07, 'square'], [1047, 0.14, 0.16, 'square']] },
  back: { trim: -1.6, notes: [[523, 0, 0.07, 'square'], [349, 0.07, 0.12, 'square']] },
  open: { trim: 2.3, notes: [[392, 0, 0.06, 'triangle'], [523, 0.06, 0.06, 'triangle'], [659, 0.12, 0.12, 'triangle']] },
  error: { trim: 4.5, notes: [[196, 0, 0.1, 'sawtooth'], [156, 0.11, 0.18, 'sawtooth']] },
  wake: { trim: -2.5, notes: [[262, 0, 0.08, 'square'], [330, 0.08, 0.08, 'square'], [392, 0.16, 0.08, 'square'], [523, 0.24, 0.22, 'square']] },
  launch: { trim: 0.7, notes: [[[220, 1760], 0, 0.42, 'sawtooth']] },
  ok: { trim: 0.7, notes: [[784, 0, 0.08, 'triangle'], [1175, 0.08, 0.2, 'triangle']] },
};

let context = null;

/** Make the audio context on first use; a browser can refuse until the first input. */
function ready() {
  if (!context) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return false;
    context = new Context();
  }
  if (context.state === 'suspended') context.resume().catch(() => {});
  return true;
}

/**
 * Put the effect `name` on the clock of `audio` (an AudioContext or an
 * OfflineAudioContext) at time `at`, into `destination`. The meter uses it
 * to render an effect. An unknown name does nothing.
 */
export function schedule(audio, destination, name, at) {
  const sound = SOUNDS[name];
  if (!sound) return;
  const output = audio.createGain();
  output.gain.value = BASE_GAIN * 10 ** (sound.trim / 20);
  output.connect(destination);
  let end = at;
  for (const [pitch, start, length, shape] of sound.notes) {
    const [from, to] = Array.isArray(pitch) ? pitch : [pitch, pitch];
    const tone = audio.createOscillator();
    const level = audio.createGain();
    tone.type = shape;
    tone.frequency.setValueAtTime(from, at + start);
    if (to !== from) tone.frequency.exponentialRampToValueAtTime(to, at + start + length);
    level.gain.setValueAtTime(0.0001, at + start);
    level.gain.linearRampToValueAtTime(1, at + start + 0.005);
    level.gain.exponentialRampToValueAtTime(0.0001, at + start + length);
    tone.connect(level).connect(output);
    tone.start(at + start);
    tone.stop(at + start + length + 0.02);
    end = Math.max(end, at + start + length + 0.02);
  }
  setTimeoutSafe(() => output.disconnect(), (end - audio.currentTime + 0.1) * 1000);
}

/** Run `action` later on a page; an offline render has no need to clean up. */
function setTimeoutSafe(action, ms) {
  if (typeof setTimeout === 'function') setTimeout(action, Math.max(0, ms));
}

/** Play one effect by name. An unknown name or a browser without audio does nothing. */
export function play(name) {
  if (!SOUNDS[name] || !ready()) return;
  try {
    schedule(context, context.destination, name, context.currentTime);
  } catch (error) {
    console.error('menu sound failed', error);
  }
}

/** The names of the effects. */
export const soundNames = Object.keys(SOUNDS);

/** The length in seconds of each effect, for a render. */
export const soundLengths = Object.fromEntries(Object.entries(SOUNDS)
  .map(([name, sound]) => [name, Math.max(...sound.notes.map(([, start, length]) => start + length)) + 0.02]));
