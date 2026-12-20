/* =========================================================================
   VOICE  -  plays every listening item.
   Order of choice:
     1. Teacher recording   audio/teacher/<key>.mp3     (if SETTINGS.USE_RECORDINGS)
     2. Ready-made clip     audio/packs/*.json          (made by: npm run build:audio)
        Clips sit inside JSON 'voice packs', so download managers do not pop up.
     3. Live Kokoro voice   (only for sentences that have no clip yet; WebGPU when possible)
     4. The browser's own voice
   ========================================================================= */
import { SETTINGS } from '../content.js';
import { SFX } from './sfx.js';

const clipMap = new Map();      // "normal|text" or "slow|text" -> { id, pack }
const buffers = new Map();      // clip id -> Promise<AudioBuffer>
const packs = new Map();        // pack name -> Promise<{ id: base64 }>
let packFiles = {};
const missingRec = new Set();
let manifestReady = null;
const keyOf = (text, slow) => (slow ? 'slow' : 'normal') + '|' + text.trim();
const liveSpeed = slow => SETTINGS.NORMAL_SPEED / (slow ? SETTINGS.SLOW_STRETCH : 1);

export const Voice = {
  token: 0, src: null, el: null, btn: null,

  // Load the list of ready-made clips.
  load() {
    if (!manifestReady) manifestReady = fetch('audio/packs/index.json', { cache: 'no-cache' })
      .then(r => r.ok ? r.json() : { items: [] })
      .then(m => {
        packFiles = m.packs || {};
        (m.items || []).forEach(it => clipMap.set(keyOf(it.text, it.slow), { id: it.id, pack: it.pack }));
        return clipMap.size;
      })
      .catch(() => 0);
    return manifestReady;
  },
  hasClip(text, slow) { return clipMap.has(keyOf(text, !!slow)); },

  // Fetch a whole voice pack early (e.g. 'level1', 'level2', 'level3-ali').
  preloadPack(name) { this.load().then(() => loadPack(name)).catch(() => {}); },

  // Download and decode clips early, so they play the moment a pupil taps.
  preload(texts) {
    texts.forEach(t => [false, true].forEach(slow => {
      const f = clipMap.get(keyOf(t, slow));
      if (f) decodeFile(f).catch(() => {});
    }));
  },

  stop() {
    this.token++;
    if (this.src) { try { this.src.onended = null; this.src.stop(); } catch (e) {} this.src = null; }
    if (this.el) { try { this.el.pause(); } catch (e) {} this.el = null; }
    if (window.speechSynthesis) { try { speechSynthesis.cancel(); } catch (e) {} }
    setBtn(this.btn, ''); this.btn = null;
  },

  // Play one listening item. key = teacher recording name (or null).
  async say(text, { key = null, slow = false, button = null } = {}) {
    SFX.init();
    this.stop();
    const tk = this.token;
    this.btn = button; setBtn(button, 'busy');
    const done = () => { if (tk === this.token) { setBtn(button, ''); this.btn = null; } };
    const alive = () => tk === this.token;
    try {
      if (SETTINGS.USE_RECORDINGS && key && await playRecording(key, slow, alive, button, done)) return;
      if (!alive()) return;
      await this.load();
      const file = clipMap.get(keyOf(text, slow));
      if (file) {
        const buf = await decodeFile(file);
        if (!alive()) return;
        if (playBuffer(buf, button, done)) return;
      }
      if (!alive()) return;
      const pcm = await Live.gen(text, liveSpeed(slow), 6000);
      if (!alive()) return;
      if (pcm && SFX.ctx) {
        const b = SFX.ctx.createBuffer(1, pcm.data.length, pcm.sr); b.copyToChannel(pcm.data, 0);
        if (playBuffer(b, button, done)) return;
      }
    } catch (e) { /* fall back to the browser voice */ }
    if (!alive()) return;
    browserSpeak(text, slow, button, done);
  }
};

function setBtn(b, st) { if (!b) return; b.classList.remove('busy', 'playing'); if (st) b.classList.add(st); }

function loadPack(name) {
  if (!packs.has(name)) {
    const url = packFiles[name];
    const p = url ? fetch(url).then(r => { if (!r.ok) throw new Error('missing ' + url); return r.json(); })
                  : Promise.reject(new Error('no pack ' + name));
    p.catch(() => packs.delete(name));
    packs.set(name, p);
  }
  return packs.get(name);
}

// clip = { id, pack } -> AudioBuffer
function decodeFile(clip) {
  if (!buffers.has(clip.id)) {
    SFX.init();
    const p = loadPack(clip.pack).then(pk => {
      const b64 = pk[clip.id]; if (!b64) throw new Error('missing ' + clip.id);
      const bin = atob(b64), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Promise((res, rej) => SFX.ctx.decodeAudioData(bytes.buffer, res, rej));
    });
    p.catch(() => buffers.delete(clip.id));
    buffers.set(clip.id, p);
  }
  return buffers.get(clip.id);
}

