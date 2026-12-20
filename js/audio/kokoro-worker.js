/* Live Kokoro voice - used ONLY when a sentence has no ready-made clip.
   Module Web Worker. Messages:
     in  {type:'load', voice}                    -> out {type:'progress', loaded, total}* then {type:'ready', device} | {type:'error', msg}
     in  {type:'gen', id, text, voice, speed}    -> out {type:'audio', id, data:Float32Array, sr} | {type:'genError', id, msg}
   Generations run one at a time, in order. */
const KOKORO_URL = 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm';
const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';

let tts = null;
let loading = null;      // promise while loading, so repeated 'load' messages share it
let queue = Promise.resolve();

// Aggregate download progress across all model files.
const files = new Map();
function onProgress(p) {
  if (!p || !p.file || typeof p.total !== 'number') return;
  files.set(p.file, { loaded: p.loaded || 0, total: p.total });
  let loaded = 0, total = 0;
  for (const f of files.values()) { loaded += f.loaded; total += f.total; }
  self.postMessage({ type: 'progress', loaded, total });
}

async function hasWebGPU() {
  try {
    return !!(self.navigator && navigator.gpu && await navigator.gpu.requestAdapter());
  } catch { return false; }
}

async function load() {
  const { KokoroTTS } = await import(KOKORO_URL);
  if (await hasWebGPU()) {
    try {
      files.clear();
      tts = await KokoroTTS.from_pretrained(MODEL, { dtype: 'fp32', device: 'webgpu', progress_callback: onProgress });
      return 'webgpu';
    } catch (e) {
      console.warn('Kokoro WebGPU failed, using wasm:', e);
      tts = null;
    }
  }
  files.clear();
  tts = await KokoroTTS.from_pretrained(MODEL, { dtype: 'q8', device: 'wasm', progress_callback: onProgress });
  return 'wasm';
}

self.onmessage = (e) => {
  const m = e.data || {};
  if (m.type === 'load') {
    if (tts) { self.postMessage({ type: 'ready', device: 'cached' }); return; }
    loading = loading || load();
    loading.then(
      device => self.postMessage({ type: 'ready', device }),
      err => { loading = null; self.postMessage({ type: 'error', msg: String((err && err.message) || err) }); }
    );
  } else if (m.type === 'gen') {
    // Chain onto the queue so only one generation runs at a time.
    queue = queue.then(async () => {
      try {
        if (!tts) { if (!loading) throw new Error('Voice not loaded'); await loading; }
        const raw = await tts.generate(m.text, { voice: m.voice, speed: m.speed });
        const data = raw.audio;
        self.postMessage({ type: 'audio', id: m.id, data, sr: raw.sampling_rate }, [data.buffer]);
      } catch (err) {
        self.postMessage({ type: 'genError', id: m.id, msg: String((err && err.message) || err) });
      }
    });
  }
};
