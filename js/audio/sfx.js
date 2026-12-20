// Sound effects made with the Web Audio API (no audio files).
// Soft, rounded sounds: sine/triangle tones with gentle envelopes.
import { S, save } from '../state.js';

export const SFX = {
  ctx: null, master: null, voice: null, noise: null,

  // Must be called from a tap (browsers only allow audio after a user gesture).
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = S.muted ? 0 : 0.5;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp); comp.connect(this.ctx.destination);
    this.voice = this.ctx.createGain();          // the voice is never muted
    this.voice.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 0.6, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
  },

  setMuted(m) { S.muted = m; save(); if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.02); },

  tone(freq, dur, { type = 'sine', vol = 0.25, when = 0, to = null, attack = 0.008 } = {}) {
    if (!this.ctx || S.muted) return;
    const t = this.ctx.currentTime + when, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  noiseBurst(dur, freq, vol, when = 0, q = 1.5) {
    if (!this.ctx || S.muted) return;
    const t = this.ctx.currentTime + when, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.05);
  },

  tap()   { this.tone(880, 0.07, { type: 'sine', vol: 0.14, to: 1200 }); },   // soft tone only (no hiss)
  key()   { this.tone(1300, 0.04, { type: 'sine', vol: 0.09 }); },
  coin()  { this.tone(1318.5, 0.12, { type: 'triangle', vol: 0.18 }); this.tone(1975.5, 0.4, { type: 'triangle', vol: 0.16, when: 0.07 }); },
  right() { [659.3, 830.6, 987.8].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', vol: 0.15, when: i * 0.07 })); },
  boing() { this.tone(260, 0.38, { type: 'sine', vol: 0.22, to: 150 }); this.tone(390, 0.25, { type: 'sine', vol: 0.06, to: 220, when: 0.02 }); },
  win()   { [523.3, 659.3, 784, 1046.5].forEach((f, i) => this.tone(f, 0.5, { type: 'triangle', vol: 0.16, when: i * 0.11 })); this.tone(1568, 0.8, { type: 'sine', vol: 0.08, when: 0.46 }); },
  whoosh() {
    if (!this.ctx || S.muted) return;
    const t = this.ctx.currentTime, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2200, t + 0.45);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 0.55);
  },
  horn()  { this.tone(392, 0.16, { type: 'triangle', vol: 0.14 }); this.tone(494, 0.16, { type: 'triangle', vol: 0.1 }); this.tone(392, 0.22, { type: 'triangle', vol: 0.14, when: 0.2 }); this.tone(494, 0.22, { type: 'triangle', vol: 0.1, when: 0.2 }); },
  tick(i) { this.tone(500 + i * 35, 0.05, { type: 'sine', vol: 0.08 }); }
};
