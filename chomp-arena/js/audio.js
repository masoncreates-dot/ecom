'use strict';
// Audio for Chomp Arena: a synthesized soundtrack whose beat drops on every chomp,
// a player for the user's own song (muffled until a chomp opens it up), and sound effects.
// Everything goes through one master bus that feeds the speakers, the recorder and an analyser.

const midiHz = n => 440 * Math.pow(2, (n - 69) / 12);

function makeNoise(ctx, seconds) {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function makeImpulse(ctx, seconds, decay) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

function makeDrive(amount) {
  const n = 2048, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return curve;
}

class Engine {
  constructor() {
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = c.createGain();
    this.master.gain.value = 0.85;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -12;
    this.comp.knee.value = 8;
    this.comp.ratio.value = 4;
    this.comp.attack.value = 0.003;
    this.comp.release.value = 0.18;
    this.master.connect(this.comp);
    this.analyser = c.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.5;
    this.comp.connect(this.analyser);
    this.comp.connect(c.destination);
    this.recDest = c.createMediaStreamDestination();
    this.comp.connect(this.recDest);
    this.noise = makeNoise(c, 2);
    this.impulse = makeImpulse(c, 2.4, 3);
    this.driveCurve = makeDrive(3);
    this.bins = new Uint8Array(this.analyser.frequencyBinCount);
  }

  // 0..1 energy in the kick/bass range, used to pulse the visuals.
  level() {
    this.analyser.getByteFrequencyData(this.bins);
    let s = 0;
    for (let i = 1; i < 7; i++) s += this.bins[i];
    return s / (6 * 255);
  }

  noiseSrc(t, dur) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur);
    return s;
  }

  env(t, peak, attack, decay) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }

  // The hit that lands with every drop: a sub boom sweeping down plus a crash.
  boom(t, dest, size = 1) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(30, t + 1.2);
    const sh = c.createWaveShaper();
    sh.curve = this.driveCurve;
    const g = this.env(t, 1.1 * size, 0.005, 1.4);
    o.connect(sh).connect(g).connect(dest);
    o.start(t);
    o.stop(t + 1.6);

    const n = this.noiseSrc(t, 1.8);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5000, t);
    hp.frequency.exponentialRampToValueAtTime(800, t + 1.6);
    const ng = this.env(t, 0.45 * size, 0.003, 1.6);
    n.connect(hp).connect(ng).connect(dest);
  }

  // Sound effects go straight to the master, unfiltered.
  chomp(t) {
    const c = this.ctx;
    const n = this.noiseSrc(t, 0.2);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    bp.Q.value = 1.2;
    n.connect(bp).connect(this.env(t, 0.7, 0.002, 0.12)).connect(this.master);
    const o = c.createOscillator();
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
    o.connect(this.env(t, 0.6, 0.002, 0.15)).connect(this.master);
    o.start(t);
    o.stop(t + 0.2);
  }

  bounce(t, pitch) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(midiHz(pitch), t);
    o.connect(this.env(t, 0.16, 0.002, 0.12)).connect(this.master);
    o.start(t);
    o.stop(t + 0.16);
  }

  snap(t) {
    const c = this.ctx;
    const n = this.noiseSrc(t, 0.06);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    n.connect(hp).connect(this.env(t, 0.08, 0.001, 0.04)).connect(this.master);
  }

  clank(t) {
    const c = this.ctx;
    for (const f of [520, 780, 1170]) {
      const o = c.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      o.connect(this.env(t, 0.06, 0.002, 0.25)).connect(this.master);
      o.start(t);
      o.stop(t + 0.3);
    }
  }

  beep(t, pitch, long) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = 'square';
    o.frequency.value = midiHz(pitch);
    const lp = c.createBiquadFilter();
    lp.frequency.value = 3000;
    o.connect(lp).connect(this.env(t, 0.22, 0.004, long ? 0.5 : 0.18)).connect(this.master);
    o.start(t);
    o.stop(t + (long ? 0.6 : 0.25));
  }

  whistle(t) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(2300, t);
    const lfo = c.createOscillator();
    lfo.frequency.value = 38;
    const lg = c.createGain();
    lg.gain.value = 120;
    lfo.connect(lg).connect(o.frequency);
    o.connect(this.env(t, 0.18, 0.01, 0.35)).connect(this.master);
    o.start(t); lfo.start(t);
    o.stop(t + 0.4); lfo.stop(t + 0.4);
  }

  cheer(t, dur = 3) {
    const c = this.ctx;
    const n = this.noiseSrc(t, dur);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 0.6;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.3);
    g.gain.setValueAtTime(0.22, t + dur - 1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lfo = c.createOscillator();
    lfo.frequency.value = 7;
    const lg = c.createGain();
    lg.gain.value = 0.06;
    lfo.connect(lg).connect(g.gain);
    n.connect(bp).connect(g).connect(this.master);
    lfo.start(t);
    lfo.stop(t + dur);
  }
}