function playBuffer(buf, button, done) {
  const c = SFX.ctx; if (!c || !buf) return false;
  const s = c.createBufferSource(); s.buffer = buf; s.connect(SFX.voice);
  s.onended = done; s.start(); Voice.src = s; setBtn(button, 'playing');
  return true;
}

function playRecording(key, slow, alive, button, done) {
  return new Promise(res => {
    if (missingRec.has(key)) return res(false);
    const a = new Audio(SETTINGS.RECORDINGS_FOLDER + encodeURIComponent(key) + '.mp3');
    let settled = false;
    const fail = () => { if (settled) return; settled = true; missingRec.add(key); res(false); };
    a.onerror = fail; a.onended = done;
    a.preservesPitch = true;
    a.defaultPlaybackRate = a.playbackRate = slow ? 1 / SETTINGS.SLOW_STRETCH : 1;
    a.play().then(() => {
      if (settled) return; settled = true;
      if (!alive()) { a.pause(); return res(true); }
      a.playbackRate = slow ? 1 / SETTINGS.SLOW_STRETCH : 1;
      Voice.el = a; setBtn(button, 'playing'); res(true);
    }).catch(fail);
  });
}

/* ----- Browser voice (last resort) ----- */
let bestVoice = null;
function pickVoice() {
  const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  const en = vs.filter(v => /^en/i.test(v.lang));
  return en.find(v => /natural|neural|online/i.test(v.name) && /GB|US/i.test(v.lang)) || en.find(v => /en[-_]GB/i.test(v.lang)) || en[0] || null;
}
if (window.speechSynthesis) { bestVoice = pickVoice(); speechSynthesis.onvoiceschanged = () => { bestVoice = pickVoice(); }; }
function browserSpeak(text, slow, button, done) {
  if (!window.speechSynthesis) { done(); return; }
  const u = new SpeechSynthesisUtterance(text);
  if (bestVoice) { u.voice = bestVoice; u.lang = bestVoice.lang; } else u.lang = 'en-GB';
  u.rate = slow ? 0.8 : 0.95;
  u.onend = done; u.onerror = done;
  setBtn(button, 'playing');
  speechSynthesis.speak(u);
}

/* ----- Live Kokoro (fallback for new sentences only; loaded on first need) ----- */
export const Live = {
  worker: null, status: 'off', device: '', queue: [], busy: false, pending: new Map(), cache: new Map(), nextId: 1, onStatus: null,
  start() {
    if (this.worker) return;
    try {
      this.worker = new Worker(new URL('./kokoro-worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => this.msg(e.data);
      this.worker.onerror = e => { e.preventDefault?.(); this.fail(); };
      this.status = 'loading'; this.worker.postMessage({ type: 'load', voice: SETTINGS.VOICE });
      this.onStatus?.(this.status);
    } catch (e) { this.fail(); }
  },
  fail() {
    this.status = 'failed'; this.onStatus?.(this.status);
    this.pending.forEach(j => j.resolve(null)); this.pending.clear();
    this.queue.forEach(j => j.resolve(null)); this.queue = []; this.busy = false;
  },
  msg(m) {
    if (m.type === 'ready') { this.status = 'ready'; this.device = m.device; this.onStatus?.(this.status); this.pump(); }
    else if (m.type === 'error') this.fail();
    else if (m.type === 'audio' || m.type === 'genError') {
      const j = this.pending.get(m.id); this.pending.delete(m.id); this.busy = false;
      if (j) { if (m.type === 'audio') j.resolve({ data: m.data, sr: m.sr }); else { this.cache.delete(j.ck); j.resolve(null); } }
      this.pump();
    }
  },
  pump() {
    if (this.busy || this.status !== 'ready' || !this.queue.length) return;
    const j = this.queue.shift(); this.busy = true; this.pending.set(j.id, j);
    this.worker.postMessage({ type: 'gen', id: j.id, text: j.text, voice: SETTINGS.VOICE, speed: j.speed });
  },
  // Resolves with PCM, or null if it takes longer than `wait` ms (the browser voice then speaks;
  // the clip is still finished in the background and cached for next time).
  gen(text, speed, wait) {
    if (this.status === 'failed') return Promise.resolve(null);
    this.start();
    const ck = speed.toFixed(3) + '|' + text.trim();
    let p = this.cache.get(ck);
    if (!p) {
      p = new Promise(resolve => { const j = { id: this.nextId++, text, speed, ck, resolve }; this.queue.unshift(j); });
      this.cache.set(ck, p); this.pump();
    }
    return Promise.race([p, new Promise(r => setTimeout(() => r(null), wait))]);
  }
};
