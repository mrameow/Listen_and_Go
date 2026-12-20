/* =========================================================================
   build-audio.mjs  -  makes the ready-made voice clips for "Listen and Go!"

   Run with:      npm run build:audio          (only new/changed sentences)
                  npm run build:audio -- --force   (redo everything)

   What it does
   1. Reads every sentence the game can say from js/content.js.
   2. Speaks each one with the Kokoro voice (runs on this computer, no internet
      needed after the first run, which downloads the model once).
   3. Trims silence, normalises the volume and saves a small MP3 per sentence
      in audio/voice/, plus audio/voice/manifest.json (the game reads this).
   ========================================================================= */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KokoroTTS } from 'kokoro-js';
import { Mp3Encoder } from '@breezystack/lamejs';
import { allSpokenItems, SETTINGS } from '../js/content.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'audio', 'voice');
const MANIFEST = path.join(OUT_DIR, 'manifest.json');
const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const DTYPE = process.env.KOKORO_DTYPE || 'fp32'; // 'q8' is faster but a little rougher
const FORCE = process.argv.includes('--force');

const MP3_KBPS = 56;        // good for speech, tiny files
const PAD_SEC = 0.08;       // silence kept before/after the speech
const SILENCE_LEVEL = 0.01; // |sample| below this counts as silence (about -40 dB)
const PEAK_TARGET = Math.pow(10, -1 / 20); // -1 dBFS

/* ---- Slowly: make the natural recording longer without changing the pitch (WSOLA).
   The voice model itself sounds distorted when asked to speak slowly, so we never do that. */
function stretch(x, sr, factor) {            // factor 1.2 = 20% longer
  const W = Math.round(sr * 0.03), Hs = Math.round(W / 2), Ha = Math.round(Hs / factor), T = Math.round(sr * 0.008);
  const win = new Float32Array(W); for (let i = 0; i < W; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (W - 1));
  const n = Math.ceil((x.length - W) / Ha) + 1, out = new Float32Array(n * Hs + W), norm = new Float32Array(out.length);
  let prev = 0;
  for (let k = 0; k < n; k++) {
    const target = k * Ha; let best = target, bestC = -Infinity;
    if (k > 0) for (let d = -T; d <= T; d++) {          // find the most similar spot, so the join is smooth
      const p = target + d; if (p < 0 || p + W > x.length) continue;
      let c = 0; for (let i = 0; i < W; i += 2) c += x[p + i] * x[prev + Hs + i]; if (c > bestC) { bestC = c; best = p; }
    }
    if (best + W > x.length) break;
    for (let i = 0; i < W; i++) { out[k * Hs + i] += x[best + i] * win[i]; norm[k * Hs + i] += win[i]; }
    prev = best;
  }
  for (let i = 0; i < out.length; i++) if (norm[i] > 1e-3) out[i] /= norm[i];
  return out;
}

/* ---- Trim silence (keep PAD_SEC) and normalise the peak to -1 dBFS ---- */
function prepare(samples, sr) {
  let first = 0, last = samples.length - 1;
  while (first < last && Math.abs(samples[first]) < SILENCE_LEVEL) first++;
  while (last > first && Math.abs(samples[last]) < SILENCE_LEVEL) last--;
  const pad = Math.round(PAD_SEC * sr);
  const start = Math.max(0, first - pad);
  const end = Math.min(samples.length, last + 1 + pad);
  const out = new Float32Array(end - start + 0);
  let peak = 0;
  for (let i = start; i < end; i++) { out[i - start] = samples[i]; peak = Math.max(peak, Math.abs(samples[i])); }
  // If trimming ran past the clip (very short), pad with zeros so we always have the margin.
  const gain = peak > 0 ? PEAK_TARGET / peak : 1;
  for (let i = 0; i < out.length; i++) out[i] *= gain;
  return out;
}