// Built-in tracks. Notes are MIDI numbers; null is a rest.
const STYLES = {
  anthem: {
    name: 'Festival anthem',
    bpm: 126,
    chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]],
    lead: [
      [76, null, null, 76, null, null, 76, null, 79, null, 76, null, 74, null, 72, null],
      [72, null, null, 72, null, null, 72, null, 74, null, 72, null, 69, null, 72, null],
      [72, null, null, 72, null, null, 72, null, 76, null, 74, null, 72, null, 71, null],
      [71, null, null, 71, null, null, 74, null, 71, null, 67, null, 71, null, 74, null],
    ],
  },
  phonk: {
    name: 'Drift phonk',
    bpm: 140,
    roots: [37, 37, 33, 35],
    chords: [[61, 64, 68], [61, 64, 68], [57, 61, 64], [59, 63, 66]],
    bell: [
      [73, null, 73, null, 73, null, 76, null, null, 78, null, 76, 73, null, 71, null],
      [73, null, 73, null, 73, null, 76, null, null, 78, null, 76, 73, null, 71, null],
      [80, null, 80, null, 78, null, 76, null, null, 78, null, 76, 73, null, 71, null],
      [73, null, 76, null, 78, null, 80, null, 78, null, 76, null, 73, 71, 73, null],
    ],
  },
  tropical: {
    name: 'Tropical bounce',
    bpm: 112,
    chords: [[62, 65, 69], [58, 62, 65], [60, 64, 67], [57, 60, 64]],
    lead: [
      [74, null, 77, null, 74, null, 72, 74, null, null, 69, null, 72, null, 74, null],
      [74, null, 77, null, 74, null, 72, 74, null, null, 77, null, 79, null, 77, null],
      [76, null, 79, null, 76, null, 74, 72, null, null, 72, null, 74, null, 76, null],
      [76, null, 72, null, 69, null, 72, 73, null, null, 76, null, 73, null, 69, null],
    ],
  },
};

class Synth {
  constructor(eng, styleKey) {
    this.e = eng;
    this.key = styleKey;
    this.st = STYLES[styleKey];
    const c = eng.ctx;
    this.spb = 60 / this.st.bpm;
    this.six = this.spb / 4;
    this.out = c.createGain();
    this.out.gain.value = 0.0001;
    this.out.connect(eng.master);
    this.filter = c.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = 1.2;
    this.filter.frequency.value = 700;
    this.filter.connect(this.out);
    this.bus = c.createGain();
    this.bus.connect(this.filter);
    this.duck = c.createGain();
    this.duck.connect(this.bus);
    this.verb = c.createConvolver();
    this.verb.buffer = eng.impulse;
    this.send = c.createGain();
    this.send.gain.value = 0.35;
    this.send.connect(this.verb).connect(this.bus);
    this.voices = [];
    this.mode = 'idle';
  }

  start(at) {
    this.gridStart = at;
    this.step = 0;
    this.mode = 'build';
    this.buildFrom = 0;
    this.dropSteps = 0;
    this.out.gain.setValueAtTime(0.0001, at);
    this.out.gain.exponentialRampToValueAtTime(0.9, at + 0.6);
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
  }

