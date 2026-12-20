// Confetti and flying coins, drawn on a 2D canvas over the game (window pixels).
import { $, STAGE } from './ui/dom.js';

const COLS = ['#e2554f', '#f2b84b', '#2a9d8f', '#2f6fde', '#ee8a3c', '#7fb069', '#fbf8f2'];

export const FX = {
  cv: $('fx'), ctx: null, dpr: 1, parts: [], coins: [], onCoin: null,
  resize() {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.cv.width = innerWidth * this.dpr; this.cv.height = innerHeight * this.dpr;
    this.ctx = this.cv.getContext('2d');
  },
  confetti(x, y, n = 60, power = 1) {
    const s = STAGE.scale;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = (8 + Math.random() * 12) * power * s;
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
        w: (7 + Math.random() * 7) * s, h: (4 + Math.random() * 5) * s, col: COLS[i % COLS.length], life: 1.8 + Math.random(), flip: Math.random() * 6 });
    }
  },
  rain(n = 12) { for (let i = 0; i < n; i++) setTimeout(() => this.confetti(Math.random() * innerWidth, -20, 12, 0.35), i * 110); },
  coin(x, y) {
    const t = $('coinChip');
    let tx = x, ty = 30;
    if (t) { const r = t.getBoundingClientRect(); tx = r.left + 26 * STAGE.scale; ty = r.top + r.height / 2; }
    this.coins.push({ sx: x, sy: y, tx, ty, t: 0, x, y });
  },
  update(dt) {
    const g = 0.42 * STAGE.scale;
    for (const p of this.parts) { p.vy += g; p.vx *= 0.985; p.vy *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.flip += 0.2; p.life -= dt; }
    this.parts = this.parts.filter(p => p.life > 0 && p.y < innerHeight + 50);
    for (const c of this.coins) {
      c.t = Math.min(1, c.t + dt / 0.75);
      const e = c.t * c.t * (3 - 2 * c.t);
      c.x = c.sx + (c.tx - c.sx) * e;
      c.y = c.sy + (c.ty - c.sy) * e - Math.sin(c.t * Math.PI) * 110 * STAGE.scale;
    }
    const n = this.coins.length;
    this.coins = this.coins.filter(c => c.t < 1);
    for (let i = this.coins.length; i < n; i++) this.onCoin?.();
  },
  draw() {
    const c = this.ctx; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of this.parts) {
      c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.scale(1, Math.abs(Math.cos(p.flip)) * 0.8 + 0.2);
      c.globalAlpha = Math.min(1, p.life * 1.5); c.fillStyle = p.col;
      c.beginPath(); c.roundRect(-p.w / 2, -p.h / 2, p.w, p.h, p.h / 3); c.fill(); c.restore();
    }
    for (const k of this.coins) {
      const r = 17 * STAGE.scale;
      c.save(); c.translate(k.x, k.y); c.scale(Math.abs(Math.cos(k.t * 9)) * 0.75 + 0.25, 1);
      const gr = c.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      gr.addColorStop(0, '#ffe39a'); gr.addColorStop(1, '#e0a22e');
      c.fillStyle = gr; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
      c.strokeStyle = 'rgba(160,100,10,.55)'; c.lineWidth = 2 * STAGE.scale; c.beginPath(); c.arc(0, 0, r * 0.66, 0, 7); c.stroke();
      c.restore();
    }
  }
};
