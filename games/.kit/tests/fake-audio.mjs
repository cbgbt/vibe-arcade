// fake-audio.mjs: a small Web Audio context for the tests, with only the
// calls that Chromium and Firefox both have (no cancelAndHoldAtTime). It
// records every call on an AudioParam, so a test can read the schedule.

/** Make an AudioParam that records its calls in `log` as [name, value, time]. */
function param(log, name, value = 0) {
  const calls = [];
  const record = (kind) => (v, t, c) => { calls.push([kind, v, t, c]); log.push([name, kind, v, t]); };
  return {
    value, calls,
    setValueAtTime: record('set'),
    linearRampToValueAtTime: record('ramp'),
    setTargetAtTime: record('target'),
    cancelScheduledValues: (t) => { calls.push(['cancel', null, t]); log.push([name, 'cancel', null, t]); },
  };
}

/** Make a node that connects and has the params `names`. */
function node(log, kind, names = {}) {
  const n = { kind, inputs: [], connect(to) { (to.inputs || []).push(n); return to; }, disconnect() {} };
  for (const [key, value] of Object.entries(names)) n[key] = param(log, `${kind}.${key}`, value);
  return n;
}

/**
 * Make a fake AudioContext class. `options.failOn` names a method that throws.
 * Each instance has `log` (all param calls) and `started` (each source start: { kind, time, node }).
 */
export function fakeAudioContext(options = {}) {
  return class FakeContext {
    constructor() {
      this.log = [];
      this.started = [];
      this.currentTime = 0;
      this.sampleRate = 48000;
      this.state = 'running';
      this.destination = node(this.log, 'destination');
      FakeContext.last = this;
    }
    guard(name) { if (options.failOn === name) throw new Error(`fake ${name} failed`); }
    resume() { this.state = 'running'; return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
    createGain() { this.guard('createGain'); return node(this.log, 'gain', { gain: 1 }); }
    createDelay() { return node(this.log, 'delay', { delayTime: 0 }); }
    createStereoPanner() { return node(this.log, 'panner', { pan: 0 }); }
    createWaveShaper() { return node(this.log, 'shaper'); }
    createBiquadFilter() { return node(this.log, 'filter', { frequency: 350, Q: 1 }); }
    createDynamicsCompressor() { return node(this.log, 'compressor', { threshold: 0, knee: 0, ratio: 1, attack: 0, release: 0 }); }
    createPeriodicWave(real, imag) { return { real, imag }; }
    createBuffer(channels, length, rate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { length, sampleRate: rate, duration: length / rate, getChannelData: (c) => data[c] };
    }
    source(kind, names) {
      this.guard('start');
      const n = node(this.log, kind, names);
      n.start = (time) => this.started.push({ kind, time, node: n });
      n.stop = () => {};
      n.setPeriodicWave = (wave) => { n.wave = wave; };
      return n;
    }
    createOscillator() { return this.source('oscillator', { frequency: 440, detune: 0 }); }
    createBufferSource() { return this.source('buffer', { playbackRate: 1, detune: 0 }); }
  };
}