  stop(fade = 0.8) {
    const t = this.e.ctx.currentTime;
    clearInterval(this.timer);
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + fade);
    setTimeout(() => this.out.disconnect(), (fade + 0.3) * 1000);
  }

  tick() {
    const now = this.e.ctx.currentTime;
    for (;;) {
      const t = this.gridStart + this.step * this.six;
      if (t > now + 0.12) break;
      if (t >= now - 0.02) this.play(this.step, t);
      this.step++;
    }
    if (this.voices.length > 200) this.voices = this.voices.filter(v => v.end > now);
  }

  // The beat drop: cancel what is queued, restart the bar on this instant and open the filter.
  drop(bars = 2, final = false) {
    const c = this.e.ctx;
    const t = c.currentTime + 0.01;
    for (const v of this.voices) if (v.t >= t) { try { v.g.disconnect(); } catch (e) { /* already gone */ } }
    this.voices = this.voices.filter(v => v.t < t);
    this.gridStart = t;
    this.step = 0;
    this.dropSteps = bars * 16;
    this.mode = final ? 'final' : 'drop';
    const f = this.filter.frequency;
    f.cancelScheduledValues(t);
    f.setValueAtTime(18000, t);
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setValueAtTime(1, t);
    this.e.boom(t, this.out, final ? 1.2 : 1);
    this.tick();
  }

  voice(t, dur, dest) {
    const g = this.e.ctx.createGain();
    g.connect(dest);
    this.voices.push({ g, t, end: t + dur + 0.2 });
    return g;
  }

  play(s, t) {
    if (this.mode === 'drop' || this.mode === 'final') {
      if (s < this.dropSteps) return this.dropStep(s, t, s);
      if (this.mode === 'final') { this.mode = 'outro'; this.outro(t); return; }
      this.mode = 'build';
      this.buildFrom = s;
      const f = this.filter.frequency;
      f.setValueAtTime(18000, t);
      f.exponentialRampToValueAtTime(600, t + this.spb);
    }
    if (this.mode === 'build') {
      const i = s % 16;
      const barsIn = Math.floor((s - this.buildFrom) / 16);
      if (i === 0 && s !== this.buildFrom) {
        // tension climbs while nobody has scored
        const k = Math.min(1, barsIn / 8);
        this.filter.frequency.setTargetAtTime(600 + k * 2600, t, this.spb);
        this.riser(t, this.spb * 4, 0.04 + k * 0.12);
      }
      this.buildStep(s, t);
    }
  }

  // ---------- patterns ----------
  buildStep(s, t) {
    const i = s % 16, bar = Math.floor(s / 16) % 4, st = this.st;
    const ch = st.chords[bar];
    if (this.key === 'phonk') {
      const n = st.bell[bar][i];
      if (n) this.cowbell(t, n, 0.32);
      if (i % 2 === 0) this.hat(t, 0.12, false);
      if (i === 0) this.pad(t, ch.map(x => x - 12), this.spb * 4, 0.12);
      if (i === 0 || i === 8) this.kick(t, 0.35, false);
      return;
    }
    if (i % 4 === 0) this.kick(t, 0.55, false);
    if (i === 4 || i === 12) this.clap(t, 0.35);
    if (i % 4 === 2) this.hat(t, 0.2, false);
    if (i === 0) this.pad(t, ch.map(x => x + 12), this.spb * 4, 0.16);
    if (i % 2 === 0) {
      const arp = [0, 1, 2, 1, 0, 2, 1, 2][i / 2];
      this.pluck(t, ch[arp] + 12, 0.22);
    }
  }

  dropStep(s, t) {
    const i = s % 16, bar = Math.floor(s / 16) % 4, st = this.st;
    const ch = st.chords[bar];
    if (this.key === 'phonk') {
      const root = st.roots[bar];
      if (i === 0 || i === 10) this.kick(t, 1, true);
      if (i === 0) this.bass808(t, root, this.six * 6, root);
      if (i === 7) this.bass808(t, root, this.six * 3, root + 12);
      if (i === 10) this.bass808(t, root, this.six * 6, root - 2);
      if (i === 4 || i === 12) this.clap(t, 0.85);
      if (i >= 13) { this.hat(t, 0.25, false); this.hat(t + this.six / 2, 0.18, false); }
      else this.hat(t, i % 2 ? 0.16 : 0.3, false);
      const n = st.bell[bar][i];
      if (n) this.cowbell(t, n, 0.6);
      return;
    }
    const tropical = this.key === 'tropical';
    if (i % 4 === 0) this.kick(t, 1, true);
    if (i === 4 || i === 12) this.clap(t, 0.85);
    if (tropical && (i === 3 || i === 11)) this.kick(t, 0.6, false);
    this.hat(t, i % 2 ? 0.14 : 0.26, false);
    if (i % 4 === 2) this.hat(t, 0.28, true);
    if ([2, 3, 6, 7, 10, 11, 14, 15].includes(i)) this.bass(t, ch[0] - 24, this.six * 0.9, 0.5);
    if ([0, 3, 6, 10, 12].includes(i)) this.stab(t, ch.map(x => x + 12), this.six * (tropical ? 1.2 : 1.6), tropical ? 0.18 : 0.28);
    const n = st.lead[bar][i];
    if (n) {
      if (tropical) this.pluck(t, n, 0.5, true);
      else this.stab(t, [n], this.six * 1.8, 0.35);
    }
  }

  outro(t) {
    const ch = this.st.chords[0];
    this.pad(t, ch.map(x => x + 12), this.spb * 6, 0.22);
    this.kick(t, 0.9, true);
    this.filter.frequency.setTargetAtTime(900, t, this.spb * 2);
  }

  // ---------- instruments ----------
  kick(t, vel, hard) {
    const c = this.e.ctx;
    const g = this.voice(t, 0.7, this.bus);
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(hard ? 170 : 140, t);
    o.frequency.exponentialRampToValueAtTime(hard ? 40 : 50, t + (hard ? 0.16 : 0.1));
    const a = this.e.env(t, vel, 0.003, hard ? 0.5 : 0.28);
    if (hard) {
      const sh = c.createWaveShaper();
      sh.curve = this.e.driveCurve;
      o.connect(sh).connect(a);
    } else o.connect(a);
    a.connect(g);
    o.start(t);
    o.stop(t + 0.7);
    const n = this.e.noiseSrc(t, 0.02);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    n.connect(hp).connect(this.e.env(t, vel * 0.35, 0.001, 0.015)).connect(g);
    if (hard) {
      const d = this.duck.gain;
      d.setValueAtTime(0.3, t);
      d.linearRampToValueAtTime(1, t + this.spb * 0.75);
    }
  }

  clap(t, vel) {
    const c = this.e.ctx;
    const g = this.voice(t, 0.4, this.bus);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1600;
    bp.Q.value = 0.9;
    bp.connect(g);
    const tail = this.voice(t, 0.4, this.send);
    bp.connect(tail);
    for (let k = 0; k < 3; k++) {
      const tt = t + k * 0.011;
      const n = this.e.noiseSrc(tt, 0.25);
      n.connect(this.e.env(tt, vel, 0.001, k === 2 ? 0.2 : 0.012)).connect(bp);
    }
  }

  hat(t, vel, open) {
    const c = this.e.ctx;
    const g = this.voice(t, 0.3, this.duck);
    const n = this.e.noiseSrc(t, open ? 0.3 : 0.06);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7500;
    n.connect(hp).connect(this.e.env(t, vel * 0.5, 0.001, open ? 0.22 : 0.04)).connect(g);
  }

  bass(t, midi, dur, vel) {
    const c = this.e.ctx;
    const g = this.voice(t, dur, this.duck);
    const lp = c.createBiquadFilter();
    lp.frequency.setValueAtTime(1400, t);
    lp.frequency.exponentialRampToValueAtTime(250, t + dur);
    const a = this.e.env(t, vel, 0.004, dur);
    lp.connect(a).connect(g);
    for (const [type, mul] of [['sawtooth', 1], ['square', 0.5]]) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = midiHz(midi) * mul;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  bass808(t, midi, dur, to) {
    const c = this.e.ctx;
    const g = this.voice(t, dur, this.bus);
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(midiHz(midi + 12), t);
    o.frequency.exponentialRampToValueAtTime(midiHz(midi), t + 0.03);
    if (to !== midi) o.frequency.exponentialRampToValueAtTime(midiHz(to), t + dur * 0.8);
    const sh = c.createWaveShaper();
    sh.curve = this.e.driveCurve;
    const a = c.createGain();
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(0.75, t + 0.005);
    a.gain.setValueAtTime(0.75, t + dur * 0.7);
    a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(sh).connect(a).connect(g);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  stab(t, notes, dur, vel) {
    const c = this.e.ctx;
    const g = this.voice(t, dur, this.duck);
    const s2 = this.voice(t, dur, this.send);
    const lp = c.createBiquadFilter();
    lp.frequency.setValueAtTime(5000, t);
    lp.frequency.exponentialRampToValueAtTime(900, t + dur);
    const a = this.e.env(t, vel / Math.sqrt(notes.length), 0.004, dur);
    lp.connect(a);
    a.connect(g);
    a.connect(s2);
    for (const n of notes) for (const det of [-14, 0, 14]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midiHz(n);
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  pad(t, notes, dur, vel) {
    const c = this.e.ctx;
    const g = this.voice(t, dur, this.duck);
    const s2 = this.voice(t, dur, this.send);
    const lp = c.createBiquadFilter();
    lp.frequency.value = 1500;
    const a = c.createGain();
    a.gain.setValueAtTime(0.0001, t);
    a.gain.linearRampToValueAtTime(vel / notes.length, t + dur * 0.3);
    a.gain.linearRampToValueAtTime(0.0001, t + dur);
    lp.connect(a);
    a.connect(g);
    a.connect(s2);
    for (const n of notes) for (const det of [-9, 9]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midiHz(n);
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  pluck(t, midi, vel, marimba) {
    const c = this.e.ctx;
    const g = this.voice(t, 0.4, this.duck);
    const s2 = this.voice(t, 0.4, this.send);
    const a = this.e.env(t, vel, 0.002, marimba ? 0.3 : 0.2);
    a.connect(g);
    a.connect(s2);
    const types = marimba ? [['sine', 1], ['sine', 4]] : [['triangle', 1], ['square', 2]];
    for (const [type, mul] of types) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = midiHz(midi) * mul;
      const m = c.createGain();
      m.gain.value = mul === 1 ? 1 : 0.15;
      o.connect(m).connect(a);
      o.start(t);
      o.stop(t + 0.4);
    }
  }

  cowbell(t, midi, vel) {
    const c = this.e.ctx;
    const g = this.voice(t, 0.35, this.duck);
    const s2 = this.voice(t, 0.35, this.send);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = midiHz(midi) * 2;
    bp.Q.value = 2.5;
    const a = this.e.env(t, vel, 0.002, 0.28);
    bp.connect(a);
    a.connect(g);
    a.connect(s2);
    for (const mul of [1, 1.48]) {
      const o = c.createOscillator();
      o.type = 'square';
      o.frequency.value = midiHz(midi) * mul;
      o.connect(bp);
      o.start(t);
      o.stop(t + 0.35);
    }
  }

  riser(t, dur, vel) {
    const c = this.e.ctx;
    const g = this.voice(t, dur, this.out);
    const n = this.e.noiseSrc(t, dur);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2;
    bp.frequency.setValueAtTime(400, t);
    bp.frequency.exponentialRampToValueAtTime(6000, t + dur);
    const a = c.createGain();
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(vel, t + dur * 0.95);
    a.gain.linearRampToValueAtTime(0, t + dur);
    n.connect(bp).connect(a).connect(g);
  }
}

// The user's own song: plays muffled, and every chomp throws the filter wide open.
class SongTrack {
  constructor(eng, buffer, opts) {
    this.e = eng;
    this.buffer = buffer;
    this.offset = Math.min(opts.offset || 0, Math.max(0, buffer.duration - 1));
    this.hold = opts.hold || 3;
    this.muffle = opts.muffle !== false;
    this.spb = 60 / (opts.bpm || 120);
    const c = eng.ctx;
    this.out = c.createGain();
    this.out.gain.value = 0.0001;
    this.out.connect(eng.master);
    this.filter = c.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = 1.4;
    this.filter.frequency.value = this.muffle ? 650 : 20000;
    this.filter.connect(this.out);
  }

  start(at) {
    const src = this.src = this.e.ctx.createBufferSource();
    src.buffer = this.buffer;
    src.loop = true;
    src.loopStart = this.offset;
    src.loopEnd = this.buffer.duration;
    src.connect(this.filter);
    src.start(at, this.offset);
    this.out.gain.setValueAtTime(0.0001, at);
    this.out.gain.exponentialRampToValueAtTime(this.muffle ? 0.75 : 0.9, at + 0.4);
  }

  drop(bars, final) {
    const t = this.e.ctx.currentTime + 0.01;
    const f = this.filter.frequency, gn = this.out.gain;
    f.cancelScheduledValues(t);
    gn.cancelScheduledValues(t);
    f.setValueAtTime(20000, t);
    gn.setValueAtTime(1, t);
    this.e.boom(t, this.e.master, final ? 1 : 0.8);
    if (this.muffle && !final) {
      f.setValueAtTime(20000, t + this.hold);
      f.exponentialRampToValueAtTime(650, t + this.hold + 0.5);
      gn.setValueAtTime(1, t + this.hold);
      gn.linearRampToValueAtTime(0.75, t + this.hold + 0.5);
    }
  }

  stop(fade = 0.8) {
    const t = this.e.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + fade);
    try { this.src.stop(t + fade + 0.05); } catch (e) { /* not started */ }
    setTimeout(() => this.out.disconnect(), (fade + 0.3) * 1000);
  }
}
