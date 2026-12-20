// Makes a small listening test so the teacher can choose quality, speed and voice by ear.
//   node tools/make-voice-test.mjs     then open  http://localhost:8080/tools/voice-test/
// Clips are stored as JSON (not .mp3/.wav files) so download managers stay quiet.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KokoroTTS } from 'kokoro-js';
import { Mp3Encoder } from '@breezystack/lamejs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'tools', 'voice-test', 'clips.json');
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' });

const WORD = 'Plane.', SENT = 'Ali goes to the beach by yacht.';

function toInt16(a) { const p = new Int16Array(a.length); for (let i = 0; i < a.length; i++) { const s = Math.max(-1, Math.min(1, a[i])); p[i] = s < 0 ? s * 0x8000 : s * 0x7fff; } return p; }
function wav(a, sr) {
  const pcm = toInt16(a), b = Buffer.alloc(44 + pcm.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + pcm.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(pcm.length * 2, 40); Buffer.from(pcm.buffer).copy(b, 44); return b;
}
function mp3(a, sr, kbps) {
  const pcm = toInt16(a), enc = new Mp3Encoder(1, sr, kbps), parts = [];
  for (let i = 0; i < pcm.length; i += 1152) { const x = enc.encodeBuffer(pcm.subarray(i, i + 1152)); if (x.length) parts.push(Buffer.from(x)); }
  const t = enc.flush(); if (t.length) parts.push(Buffer.from(t)); return Buffer.concat(parts);
}
// Same trim + level as the game's clips.
function prepare(s, sr) {
  let f = 0, l = s.length - 1; while (f < l && Math.abs(s[f]) < 0.01) f++; while (l > f && Math.abs(s[l]) < 0.01) l--;
  const pad = Math.round(0.08 * sr), a = s.slice(Math.max(0, f - pad), Math.min(s.length, l + 1 + pad));
  let pk = 0; for (const v of a) pk = Math.max(pk, Math.abs(v)); const g = pk ? 0.89 / pk : 1; for (let i = 0; i < a.length; i++) a[i] *= g; return a;
}
async function make(text, voice, speed) { const r = await tts.generate(text, { voice, speed }); return { a: prepare(r.audio, r.sampling_rate), sr: r.sampling_rate }; }

// Slow down WITHOUT asking the model to speak slowly: stretch time, keep pitch (WSOLA).
function stretch(x, sr, factor) {            // factor 1.25 = 25% longer
  const W = Math.round(sr * 0.03), Hs = Math.round(W / 2), Ha = Math.round(Hs / factor), T = Math.round(sr * 0.008);
  const win = new Float32Array(W); for (let i = 0; i < W; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (W - 1));
  const n = Math.ceil((x.length - W) / Ha) + 1, out = new Float32Array(n * Hs + W), norm = new Float32Array(out.length);
  let prev = 0;
  for (let k = 0; k < n; k++) {
    const target = k * Ha; let best = target, bestC = -Infinity;
    if (k > 0) for (let d = -T; d <= T; d++) {          // find the most similar spot to continue smoothly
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
// Natural pauses: break the sentence into short phrases with commas.
const phrased = t => t.replace(/ (to|by|in|on|across|around|with) /g, ', $1 ');
const WORDS = ['Plane.', 'Yacht.'];
const SENTS = ['Ali goes to the beach by yacht.', 'This transport carries people and cars on short journeys across the sea. What is it?'];

const groups = [];
const items = [];
for (const text of [...WORDS, ...SENTS]) {
  const nat = await make(text, 'af_heart', 1.0);
  const isWord = WORDS.includes(text);
  items.push({ text, label: 'Natural speed (Listen)', data: wav(nat.a, nat.sr).toString('base64') });
  if (!isWord) {
    const ph = await make(phrased(text), 'af_heart', 1.0);
    items.push({ text, label: 'Natural voice + short pauses between phrases', data: wav(ph.a, ph.sr).toString('base64') });
    items.push({ text, label: 'Short pauses + stretched a little (x1.15)', data: wav(stretch(ph.a, ph.sr, 1.15), ph.sr).toString('base64') });
  }
  items.push({ text, label: 'Stretched a little (x1.2)', data: wav(stretch(nat.a, nat.sr, 1.2), nat.sr).toString('base64') });
  items.push({ text, label: 'Stretched more (x1.35)', data: wav(stretch(nat.a, nat.sr, 1.35), nat.sr).toString('base64') });
  items.push({ text, label: "Browser slow-down (x0.8, Chrome's own)", data: wav(nat.a, nat.sr).toString('base64'), rate: 0.8 });
}
// Group by sentence so each list is easy to compare.
const texts = [...new Set(items.map(i => i.text))];
texts.forEach((t, gi) => groups.push({ id: 'ABCD'[gi], title: `"${t}"`, items: items.filter(i => i.text === t).map(({ text, ...r }) => r) }));
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(groups));
console.log('Done:', groups.reduce((n, g) => n + g.items.length, 0), 'clips ->', path.relative(ROOT, OUT));
