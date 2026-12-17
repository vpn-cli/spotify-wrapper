/**
 * Which image URLs the album-palette route may fetch.
 *
 * The route runs on a server that is reachable from the internet (through the
 * tunnel), so it must never fetch a URL a caller picks. It accepts only:
 *  - same-origin relative image paths (mock-mode art in `public/`), and
 *  - HTTPS images on Spotify's image CDN hosts, on the default port.
 * IP addresses, `localhost`, credentials, other schemes and other hosts are
 * rejected before any request is sent. Redirects are checked hop by hop.
 */

/** Spotify image hosts the app receives in Web API image objects. */
export const SPOTIFY_IMAGE_HOSTS: ReadonlySet<string> = new Set([
  'i.scdn.co', // album, track, artist and episode art
  'mosaic.scdn.co', // 4-cover playlist mosaics
  'image-cdn-ak.spotifycdn.com', // uploaded playlist covers
  'image-cdn-fa.spotifycdn.com', // uploaded playlist covers
]);

const IMAGE_PATH = /^\/[A-Za-z0-9._~\-/]+\.(?:png|jpe?g|webp|gif|avif)$/i;

export const FETCH_TIMEOUT_MS = 5_000;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_REDIRECTS = 3;

export function isAllowedSpotifyImage(url: URL): boolean {
  return (
    url.protocol === 'https:' &&
    url.username === '' &&
    url.password === '' &&
    url.port === '' &&
    SPOTIFY_IMAGE_HOSTS.has(url.hostname)
  );
}

function isSafeRelativeImagePath(raw: string): boolean {
  if (!raw.startsWith('/') || raw.startsWith('//')) return false;
  if (!IMAGE_PATH.test(raw)) return false;
  // No `..` or `.` segments, no empty segments, nothing under /api.
  const segments = raw.slice(1).split('/');
  if (segments.some((s) => s === '' || s === '.' || s === '..')) return false;
  return segments[0] !== 'api';
}

/**
 * Turns the `url` query value into the first URL to fetch, or null when the
 * value is not allowed.
 */
export function resolveImageUrl(raw: string, requestUrl: string): URL | null {
  if (isSafeRelativeImagePath(raw)) {
    return new URL(raw, new URL(requestUrl).origin);
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  return isAllowedSpotifyImage(parsed) ? parsed : null;
}
