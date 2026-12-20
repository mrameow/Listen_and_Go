/* Service worker: makes the game installable and playable offline.
   Change VERSION whenever you update the game, so phones get the new files. */
const VERSION = 'lag-v2.3.0';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/main.js', 'js/content.js', 'js/state.js', 'js/fx.js', 'js/pwa.js',
  'js/audio/sfx.js', 'js/audio/voice.js', 'js/audio/kokoro-worker.js',
  'js/three/world.js', 'js/three/vehicles.js', 'js/three/captain.js', 'js/three/thumbs.js',
  'js/ui/dom.js', 'js/ui/icons.js', 'js/ui/screens.js',
  'vendor/three/three.module.min.js',
  'vendor/three/addons/geometries/RoundedBoxGeometry.js',
  'vendor/three/addons/environments/RoomEnvironment.js',
  'vendor/three/addons/utils/BufferGeometryUtils.js',
  'vendor/three/addons/controls/OrbitControls.js',
  'fonts/nunito-600.woff2', 'fonts/nunito-700.woff2', 'fonts/nunito-800.woff2', 'fonts/nunito-900.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  'audio/packs/index.json'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(SHELL);
    // Also save the voice packs (all clips, as JSON), so listening works with no internet.
    try {
      const m = await (await fetch('audio/packs/index.json', { cache: 'no-cache' })).json();
      await cache.addAll(Object.values(m.packs || {}));
    } catch (e) { /* packs will be cached the first time they are used */ }
    self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;   // e.g. live-voice model downloads
  // The pack list: network first, so new clips show up after "npm run build:audio".
  if (url.pathname.endsWith('/audio/packs/index.json')) {
    event.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(VERSION).then(k => k.put(req, c)); return r; }).catch(() => caches.match(req)));
    return;
  }
  // Voice clips, three.js and fonts never change: cache first.
  // Game code and pages: network first (so updates arrive), cache when offline.
  // (Only the top-level folders: js/audio/ is game code and must stay network first.)
  const rel = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  const stable = /^(audio|vendor|fonts|icons)\//.test(rel);
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    if (stable) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    }
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (e) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') return cache.match('index.html');
      throw e;
    }
  })());
});
