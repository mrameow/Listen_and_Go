/* =========================================================================
   SCREENS  -  title, name, map, Level 1, Level 2, Level 3, trophies.
   Each screen builds its own UI inside #ui and tells the 3D world which
   camera shot to use. Text is simple English for A1-A2 learners.
   ========================================================================= */
import { Vector3 } from 'three';
import { WORDS, LEVEL2_QUESTIONS, L3_PEOPLE, L3_PLACES, SETTINGS, cap, learnSentence, practiceSentence, quizSentence } from '../content.js';
import { S, save, resetState, totalStars } from '../state.js';
import { SFX } from '../audio/sfx.js';
import { Voice } from '../audio/voice.js';
import { FX } from '../fx.js';
import { PWA } from '../pwa.js';
import { THUMBS } from '../three/thumbs.js';
import { ICON, starsHTML } from './icons.js';
import { $, el, place, onTap, button, toast, esc, shuffle, replay, centreOf, STAGE } from './dom.js';

let G = null;                 // { world, captain }
const ui = $('ui'), hudEl = $('hud'), anchorsEl = $('anchors');
const wordOf = k => WORDS.find(w => w.key === k);
const N2 = LEVEL2_QUESTIONS.length;

/* ---------- screen router ---------- */
let token = 0, keyHandler = null, pickHandler = null, anchors = [], cleanup = [];
const Screens = {};
export function initScreens(ctx) { G = ctx; buildHud(); document.addEventListener('keydown', e => keyHandler?.(e)); }
export function show(name, ...args) {
  token++; Voice.stop(); keyHandler = null; pickHandler = null;
  cleanup.forEach(f => f()); cleanup = [];
  FX.parts = [];   // drop old confetti
  anchors = []; anchorsEl.innerHTML = '';
  ui.innerHTML = '';
  G.world.setFree(false); G.world.setFleet(false); G.world.ambient = true; G.world.showParked(false); G.world.showBus(false);
  G.captain.quiet(); G.captain.react('idle');
  Screens[name](...args);
}
const later = (fn, ms) => { const t = token; setTimeout(() => { if (t === token) fn(); }, ms); };
export const pick = (x, y) => pickHandler?.(x, y);

// Labels that stick to a 3D point (updated every frame).
function anchor(html, cls, getPos, onClick) {
  const e = el('div', 'anchor', anchorsEl); const inner = el('div', cls, e, html);
  if (onClick) onTap(inner, onClick, { sound: false });
  anchors.push({ e, getPos }); return inner;
}
export function updateAnchors() {
  for (const a of anchors) {
    const p = a.getPos(); if (!p) { a.e.style.display = 'none'; continue; }
    const s = G.world.project(p);
    a.e.style.display = s.front ? '' : 'none';
    a.e.style.transform = `translate(${s.x}px, ${s.y}px) scale(${STAGE.scale})`;
  }
}

/* ---------- HUD ---------- */
function buildHud() {
  hudEl.innerHTML = '';
  el('div', 'hchip title', hudEl).id = 'hudTitle';
  el('div', 'hchip', hudEl, ICON.star + '<span></span>').id = 'starChip';
  el('div', 'hchip', hudEl, ICON.coin + '<span></span>').id = 'coinChip';
  el('div', '', hudEl).id = 'hudMid';
  const snd = el('button', 'hbtn', hudEl); snd.id = 'soundBtn'; snd.setAttribute('aria-label', 'Sound effects on or off');
  onTap(snd, () => { SFX.setMuted(!S.muted); refreshHud(); toast(S.muted ? 'Sound effects off' : 'Sound effects on'); });
  // Home: goes to the map, or (on the map) back to the title screen.
  const home = el('button', 'hbtn', hudEl, ICON.home); home.id = 'homeBtn'; home.setAttribute('aria-label', 'Map');
  onTap(home, () => show(home.dataset.to || 'map'));
  FX.onCoin = () => { shownCoins = Math.min(S.coins, shownCoins + 1); refreshHud(true); SFX.coin(); };
}
let shownCoins = null;
function refreshHud(bump) {
  if (shownCoins === null) shownCoins = S.coins;
  if (!bump) shownCoins = S.coins - FX.coins.length;
  $('starChip').querySelector('span').textContent = totalStars();
  $('coinChip').querySelector('span').textContent = Math.max(0, shownCoins);
  if (bump) replay($('coinChip'), 'bump');
  $('soundBtn').innerHTML = S.muted ? ICON.mute : ICON.sound;
}
// home: 'map' (default), 'title', or false to hide the button.
function hud(visible, title = '', home = 'map') {
  hudEl.classList.toggle('hidden', !visible);
  $('hudTitle').textContent = title; $('hudMid').innerHTML = '';
  const hb = $('homeBtn'); hb.style.display = home ? '' : 'none';
  hb.dataset.to = home || 'map'; hb.setAttribute('aria-label', home === 'title' ? 'Main screen' : 'Map');
  refreshHud();
}
function addCoin(fromEl) { S.coins++; save(); const [x, y] = centreOf(fromEl); FX.coin(x, y); }

