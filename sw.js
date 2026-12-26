const CACHE_NAME = 'pretend-internet-v15';

const PRECACHE = [
  './',
  './index.html',
  './places.json',
  './about.html',
  './verification.html',
  './portal-core.mjs',
  './site.webmanifest',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/fonts/bricolage-grotesque-latin.woff2',
  './assets/fonts/atkinson-regular-latin.woff2',
  './assets/fonts/atkinson-bold-latin.woff2',
  './apps/pocket-reader/index.html',
  './apps/pocket-reader/skin.css',
  './apps/pocket-reader/reader-core.mjs',
  './apps/pocket-notes/index.html',
  './apps/pocket-notes/skin.css',
  './apps/pocket-notes/notes-core.mjs',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);

    if (request.mode === 'navigate') {
      try {
        const fresh = await fetch(request);
        if (fresh && fresh.ok) await cache.put(request, fresh.clone());
        return fresh;
      } catch {
        const exact = await cache.match(request, { ignoreSearch: true });
        if (exact) return exact;
        const path = url.pathname.endsWith('/') ? `${url.pathname}index.html` : url.pathname;
        const byPath = await cache.match(path);
        if (byPath) return byPath;
        const home = await cache.match('./index.html');
        if (home) return home;
        return Response.error();
      }
    }

    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) {
      event.waitUntil(
        fetch(request)
          .then(async (fresh) => {
            if (fresh && fresh.ok) await cache.put(request, fresh.clone());
          })
          .catch(() => {})
      );
      return cached;
    }

    try {
      const fresh = await fetch(request);
      if (fresh && fresh.ok) await cache.put(request, fresh.clone());
      return fresh;
    } catch {
      return Response.error();
    }
  })());
});
