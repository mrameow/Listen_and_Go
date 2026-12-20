// Packs the ready-made voice clips (audio/voice/*.mp3) into a few JSON "voice packs".
//   node tools/pack-audio.mjs        (npm run build:audio runs this for you)
//
// Why: download managers (Internet Download Manager and others) catch every
// .mp3 the browser asks for and pop up a "download this file?" window.
// They leave .json files alone, and a few packs load faster than 456 small files.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const MANIFEST = path.join(ROOT, 'audio/voice/manifest.json');
const OUT_DIR = path.join(ROOT, 'audio/packs');

// Which pack a clip goes in (by its id).
function packOf(id) {
  if (/^(learn|word)-/.test(id)) return 'level1';
  if (/^q\d/.test(id)) return 'level2';
  const m = id.match(/^l3-([a-z]+)-/);       // l3-<person>-<place>-<transport>
  if (m) return 'level3-' + m[1];
  return 'extra';
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
const packs = {};
const items = [];
for (const it of manifest.items) {
  const file = path.join(ROOT, it.file);
  if (!fs.existsSync(file)) { console.warn('missing clip, skipped:', it.file); continue; }
  const pack = packOf(it.id);
  (packs[pack] ||= {})[it.id] = fs.readFileSync(file).toString('base64');
  items.push({ id: it.id, text: it.text, slow: it.id.endsWith('-slow'), pack });
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
const files = {};
let total = 0;
for (const [name, clips] of Object.entries(packs)) {
  const json = JSON.stringify(clips);
  // The name changes when the clips change, so phones never keep an old pack.
  const hash = crypto.createHash('sha1').update(json).digest('hex').slice(0, 8);
  const rel = `audio/packs/${name}-${hash}.json`;
  fs.writeFileSync(path.join(ROOT, rel), json);
  files[name] = rel; total += json.length;
  console.log(`${rel}  ${Object.keys(clips).length} clips  ${(json.length / 1048576).toFixed(2)} MB`);
}
fs.writeFileSync(path.join(OUT_DIR, 'index.json'),
  JSON.stringify({ voice: manifest.voice, generated: manifest.generated, packs: files, items }, null, 1));
console.log(`Done: ${items.length} clips in ${Object.keys(files).length} packs, ${(total / 1048576).toFixed(2)} MB.`);