/* ---------- shared pieces ---------- */
function panel(cls, x, y, w, h) { return place(el('div', 'panel ' + cls, ui), x, y, w, h); }
function listenButtons(parent, get) {
  // No tap sound on these two: the voice starts at once and a click would blur its first sound.
  const a = button(parent, 'Listen', { color: 'blue', size: 'round', icon: ICON.speaker, silent: true }, () => { const it = get(); if (it) Voice.say(it.text, { key: it.key, button: a }); });
  const b = button(parent, 'Slowly', { color: 'orange', size: 'round', icon: ICON.turtle, silent: true }, () => { const it = get(); if (it) Voice.say(it.text, { key: it.key, slow: true, button: b }); });
  return { listen: a, slow: b };
}
function card(parent, key, { label = false, cls = '' } = {}) {
  const c = el('div', 'card ' + cls + (label ? ' show' : ''), parent, `<img alt="" src="${THUMBS[key] || ''}"><div class="lbl">${esc(wordOf(key).word)}</div>`);
  c.dataset.key = key; return c;
}
function mark(c, good) { c.insertAdjacentHTML('beforeend', `<div class="mark ${good ? 'good' : 'bad'}">${good ? ICON.check : ICON.cross}</div>`); }
function quizPanel() {
  const p = panel('quiz', 452, 92, 808, 612);
  const head = el('div', 'qhead', p), title = el('div', 'h2', head), dots = el('div', 'dots', head);
  const body = el('div', 'qbody', p), left = el('div', 'qleft', body), grid = el('div', 'grid2', body);
  const foot = el('div', 'qfoot', p);
  return { p, title, dots, left, grid, foot };
}
function hint(parent, text) { el('div', 'hint muted', parent, text).style.cssText = 'flex:1;text-align:center;font-size:22px'; }
const fullWindowConfetti = (e, n = 50) => { const [x, y] = centreOf(e); FX.confetti(x, y, n); };

/* =========================================================================
   TITLE
   ========================================================================= */
Screens.title = () => {
  hud(false);
  G.world.setShot('title');
  el('div', 'stage-tap', ui);
  const wm = el('div', 'wordmark', ui, '<h1>Listen <span>&amp;</span> Go!</h1><p>A listening game about transport</p>');
  wm.querySelector('h1').innerHTML = 'Listen and <span>Go!</span>';
  const act = el('div', 'title-actions', ui);
  const start = () => {
    SFX.init(); SFX.horn();
    try { if (PWA.isInstalled() || matchMedia('(pointer: coarse)').matches) { document.documentElement.requestFullscreen?.().catch(() => {}); screen.orientation?.lock?.('landscape').catch(() => {}); } } catch (e) {}
    show(S.name ? 'map' : 'name');
  };
  button(act, 'Tap to start', { color: 'start', icon: ICON.play }, start);
  const ib = el('div', 'row', act); ib.style.gap = '12px';
  const drawInstall = () => {
    ib.innerHTML = '';
    const m = PWA.mode();
    if (m === 'prompt') button(ib, 'Install app', { color: 'light', size: 'small', icon: ICON.download }, async () => { if (await PWA.install()) toast('Installed! Open it from your home screen.'); });
    if (m === 'ios') button(ib, 'Install app', { color: 'light', size: 'small', icon: ICON.download }, () => iosHelp());
  };
  drawInstall(); cleanup.push(PWA.onChange(drawInstall));
  ui.querySelector('.stage-tap').addEventListener('click', start);
  G.captain.place(40, 452, 'right');
  later(() => G.captain.say('Hi! I am <b>Captain Go</b>.'), 700);
};
function iosHelp() {
  const sh = el('div', 'sheet', ui), p = el('div', 'panel col', sh);
  p.style.cssText = 'width:560px;padding:30px;gap:16px;align-items:center;text-align:center';
  el('div', 'h2', p, 'Install on iPhone or iPad');
  el('div', 'muted', p, `1. Tap the <b>Share</b> button ${ICON.share.replace('<svg', '<svg style="display:inline;width:24px;height:24px;vertical-align:-4px"')}<br>2. Tap <b>Add to Home Screen</b>`).style.fontSize = '24px';
  button(p, 'OK', { color: '' }, () => sh.remove());
}

/* =========================================================================
   NAME (on-screen keyboard)
   ========================================================================= */
function keyboardForm(parent, fields, okLabel, onOk) {
  let active = Math.max(0, fields.findIndex(f => !f.value));   // start on the first empty box
  const box = el('div', 'fields', parent);
  const vals = fields.map((f, i) => {
    const w = el('div', 'field', box); w.style.flex = f.flex || 1;
    el('div', 'flabel', w, esc(f.label)); const v = el('div', 'fval', w);
    onTap(w, () => { active = i; refresh(); }, { sound: false });
    return v;
  });
  const kb = el('div', 'kb', parent);
  ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].forEach((r, ri) => {
    const row = el('div', 'krow', kb);
    r.split('').forEach(ch => onTap(el('div', 'key', row, ch), () => type(ch), { sound: false }));
    if (ri === 3) { onTap(el('div', 'key wide', row, 'space'), () => type(' '), { sound: false }); onTap(el('div', 'key wide del', row, 'delete'), () => type('DEL'), { sound: false }); }
  });
  const ok = button(parent, okLabel, { icon: ICON.arrow }, () => { if (valid()) onOk(fields.map(f => f.value.trim())); });
  const valid = () => fields.every(f => !f.required || f.value.trim());
  function type(ch) {
    SFX.key();
    const f = fields[active];
    if (ch === 'DEL') f.value = f.value.slice(0, -1);
    else if (ch === ' ') { if (f.value && !f.value.endsWith(' ') && f.value.length < f.max) f.value += ' '; }
    else if (f.value.length < f.max) f.value += (!f.value || f.value.endsWith(' ')) ? ch.toUpperCase() : ch.toLowerCase();
    refresh();
  }
  function refresh() { vals.forEach((v, i) => { v.textContent = fields[i].value; v.parentNode.classList.toggle('active', i === active); }); ok.classList.toggle('disabled', !valid()); }
  keyHandler = e => {
    if (e.key === 'Backspace') { e.preventDefault(); type('DEL'); }
    else if (e.key === 'Enter') { if (valid()) onOk(fields.map(f => f.value.trim())); }
    else if (e.key === 'Tab') { e.preventDefault(); active = (active + 1) % fields.length; refresh(); }
    else if (e.key === ' ') type(' ');
    else if (/^[a-z0-9]$/i.test(e.key)) type(e.key);
  };
  refresh();
}
Screens.name = () => {
  hud(false);
  G.world.setShot('title');
  const p = panel('col', 290, 34, 900, 652); p.style.cssText += ';padding:26px 30px;gap:16px;align-items:center';
  el('div', 'h1', p, 'What is your name?');
  keyboardForm(p, [{ label: 'My name', value: S.name, max: 14, required: true, flex: 2 }, { label: 'My class', value: S.cls, max: 10 }], "Let's go", v => {
    S.name = v[0]; S.cls = v[1]; save(); SFX.win(); show('map');
  });
  G.captain.place(40, 452, 'top'); G.captain.say('Tap the letters.');
};

