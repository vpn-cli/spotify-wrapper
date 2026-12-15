// Pass-through service worker with NO caching
// Meets Chrome PWA installability & beforeinstallprompt criteria without caching stale builds
const SW_VERSION = 'v3-no-cache-passthrough';
const MEDIA_PATH_RE = /\.(?:mp4|webm|mp3|ogg|wav|m4a|aac|flac|png|jpe?g|webp|gif|avif|svg|ico)$/i;

self.addEventListener('install', (event) => {
  // Immediately activate new service worker for existing visitors
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  // Purge any old caches that might linger from earlier visits, then claim all clients immediately
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(keys.map((key) => caches.delete(key)));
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

  // Pure pass-through for same-origin non-API document/app GETs: never cache, always fetch live
  event.respondWith(fetch(request));
});
