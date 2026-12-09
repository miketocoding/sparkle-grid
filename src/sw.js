// Service worker template. The build (vite.config.ts) fills in VERSION and
// FILES and writes the result to dist/sw.js. Cache-first for the game's own
// files only; it never talks to any other origin.

const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = `sparkle-grid-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('sparkle-grid-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).catch(() =>
        // Offline and not cached: page navigations fall back to the game.
        req.mode === 'navigate' ? caches.match('./index.html') : Response.error(),
      );
    }),
  );
});