/* =========================================================================
   LEVEL MAP  (the bus drives between three bus stops)
   ========================================================================= */
Screens.map = () => {
  hud(true, 'Map', 'title');
  const w = G.world;
  w.setShot('map');
  const cur = Math.min(2, S.lastStop || 0);
  w.showBus(true, cur);
  const info = [
    { label: 'Learn', open: true, stars: S.l1Stars, go: 'l1' },
    { label: 'Answer', open: S.l1Done, stars: S.l2BestStars, go: 'l2' },
    { label: 'Make a quiz', open: S.l2Done, stars: S.l3Done ? 3 : 0, go: 'l3names' }
  ];
  let moving = false;
  info.forEach((s, i) => {
    const html = `<div class="disc">${i + 1}${s.open ? '' : `<div class="lock">${ICON.lock}</div>`}</div><div class="tag"><b>${s.label}</b><div class="st">${starsHTML(s.stars, 20)}</div></div><div class="pin"></div>`;
    const m = anchor(html, 'stopmark' + (s.open ? ' open' : ' locked') + (i === cur ? ' here' : ''), () => w.stops[i].anchor, async () => {
      if (moving) return;
      if (!s.open) { replay(m, 'shake'); SFX.boing(); G.captain.say(`Finish Level ${i} first!`, 'confused'); return; }
      moving = true; SFX.tap(); SFX.horn(); S.lastStop = i; save();
      G.captain.say(`Let's go to Level ${i + 1}!`, 'happy');
      await w.driveBusTo(i);
      later(() => show(s.go), 250);
    });
  });
  const tb = button(ui, 'Trophies', { color: 'sun', icon: ICON.trophy }, () => show('results'));
  place(tb, 28, 620);
  const fr = button(ui, 'Free roam', { color: 'blue', icon: ICON.compass }, () => { if (!moving) show('roam'); });
  place(fr, 266, 620);
  G.captain.place(1060, 452, 'top-r');
  G.captain.say(S.l2Done ? `Great work, ${esc(S.name)}!` : `Hi ${esc(S.name)}! Tap a bus stop.`);
};

/* =========================================================================
   FREE ROAM  -  fly around the town, tap any vehicle to hear its name
   ========================================================================= */
Screens.roam = () => {
  hud(true, 'Free roam');
  const w = G.world;
  w.setShot('roam'); w.setFleet(true);   // one of each vehicle, always moving
  w.setFree(true);
  const start = { pos: new Vector3(0, 46, 60), look: new Vector3(0, 0, 6) };
  w.freeReset(start.pos, start.look);
  if (!Array.isArray(S.roamFound)) S.roamFound = [];
  const found = new Set(S.roamFound);
  const bar = el('div', 'progress', $('hudMid'), '<i></i><span></span>');
  const upd = () => { bar.querySelector('i').style.width = `calc(${100 * found.size / WORDS.length}% - 10px)`; bar.querySelector('span').textContent = `Vehicles found: ${found.size} / ${WORDS.length}`; };
  upd();
  Voice.preloadPack('level1');

  // Found vehicles keep a small name label that travels with them.
  const labelled = new Set();
  const addLabel = key => {
    if (labelled.has(key)) return; labelled.add(key);
    const a = w.actors.find(x => x.key === key);
    anchor(`${ICON.check}${esc(wordOf(key).word)}`, 'vlabel on', () => w.fleetAnchor(key), () => hear({ key, hop: () => { if (a) a.hop = 0; }, anchor: () => w.fleetAnchor(key) }));
  };
  found.forEach(addLabel);

  let last = null;
  function hear(it) {
    const x = wordOf(it.key); last = x;
    SFX.init(); it.hop();
    Voice.say(learnSentence(x.word), { key: it.key });
    // a name tag pops up over the vehicle for a moment
    const t = token;
    if (!labelled.has(it.key)) {
      anchor(esc(x.word), 'vlabel on pop', it.anchor);
      const rec = anchors[anchors.length - 1];
      setTimeout(() => { if (t !== token) return; rec.e.remove(); anchors = anchors.filter(a => a !== rec); }, 2200);
    }
    if (!found.has(it.key)) {
      found.add(it.key); S.roamFound = [...found]; save(); upd();
      setTimeout(() => { if (t === token) addLabel(it.key); }, 2200);
      if (found.size === WORDS.length) {
        S.coins += 3; save(); SFX.win(); FX.rain(14); refreshHud();
        G.captain.say('You found all 10 vehicles!', 'happy');
      } else { SFX.coin(); G.captain.say(`<b>${esc(cap(x.word))}</b>! ${WORDS.length - found.size} more to find.`, 'happy'); }
    }
  }
  pickHandler = (cx, cy) => { const it = w.pickAny(cx, cy); if (it) hear(it); };

  // Right side: listen again, zoom, and back to the start view.
  const col = el('div', 'col', ui); place(col, 1136, 150); col.style.cssText += ';gap:16px;align-items:center';
  listenButtons(col, () => { if (!last) { G.captain.say('Tap a vehicle first!', 'confused'); return null; } return { text: learnSentence(last.word), key: last.key }; });
  const zr = el('div', 'row', col); zr.style.gap = '10px';
  const zi = button(zr, '', { color: 'light', size: 'icon', icon: ICON.plus }, () => w.freeZoom(0.7)); zi.setAttribute('aria-label', 'Zoom in');
  const zo = button(zr, '', { color: 'light', size: 'icon', icon: ICON.minus }, () => w.freeZoom(1.4)); zo.setAttribute('aria-label', 'Zoom out');
  const rs = button(col, '', { color: 'light', size: 'icon', icon: ICON.reset }, () => w.freeReset(start.pos, start.look)); rs.setAttribute('aria-label', 'Back to start view');
  el('div', 'hint-pill', ui, 'Drag to look around · Pinch or scroll to zoom · Tap a vehicle').style.cssText = 'left:50%;bottom:22px;transform:translateX(-50%)';

  G.captain.place(30, 452, 'top');
  G.captain.say(found.size === WORDS.length ? 'Fly around and listen again!' : 'Fly around the town. Tap a vehicle to hear it!');
};

