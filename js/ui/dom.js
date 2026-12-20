// Small DOM helpers used by every screen.
import { SFX } from '../audio/sfx.js';

export const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export function el(tag, cls, parent, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  if (parent) parent.appendChild(e);
  return e;
}
export function place(e, x, y, w, h) {
  e.style.left = x + 'px'; e.style.top = y + 'px';
  if (w != null) e.style.width = w + 'px';
  if (h != null) e.style.height = h + 'px';
  return e;
}
export function replay(e, cls) { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); }

// Make anything tappable (press animation + soft click). Disabled elements ignore taps.
export function onTap(e, fn, { sound = true } = {}) {
  e.addEventListener('click', ev => {
    ev.stopPropagation();
    if (e.classList.contains('disabled')) return;
    SFX.init(); replay(e, 'press'); if (sound) SFX.tap();
    fn(ev);
  });
  return e;
}
export function button(parent, label, { color = '', icon = '', size = '', silent = false } = {}, fn) {
  const b = el('button', `btn ${color} ${size}`.trim(), parent, (icon || '') + (label ? `<span>${label}</span>` : ''));
  b.type = 'button';
  return onTap(b, fn, { sound: !silent });
}

let toastTimer = 0;
export function toast(msg, ms = 2800) {
  const t = $('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms);
}

// Stage scaling: the UI is designed at 1280x720 and scaled to fit the window.
export const STAGE = { w: 1280, h: 720, scale: 1, left: 0, top: 0 };
export function fitStage() {
  const W = innerWidth, H = innerHeight, s = Math.min(W / STAGE.w, H / STAGE.h);
  STAGE.scale = s; STAGE.left = Math.round((W - STAGE.w * s) / 2); STAGE.top = Math.round((H - STAGE.h * s) / 2);
  const st = $('stage');
  st.style.transform = `translate(${STAGE.left}px, ${STAGE.top}px) scale(${s})`;
}
// Convert between stage units and window pixels.
export const toWindow = (x, y) => [STAGE.left + x * STAGE.scale, STAGE.top + y * STAGE.scale];
export const centreOf = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
