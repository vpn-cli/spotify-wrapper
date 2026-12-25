// Pass-through service worker. It keeps no part of the app, so nobody gets an old build.
// It keeps only the page that says "You're offline", and the files of that page.
const OFFLINE_CACHE = 'offline-v1';
const OFFLINE_PAGE = '/offline.html';
const OFFLINE_FILES = [OFFLINE_PAGE, '/fonts/fredoka-v17-latin.woff2', '/stickers/snoopy-v1/r5c1.png'];
const MEDIA_PATH_RE = /\.(?:mp4|webm|mp3|ogg|wav|m4a|aac|flac|png|jpe?g|webp|gif|avif|svg|ico)$/i;

async function saveOfflineFiles() {
  const cache = await caches.open(OFFLINE_CACHE);
  await cache.addAll(OFFLINE_FILES.map((file) => new Request(file, { cache: 'reload' })));
}

self.addEventListener('install', (event) => {
  // Immediately activate new service worker for existing visitors
  // A file that did not save must not hold back the update.
  event.waitUntil(Promise.all([self.skipWaiting(), saveOfflineFiles().catch(() => {})]));
});

self.addEventListener('activate', (event) => {
  // Purge any old caches that might linger from earlier visits, then claim all clients immediately
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(keys.filter((key) => key !== OFFLINE_CACHE).map((key) => caches.delete(key)));
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    return;
  }

  // The internet first. The saved copy is only for when there is none.
  if (OFFLINE_FILES.includes(url.pathname)) {
    event.respondWith(fetch(request).catch(() => caches.match(url.pathname)));
    return;
  }

  // Never intercept media, image, or byte-range streaming requests
  if (
    request.headers.has('range') ||
    request.destination === 'audio' ||
    request.destination === 'video' ||
    request.destination === 'image' ||
    url.pathname.startsWith('/videos/') ||
    MEDIA_PATH_RE.test(url.pathname)
  ) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_PAGE)));
    return;
  }

  // Pure pass-through for same-origin non-API document/app GETs: never cache, always fetch live
  event.respondWith(fetch(request));
});