/* =========================================================================
   LEVEL 1  -  LEARN (tap the parked vehicles), then PRACTICE
   ========================================================================= */
Screens.l1 = () => {
  hud(true, 'Level 1 · Learn');
  const w = G.world;
  w.setShot('learn'); w.ambient = false; w.actors.forEach(a => { a.left = 0; });
  w.showParked(true);
  const heard = new Set(S.heard);
  const bar = el('div', 'progress', $('hudMid'), '<i></i><span></span>');
  const upd = () => { bar.querySelector('i').style.width = `calc(${100 * heard.size / WORDS.length}% - 10px)`; bar.querySelector('span').textContent = `Words heard: ${heard.size} / ${WORDS.length}`; };
  upd();
  Voice.preload(WORDS.map(x => learnSentence(x.word)));
  const labels = {};
  WORDS.forEach(x => {
    const ping = anchor('', 'vping' + (heard.has(x.key) ? ' off' : ''), () => w.parkedAnchor(x.key));
    const lab = anchor(`${ICON.check}${esc(x.word)}`, 'vlabel' + (heard.has(x.key) ? ' on' : ''), () => w.parkedAnchor(x.key), () => tapVehicle(x.key));
    labels[x.key] = { ping, lab };
  });
  let last = null, practiceBtn = null;
  function tapVehicle(key) {
    const x = wordOf(key); last = x;
    SFX.init(); w.hop(key);
    Voice.say(learnSentence(x.word), { key });
    if (!heard.has(key)) {
      heard.add(key); S.heard = [...heard]; save(); upd();
      labels[key].lab.classList.add('on'); labels[key].ping.classList.add('off');
      if (heard.size === WORDS.length) later(ready, 1800);
    }
  }
  pickHandler = (cx, cy) => { const k = w.pick(cx, cy); if (k) tapVehicle(k); };
  const lb = el('div', 'col', ui); place(lb, 1136, 236); lb.style.gap = '22px';
  listenButtons(lb, () => { if (!last) { G.captain.say('Tap a vehicle first!', 'confused'); return null; } return { text: learnSentence(last.word), key: last.key }; });
  function ready() {
    if (practiceBtn) return;
    practiceBtn = button(ui, 'Practice', { color: 'coral', icon: ICON.arrow }, () => show('l1practice'));
    place(practiceBtn, 770, 598); practiceBtn.classList.add('pop-in');
    SFX.win(); G.captain.say('You heard all 10! Now tap <b>Practice</b>.', 'happy');
  }
  G.captain.place(30, 452, 'top');
  if (heard.size === WORDS.length) ready(); else G.captain.say('Tap a vehicle. Listen and say it!');
};

Screens.l1practice = () => {
  hud(true, 'Level 1 · Practice');
  G.world.setShot('quiz');
  const words = shuffle(WORDS.map(x => x.key)).slice(0, SETTINGS.PRACTICE_ROUNDS);
  Voice.preload(words.map(k => practiceSentence(wordOf(k).word)));
  let round = 0, cur = null;
  const q = quizPanel();
  const lb = listenButtons(q.left, () => cur);
  const dots = words.map(() => el('i', '', q.dots));
  G.captain.place(40, 452, 'top');
  function next() {
    if (round >= words.length) return finish();
    const key = words[round];
    cur = { text: practiceSentence(wordOf(key).word), key };
    q.title.textContent = `Practice ${round + 1} of ${words.length}`;
    dots[round].className = 'now';
    q.grid.innerHTML = ''; q.foot.innerHTML = ''; hint(q.foot, 'Listen. Tap the right picture.');
    const opts = shuffle([key, ...shuffle(WORDS.filter(x => x.key !== key).map(x => x.key)).slice(0, 3)]);
    let done = false;
    opts.forEach(k => {
      const c = card(q.grid, k);
      onTap(c, () => {
        if (done) return;
        if (k === key) {
          done = true; c.classList.add('good', 'show', 'flyoff'); mark(c, true);
          SFX.right(); SFX.whoosh(); addCoin(c); fullWindowConfetti(c, 36);
          dots[round].className = 'good'; G.captain.say('Well done!', 'happy');
          G.world.launch(key, { front: true, laps: 0.3, speed: 1.8 });
          round++; later(next, 1700);
        } else { replay(c, 'shake'); SFX.boing(); G.captain.say('Try again!', 'confused'); }
      }, { sound: false });
    });
    G.captain.say('Listen. Which one is it?');
    later(() => Voice.say(cur.text, { key: cur.key, button: lb.listen }), 550);
  }
  function finish() {
    S.l1Done = true; S.l1Stars = 3; save();
    show('done', { title: 'Level 1 complete!', stars: 3, msg: 'Level 2 is open now.', hud: 'Level 1', next: ['Level 2', 'l2'] });
  }
  next();
};

