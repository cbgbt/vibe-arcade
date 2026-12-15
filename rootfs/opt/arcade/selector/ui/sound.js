// sound.js: the sound effects of the design system.
//
// Each effect is a few short notes from an oscillator, so the kiosk needs no
// sound files. A page calls play('move') and so on. The names are in SOUNDS.

/** The loudest an effect can be, from 0 to 1. Effects are quiet: a game's sound is the show. */
const VOLUME = 0.12;

/**
 * Each effect is a list of notes: [frequency in Hz, start in seconds,
 * length in seconds, wave shape]. A second frequency makes the note slide.
 */
const SOUNDS = {
  move: [[660, 0, 0.05, 'square']],
  edge: [[150, 0, 0.09, 'square']],
  select: [[523, 0, 0.07, 'square'], [784, 0.07, 0.07, 'square'], [1047, 0.14, 0.16, 'square']],
  back: [[523, 0, 0.07, 'square'], [349, 0.07, 0.12, 'square']],
  open: [[392, 0, 0.06, 'triangle'], [523, 0.06, 0.06, 'triangle'], [659, 0.12, 0.12, 'triangle']],
  error: [[196, 0, 0.1, 'sawtooth'], [156, 0.11, 0.18, 'sawtooth']],
  wake: [[262, 0, 0.08, 'square'], [330, 0.08, 0.08, 'square'], [392, 0.16, 0.08, 'square'], [523, 0.24, 0.22, 'square']],
  launch: [[[220, 1760], 0, 0.42, 'sawtooth']],
  ok: [[784, 0, 0.08, 'triangle'], [1175, 0.08, 0.2, 'triangle']],
};

let context = null;
let output = null;

/** Make the audio output on first use; a browser can refuse until the first input. */
function ready() {
  if (!context) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return false;
    context = new Context();
    output = context.createGain();
    output.gain.value = VOLUME;
    output.connect(context.destination);
  }
  if (context.state === 'suspended') context.resume().catch(() => {});
  return true;
}

/** Play one effect by name. An unknown name or a browser without audio does nothing. */
export function play(name) {
  const notes = SOUNDS[name];
  if (!notes || !ready()) return;
  const now = context.currentTime;
  for (const [pitch, start, length, shape] of notes) {
    const [from, to] = Array.isArray(pitch) ? pitch : [pitch, pitch];
    const tone = context.createOscillator();
    const level = context.createGain();
    tone.type = shape;
    tone.frequency.setValueAtTime(from, now + start);
    if (to !== from) tone.frequency.exponentialRampToValueAtTime(to, now + start + length);
    level.gain.setValueAtTime(0.0001, now + start);
    level.gain.linearRampToValueAtTime(1, now + start + 0.005);
    level.gain.exponentialRampToValueAtTime(0.0001, now + start + length);
    tone.connect(level).connect(output);
    tone.start(now + start);
    tone.stop(now + start + length + 0.02);
  }
}

/** The names of the effects. */
export const soundNames = Object.keys(SOUNDS);
