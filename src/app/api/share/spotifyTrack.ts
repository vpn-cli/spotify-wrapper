import { getSpotifyApiLock, hashToken, reserveSpotifyRateLimit, setSpotifyApiLock } from '@/lib/server/redis';
import { recordUpstreamSpotifyRequest } from '@/lib/server/spotifyLogger';
import { songFromSpotify, type SharedSong } from './sharedSong';

const SPOTIFY_TIMEOUT_MS = 4_000;

export type TrackAnswer =
  | { ok: true; song: SharedSong }
  | { ok: false; status: 401 | 404 | 429 | 502 | 504; error: string; retryAfter?: number };

/** Asks Spotify for the song with the person's own token, inside the same limits as the proxy. */
export async function fetchSpotifySong(trackId: string, accessToken: string): Promise<TrackAnswer> {
  const lock = await getSpotifyApiLock();
  if (lock) return { ok: false, status: 429, error: 'Too Many Requests', retryAfter: lock.retryAfter };

  const slot = await reserveSpotifyRateLimit(hashToken(accessToken), 'tracks (share)');
  if (!slot.allowed) return { ok: false, status: 429, error: 'Too Many Requests', retryAfter: slot.retryAfter };

  const url = `https://api.spotify.com/v1/tracks/${trackId}`;
  try {
    recordUpstreamSpotifyRequest(url);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(SPOTIFY_TIMEOUT_MS),
    });

    if (response.status === 401) return { ok: false, status: 401, error: 'Unauthorized' };
    if (response.status === 429) {
      const retryAfter = parseInt(response.headers.get('Retry-After') ?? '', 10) || 60;
      await setSpotifyApiLock(retryAfter);
      return { ok: false, status: 429, error: 'Too Many Requests', retryAfter };
    }
    if (response.status === 400 || response.status === 404) {
      return { ok: false, status: 404, error: 'Spotify has no such song' };
    }
    if (!response.ok) return { ok: false, status: 502, error: 'Spotify did not answer' };

    const song = songFromSpotify(trackId, await response.json());
    return song ? { ok: true, song } : { ok: false, status: 502, error: 'Spotify did not send a song' };
  } catch (error) {
    if ((error as Error | null)?.name === 'TimeoutError') {
      return { ok: false, status: 504, error: 'Spotify did not answer in time' };
    }
    console.warn('[Share] Spotify did not answer:', error instanceof Error ? error.message : error);
    return { ok: false, status: 502, error: 'Spotify did not answer' };
  }
}