/* ---------- Level complete ---------- */
Screens.done = o => {
  hud(true, o.hud);
  G.world.setShot('pair');
  const p = panel('col', 440, 150, 640, 440); p.style.cssText += ';align-items:center;justify-content:center;gap:22px;text-align:center';
  el('div', 'h1', p, esc(o.title));
  el('div', '', p, starsHTML(o.stars, 96, true));
  el('div', 'h3 muted', p, esc(o.msg));
  const r = el('div', 'row', p); r.style.gap = '16px';
  button(r, 'Map', { color: 'light', icon: ICON.home }, () => show('map'));
  button(r, o.next[0], { icon: ICON.arrow }, () => show(o.next[1]));
  SFX.win(); FX.rain(); refreshHud();
  G.captain.place(40, 452, 'top'); G.captain.say('Super!', 'happy');
};

/* =========================================================================
   LEVEL 2  -  ANSWER (8 scored questions, one try each)
   ========================================================================= */
Screens.l2 = () => {
  hud(true, 'Level 2 · Answer');
  G.world.setShot('quiz');
  S.l2Tries = (S.l2Tries || 0) + 1; save();
  Voice.preload(LEVEL2_QUESTIONS.map(x => x.text));
  let i = 0, score = 0, cur = null; const answers = [];
  const q = quizPanel();
  const lb = listenButtons(q.left, () => cur);
  const dots = LEVEL2_QUESTIONS.map(() => el('i', '', q.dots));
  G.captain.place(40, 452, 'top');
  G.captain.say('Listen carefully. You have <b>one</b> try!');
  function showQ() {
    const Q = LEVEL2_QUESTIONS[i];
    cur = { text: Q.text, key: Q.key };
    q.title.textContent = `Question ${i + 1} of ${N2}`;
    dots[i].className = 'now';
    q.grid.innerHTML = ''; q.foot.innerHTML = ''; hint(q.foot, 'Listen. Then tap a picture.');
    let opts = Q.options.slice(0, 4); if (!opts.includes(Q.answer)) opts[0] = Q.answer;
    let answered = false; const cards = [];
    shuffle(opts).forEach(k => {
      const c = card(q.grid, k); cards.push(c);
      onTap(c, () => {
        if (answered) return; answered = true; Voice.stop();
        const ok = k === Q.answer;
        answers.push({ key: Q.key, picked: k, answer: Q.answer, ok });
        cards.forEach(cc => { cc.classList.add('show'); if (cc.dataset.key === Q.answer) { cc.classList.add('good'); mark(cc, true); } else if (cc !== c) cc.classList.add('dim'); });
        if (ok) { score++; SFX.right(); addCoin(c); fullWindowConfetti(c, 44); G.world.launch(k, { front: true, laps: 0.3, speed: 1.8 }); G.captain.say('Correct!', 'happy'); dots[i].className = 'good'; }
        else { c.classList.add('bad'); mark(c, false); replay(c, 'shake'); SFX.boing(); G.captain.say(`The answer is <b>${esc(Q.answer)}</b>.`, 'confused'); dots[i].className = 'bad'; }
        q.foot.innerHTML = '';
        el('div', 'answer', q.foot, `<div class="dotmark ${ok ? 'good' : 'bad'}">${ok ? ICON.check : ICON.cross}</div><span>${esc(Q.text)}</span>`);
        button(q.foot, i + 1 < N2 ? 'Next' : 'Finish', { icon: ICON.arrow }, () => { i++; if (i < N2) showQ(); else finish(); }).classList.add('pop-in');
      }, { sound: false });
    });
    later(() => Voice.say(cur.text, { key: cur.key, button: lb.listen }), 650);
  }
  function finish() {
    const stars = score >= 7 ? 3 : score >= 5 ? 2 : 1;
    Object.assign(S, { l2Done: true, l2Score: score, l2Stars: stars, l2Answers: answers, l2Best: Math.max(S.l2Best || 0, score), l2BestStars: Math.max(S.l2BestStars || 0, stars) });
    save(); show('l2end');
  }
  showQ();
};

