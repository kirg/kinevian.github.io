/* Pi by Heart service worker: everything is cached on install, so the app works fully offline.
   A new build (docs/pi/stamp_version.py) changes CACHE, which installs the new version. */
const CACHE = 'pi-b122';
const SHELL = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/version.js', 'js/digits.js', 'js/phrases.js', 'js/core.js', 'js/sound.js', 'js/voice.js', 'js/app.js'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('pi-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.cache === 'no-store') return; // the app asking the server directly (Settings: check for updates)
  e.respondWith(caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok && new URL(req.url).pathname.startsWith(new URL(self.registration.scope).pathname)) c.put(req, r.clone());
    return r;
  }).catch(() => (req.mode === 'navigate' ? c.match('index.html') : Response.error())))));
});