/* ---- Float32 -> mono MP3 (pure JavaScript, no ffmpeg) ---- */
function encodeMp3(samples, sr) {
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const enc = new Mp3Encoder(1, sr, MP3_KBPS);
  const parts = [];
  for (let i = 0; i < pcm.length; i += 1152) {
    const buf = enc.encodeBuffer(pcm.subarray(i, i + 1152));
    if (buf.length) parts.push(Buffer.from(buf));
  }
  const tail = enc.flush();
  if (tail.length) parts.push(Buffer.from(tail));
  return Buffer.concat(parts);
}

function readOldManifest() {
  try { return JSON.parse(fs.readFileSync(MANIFEST, 'utf8')); } catch { return null; }
}

async function main() {
  const t0 = Date.now();
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const items = allSpokenItems();
  const voice = SETTINGS.VOICE;

  // Which clips already exist and are still correct?
  const old = readOldManifest();
  const oldById = new Map();
  if (old && old.voice === voice && old.model === MODEL) for (const e of old.items || []) oldById.set(e.id, e);
  const isDone = it => {
    const e = oldById.get(it.id);
    return !FORCE && e && e.text === it.text && e.speed === it.speed && (e.stretch || 1) === (it.stretch || 1) && !e.method &&
      fs.existsSync(path.join(ROOT, e.file));
  };
  const todo = items.filter(it => !isDone(it));
  console.log(`Listen and Go! voice builder`);
  console.log(`  Voice: ${voice}   Model: ${MODEL} (${DTYPE})`);
  console.log(`  Sentences: ${items.length} total, ${items.length - todo.length} up to date, ${todo.length} to make.\n`);

  // Remove clips that are no longer used.
  const keep = new Set(items.map(i => i.id + '.mp3'));
  for (const f of fs.readdirSync(OUT_DIR)) {
    if (f.endsWith('.mp3') && !keep.has(f)) { fs.unlinkSync(path.join(OUT_DIR, f)); console.log(`  removed old clip ${f}`); }
  }

  let tts = null;
  if (todo.length) {
    console.log('Loading the voice model (first run downloads about 90 MB)...');
    tts = await KokoroTTS.from_pretrained(MODEL, { dtype: DTYPE, device: 'cpu' });
    console.log('Model ready.\n');
  }

  const results = new Map(), rawCache = new Map();
  let made = 0;
  for (const it of items) {
    const file = `audio/voice/${it.id}.mp3`;
    if (isDone(it)) { results.set(it.id, oldById.get(it.id)); continue; }
    const t = Date.now();
    // The normal and slow clips share one recording (Slowly = the same voice, stretched).
    const rk = it.speed + '|' + it.text;
    if (!rawCache.has(rk)) rawCache.set(rk, await tts.generate(it.text, { voice, speed: it.speed }));
    const raw = rawCache.get(rk);
    const sr = raw.sampling_rate;
    let samples = prepare(raw.audio, sr);
    if (it.stretch && it.stretch !== 1) samples = stretch(samples, sr, it.stretch);
    fs.writeFileSync(path.join(ROOT, file), encodeMp3(samples, sr));
    const duration = Math.round((samples.length / sr) * 100) / 100;
    results.set(it.id, { id: it.id, text: it.text, speed: it.speed, ...(it.stretch ? { stretch: it.stretch } : {}), file, duration });
    made++;
    console.log(`  [${made}/${todo.length}] ${it.id}  ${duration.toFixed(2)}s audio  (${((Date.now() - t) / 1000).toFixed(2)} s to make)`);
  }

  // Save the manifest only after every clip is written.
  const manifest = {
    voice, model: MODEL, generated: new Date().toISOString(),
    items: items.map(i => results.get(i.id))
  };
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1));

  const bytes = manifest.items.reduce((s, e) => s + fs.statSync(path.join(ROOT, e.file)).size, 0);
  const secs = (Date.now() - t0) / 1000;
  console.log(`\nDone. ${manifest.items.length} clips (${made} new), ${(bytes / 1048576).toFixed(2)} MB total, ${secs.toFixed(0)} s.`);
  if (made) console.log(`Average ${(secs / made).toFixed(2)} s per new clip.`);
}

main().catch(err => { console.error('\nBuild failed:', err); process.exit(1); });