Screens.l2end = () => {
  hud(true, 'Level 2 · Results');
  G.world.setShot('pair');
  const p = panel('col', 452, 92, 808, 612); p.style.cssText += ';padding:24px 28px;gap:14px';
  const top = el('div', 'row', p); top.style.gap = '22px';
  el('div', '', top, `<div class="eyebrow">Your score</div><div class="h1" style="font-size:54px">${S.l2Score} / ${N2}</div>`);
  el('div', '', top, starsHTML(S.l2Stars, 66, true));
  const msg = S.l2Stars === 3 ? 'Excellent listening!' : S.l2Stars === 2 ? 'Good job! Level 3 is open.' : "Let's practise Level 1 again!";
  el('div', 'h3', p, msg).style.color = S.l2Stars === 1 ? '#b3322d' : 'var(--good)';
  const g = el('div', '', p); g.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:10px;flex:1;align-content:start';
  LEVEL2_QUESTIONS.forEach((Q, i) => {
    const a = S.l2Answers[i] || { ok: false, picked: '-' };
    const r = el('div', 'ansrow', g, `<div class="n">${i + 1}</div><div class="dotmark ${a.ok ? 'good' : 'bad'}">${a.ok ? ICON.check : ICON.cross}</div><img alt="" src="${THUMBS[Q.answer]}"><div class="w">${esc(Q.answer)}${a.ok ? '' : `<small>You chose: ${esc(a.picked)}</small>`}</div>`);
    const rb = button(r, '', { color: 'blue', size: 'icon', icon: ICON.speaker, silent: true }, () => Voice.say(Q.text, { key: Q.key, button: rb }));
    rb.setAttribute('aria-label', 'Listen again');
  });
  const br = el('div', 'row', p); br.style.gap = '14px';
  button(br, 'Map', { color: 'light', size: 'small', icon: ICON.home }, () => show('map'));
  button(br, 'Try again', { color: 'orange', size: 'small', icon: ICON.reset }, () => show('l2'));
  if (S.l2Stars === 1) button(br, 'Practise Level 1', { color: 'coral', size: 'small', icon: ICON.arrow }, () => show('l1'));
  else button(br, 'Level 3', { size: 'small', icon: ICON.arrow }, () => show('l3names'));
  if (S.l2Stars >= 2) { SFX.win(); FX.rain(); } else SFX.boing();
  refreshHud();
  G.captain.place(40, 452, 'top'); G.captain.say(S.l2Stars >= 2 ? 'Well done!' : 'Keep trying. You can do it!', S.l2Stars >= 2 ? 'happy' : 'confused');
};

/* =========================================================================
   LEVEL 3  -  MAKE A QUIZ (pairs)
   ========================================================================= */
let L3 = null;
const TOTAL3 = () => SETTINGS.L3_TURNS_EACH * 2;
Screens.l3names = () => {
  hud(true, 'Level 3 · Make a quiz');
  G.world.setShot('pair');
  const p = panel('col', 290, 96, 900, 604); p.style.cssText += ';padding:22px 30px;gap:14px;align-items:center';
  el('div', 'h2', p, 'Play with a partner. Write your names.');
  keyboardForm(p, [{ label: 'Player 1', value: S.l3Names[0] || S.name, max: 12, required: true }, { label: 'Player 2', value: S.l3Names[1] || '', max: 12, required: true }], 'Start', v => {
    S.l3Names = v; save(); L3 = { names: v, score: [0, 0], turn: 0, quiz: null }; show('l3make');
  });
  L3_PEOPLE.forEach(n => Voice.preloadPack('level3-' + n.toLowerCase().split(' ')[0]));   // voice clips for Level 3
  G.captain.place(40, 452, 'top'); G.captain.say('Make a quiz for your partner!');
};

Screens.l3make = () => {
  const maker = L3.turn % 2, listener = 1 - maker;
  hud(true, 'Level 3 · Make a quiz');
  G.world.setShot('pair');
  const ch = { person: null, place: null, transport: null };
  const p = panel('col', 60, 92, 1160, 612); p.style.cssText += ';padding:24px 32px;gap:16px';
  const head = el('div', 'qhead', p);
  el('div', 'h2', head, `${esc(L3.names[maker])}, make a quiz for ${esc(L3.names[listener])}!`).insertAdjacentHTML('beforeend', ` <span class="muted" style="font-size:20px">Turn ${L3.turn + 1} of ${TOTAL3()}</span>`);
  el('div', 'warn', head, ICON.eyeOff + "Don't let your partner see!");
  const sets = {};
  const row = (label, items, kind, render) => {
    const r = el('div', 'row', p); r.style.gap = '12px';
    el('div', 'rowlabel', r, label);
    const w = el('div', 'wrap', r); w.style.cssText = 'gap:12px;flex:1';
    sets[kind] = items.map(it => { const c = render(w, it); c._val = it; onTap(c, () => pick(kind, it)); return c; });
    return w;
  };
  row('Who?', L3_PEOPLE, 'person', (w, it) => el('div', 'chip', w, esc(it)));
  row('Where?', L3_PLACES, 'place', (w, it) => el('div', 'chip', w, esc(it)));
  row('How?', WORDS.map(x => x.key), 'transport', (w, it) => { const c = card(w, it, { label: true, cls: 'vmini' }); c.style.width = '176px'; c.style.height = '112px'; return c; });
  const bottom = el('div', 'row', p); bottom.style.cssText = 'gap:14px;margin-top:auto';
  const prev = el('div', 'preview', bottom);
  const spin = button(bottom, 'Spin', { color: 'sun', size: 'small', icon: ICON.dice }, doSpin);
  const give = button(bottom, 'Give to partner', { size: 'small', icon: ICON.arrow }, () => { L3.quiz = { ...ch }; SFX.whoosh(); show('l3pass'); });
  function pick(kind, v) { ch[kind] = v; sets[kind].forEach(c => c.classList.toggle('sel', c._val === v)); refresh(); }
  function refresh() {
    const all = ch.person && ch.place && ch.transport;
    prev.innerHTML = all ? esc(quizSentence(ch.person, ch.place, wordOf(ch.transport).word)) : '<span class="muted">Choose who, where and how.</span>';
    give.classList.toggle('disabled', !all);
  }
  let spinning = false;
  function doSpin() {
    if (spinning) return; spinning = true; spin.classList.add('disabled');
    let n = 0;
    const iv = setInterval(() => {
      n++;
      for (const k in sets) { sets[k].forEach(c => c.classList.remove('sel')); sets[k][Math.floor(Math.random() * sets[k].length)].classList.add('sel'); }
      SFX.tick(n);
      if (n >= 14) {
        clearInterval(iv); spinning = false; spin.classList.remove('disabled');
        for (const k in sets) ch[k] = sets[k].find(c => c.classList.contains('sel'))._val;
        refresh(); SFX.coin();
      }
    }, 75);
    cleanup.push(() => clearInterval(iv));
  }
  refresh();
  G.captain.hide();
};

Screens.l3pass = () => {
  hud(false); G.captain.hide(); G.world.ambient = false;
  const listener = 1 - (L3.turn % 2);
  const c = el('div', 'curtain', ui);
  c.insertAdjacentHTML('beforeend', ICON.device);
  el('div', 'h1', c, `Give the device to<br>${esc(L3.names[listener])}`);
  button(c, `${esc(L3.names[listener])}, tap here`, { icon: ICON.arrow }, () => show('l3listen'));
};

Screens.l3listen = () => {
  const maker = L3.turn % 2, listener = 1 - maker, Q = L3.quiz;
  hud(true, 'Level 3 · Listen');
  G.world.setShot('quiz');
  const text = quizSentence(Q.person, Q.place, wordOf(Q.transport).word);
  const cur = { text, key: null };
  const p = panel('col', 452, 92, 808, 612); p.style.cssText += ';padding:24px 30px;gap:12px';
  const head = el('div', 'qhead', p);
  el('div', 'h2', head, `${esc(L3.names[listener])}, listen!`);
  el('div', 'muted', head, `Turn ${L3.turn + 1} of ${TOTAL3()}`).style.fontSize = '20px';
  const body = el('div', 'qbody', p);
  const left = el('div', 'qleft', body);
  const lb = listenButtons(left, () => cur);
  const right = el('div', 'col', body); right.style.cssText = 'gap:10px;flex:1';
  el('div', 'eyebrow', right, 'Where?');
  const pw = el('div', 'wrap', right); pw.style.gap = '10px';
  let selPlace = null, selT = null, checked = false;
  const placeEls = L3_PLACES.map(pl => { const c = el('div', 'chip', pw, esc(pl)); c._val = pl; onTap(c, () => { if (checked) return; selPlace = pl; placeEls.forEach(x => x.classList.toggle('sel', x === c)); upd(); }); return c; });
  el('div', 'eyebrow', right, 'How?').style.marginTop = '6px';
  const tw = el('div', 'row lrow', right); tw.style.gap = '12px';
  const opts = shuffle([Q.transport, ...shuffle(WORDS.filter(x => x.key !== Q.transport).map(x => x.key)).slice(0, 3)]);
  const tEls = opts.map(k => { const c = card(tw, k); onTap(c, () => { if (checked) return; selT = k; tEls.forEach(x => x.classList.toggle('sel', x === c)); upd(); }, { sound: true }); return c; });
  const foot = el('div', 'qfoot', p);
  hint(foot, 'Choose a place and a picture.');
  const chk = button(foot, 'Check', { icon: ICON.check }, check);
  function upd() { chk.classList.toggle('disabled', !(selPlace && selT)); }
  function check() {
    checked = true; Voice.stop();
    const okP = selPlace === Q.place, okT = selT === Q.transport, pts = (okP ? 1 : 0) + (okT ? 1 : 0);
    L3.score[listener] += pts;
    placeEls.forEach(x => { x.classList.remove('sel'); if (x._val === Q.place) x.classList.add('good'); else if (x._val === selPlace) x.classList.add('bad'); });
    tEls.forEach(x => { x.classList.remove('sel'); x.classList.add('show'); if (x.dataset.key === Q.transport) { x.classList.add('good'); mark(x, true); } else if (x.dataset.key === selT) { x.classList.add('bad'); mark(x, false); replay(x, 'shake'); } });
    foot.innerHTML = '';
    el('div', 'answer', foot, `<div class="dotmark ${pts === 2 ? 'good' : 'bad'}">${pts === 2 ? ICON.check : ICON.cross}</div><span>${esc(text)}<br><b style="color:var(--navy)">+${pts} point${pts === 1 ? '' : 's'}</b></span>`);
    button(foot, L3.turn + 1 < TOTAL3() ? 'Swap' : 'Scores', { icon: ICON.arrow }, () => { L3.turn++; show(L3.turn < TOTAL3() ? 'l3make' : 'l3end'); }).classList.add('pop-in');
    if (pts === 2) { SFX.win(); FX.confetti(innerWidth * 0.6, innerHeight * 0.45, 70); G.captain.say('Two points!', 'happy'); G.world.launch(Q.transport, { front: true, laps: 0.3, speed: 1.8 }); }
    else if (pts === 1) { SFX.right(); G.captain.say('One point!', 'happy'); }
    else { SFX.boing(); G.captain.say('No points this time.', 'confused'); }
    if (pts) { S.coins += pts; save(); const [x, y] = centreOf(chk.isConnected ? chk : p); for (let k = 0; k < pts; k++) setTimeout(() => FX.coin(x, y), k * 180); }
  }
  upd();
  G.captain.place(40, 452, 'top'); G.captain.say('Listen. Then choose.');
  later(() => Voice.say(text, { button: lb.listen }), 700);
};

Screens.l3end = () => {
  hud(true, 'Level 3 · Scores');
  G.world.setShot('pair');
  S.l3Done = true; S.l3 = { names: L3.names, score: L3.score, outOf: TOTAL3() }; save();
  const p = panel('col', 300, 110, 900, 560); p.style.cssText += ';align-items:center;justify-content:center;gap:26px';
  const [a, b] = L3.score, win = a === b ? -1 : a > b ? 0 : 1;
  el('div', 'h1', p, win < 0 ? "It's a draw! Well done, both!" : `${esc(L3.names[win])} wins!`);
  const sb = el('div', 'scoreboard', p);
  [0, 1].forEach(i => {
    const top = i === win || win < 0;
    el('div', 'pcard' + (top ? ' win' : ''), sb, `${top ? ICON.crown.replace('<svg', '<svg class="crown"') : '<div style="height:56px"></div>'}<div class="nm">${esc(L3.names[i])}</div><div class="pts">${L3.score[i]} / ${TOTAL3()}</div><div class="muted">points</div>`);
  });
  const r = el('div', 'row', p); r.style.gap = '14px';
  button(r, 'Map', { color: 'light', size: 'small', icon: ICON.home }, () => show('map'));
  button(r, 'Play again', { color: 'orange', size: 'small', icon: ICON.reset }, () => { L3 = { names: L3.names, score: [0, 0], turn: 0, quiz: null }; show('l3make'); });
  button(r, 'Trophies', { color: 'sun', size: 'small', icon: ICON.trophy }, () => show('results'));
  SFX.win(); FX.rain(16); later(() => FX.rain(10), 1400); refreshHud();
  G.captain.place(40, 452, 'top'); G.captain.say('Great teamwork!', 'happy');
};

/* =========================================================================
   TROPHY ROOM (results for the teacher)
   ========================================================================= */
function resultsText() {
  const L = ['Listen and Go! - Transport (Listening)', `Name: ${S.name || '-'}   Class: ${S.cls || '-'}`,
    `Level 1 (Learn): heard ${S.heard.length}/${WORDS.length} words, practice ${S.l1Done ? 'done' : 'not done'}`];
  if (S.l2Done) {
    L.push(`Level 2 (Answer): ${S.l2Score}/${N2} (${S.l2Stars} stars), best ${S.l2Best}/${N2}, tries ${S.l2Tries}`);
    L.push('  Wrong: ' + (S.l2Answers.filter(a => !a.ok).map(a => `${a.key.toUpperCase()} ${a.answer} (chose ${a.picked})`).join(', ') || 'none'));
  } else L.push('Level 2 (Answer): not done');
  L.push(S.l3 ? `Level 3 (Make a quiz): ${S.l3.names[0]} ${S.l3.score[0]}/${S.l3.outOf}, ${S.l3.names[1]} ${S.l3.score[1]}/${S.l3.outOf}` : 'Level 3 (Make a quiz): not done');
  L.push('Date: ' + new Date().toLocaleDateString('en-GB'));
  return L.join('\n');
}
Screens.results = () => {
  hud(true, 'Trophies');
  G.world.setShot('results');
  const p = panel('col', 452, 92, 808, 612); p.style.cssText += ';padding:28px 34px;gap:18px';
  el('div', 'row', p, `<div style="width:64px;height:64px;border-radius:20px;background:#fff4d6;color:#c58a12;display:grid;place-items:center">${ICON.trophy.replace('<svg', '<svg style="width:38px;height:38px"')}</div><div><div class="eyebrow">Trophy room</div><div class="h1">${esc(S.name || 'Player')}</div></div>`).style.gap = '16px';
  el('dl', 'info', p, `
    <dt>Class</dt><dd>${esc(S.cls || '-')}</dd>
    <dt>Level 1</dt><dd>${S.heard.length} / ${WORDS.length} words ${starsHTML(S.l1Stars, 28)}</dd>
    <dt>Level 2</dt><dd>${S.l2Done ? `${S.l2Score} / ${N2} ${starsHTML(S.l2Stars, 28)}` : '<span class="muted">Not yet</span>'}</dd>
    <dt>Level 3</dt><dd>${S.l3 ? `${esc(S.l3.names[0])} ${S.l3.score[0]} · ${esc(S.l3.names[1])} ${S.l3.score[1]} <span class="muted">(out of ${S.l3.outOf})</span>` : '<span class="muted">Not yet</span>'}</dd>`);
  const br = el('div', 'row', p); br.style.gap = '14px';
  button(br, 'Copy my results', { size: 'small', icon: ICON.copy }, copyResults);
  button(br, 'Map', { color: 'light', size: 'small', icon: ICON.home }, () => show('map'));
  const msg = el('div', '', p); msg.id = 'copyMsg'; msg.style.cssText = 'font-size:20px;font-weight:800';
  let armed = false;
  const rs = button(p, 'New player', { color: 'light', size: 'small', icon: ICON.user }, () => {
    if (!armed) { armed = true; rs.querySelector('span').textContent = 'Tap again to reset'; later(() => { armed = false; rs.querySelector('span').textContent = 'New player'; }, 3000); return; }
    resetState(); shownCoins = null; show('name');
  });
  rs.style.cssText = 'margin-top:auto;align-self:flex-start';
  G.captain.place(40, 452, 'top'); G.captain.say('Show your teacher!', 'happy');
};
function copyResults() {
  const text = resultsText(), msg = $('copyMsg');
  const ok = () => { msg.style.color = 'var(--good)'; msg.textContent = 'Copied! Paste it for your teacher.'; SFX.coin(); };
  const fail = () => {
    msg.style.color = '#b3322d'; msg.textContent = 'Copy did not work. Please copy this text:';
    const ta = el('textarea', 'copybox', msg); ta.value = text; ta.readOnly = true;
    setTimeout(() => { try { ta.focus(); ta.select(); } catch (e) {} }, 50);
  };
  const legacy = () => {
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta); ta.select(); const r = document.execCommand('copy'); ta.remove(); r ? ok() : fail();
    } catch (e) { fail(); }
  };
  try { if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(ok, legacy); else legacy(); } catch (e) { legacy(); }
}
