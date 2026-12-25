import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { ownAccessToken } from '@/lib/server/loginCookies';
import { isFromThisApp } from '@/lib/server/sameOrigin';
import { getAuthenticatedSpotifyUserId } from '@/lib/server/spotifyAuthUser';
import { isSpotifyMockMode } from '@/mocks/spotify/config';
import { coverColor, loadCover } from './cover';
import { secondsUntilNextLink } from './linkLimit';
import { isMockTrack } from './mockSongs';
import { isTrackId, shareIdFor } from './shareId';
import { fetchSpotifySong } from './spotifyTrack';
import { canStoreSongs, readSharedSong, renewSharedSong, saveSharedSong } from './store';

const MAX_BODY_CHARS = 200;

const refuse = (status: number, error: string, retryAfter?: number) =>
  NextResponse.json(
    { error, ...(retryAfter ? { retryAfter } : {}) },
    { status, headers: retryAfter ? { 'Retry-After': String(retryAfter) } : undefined },
  );

const link = (trackId: string) => NextResponse.json({ path: `/s/${shareIdFor(trackId)}` });

async function readTrackId(request: Request): Promise<unknown> {
  try {
    const text = await request.text();
    return text.length > MAX_BODY_CHARS ? null : JSON.parse(text)?.trackId;
  } catch {
    return null;
  }
}

/**
 * Makes the link of a song: { trackId } in, { path: '/s/...' } out.
 *
 * The caller names only the song. The title, the artists and the cover come from Spotify, so nobody can
 * put their own words or picture on a card of this site.
 */
export async function POST(request: Request) {
  if (!isFromThisApp(request)) return refuse(403, 'Forbidden: Origin mismatch');

  if (isSpotifyMockMode()) {
    const trackId = await readTrackId(request);
    return isMockTrack(trackId) ? link(trackId) : refuse(400, 'Not a Spotify track id');
  }

  const auth = await getAuthenticatedSpotifyUserId();
  if (!auth.ok) {
    if (auth.reason === 'unauthenticated') return refuse(401, 'Unauthorized');
    if (auth.reason === 'rate_limited') return refuse(429, auth.error, auth.retryAfter);
    return refuse(503, 'Upstream Spotify service unavailable');
  }

  const trackId = await readTrackId(request);
  if (!isTrackId(trackId)) return refuse(400, 'Not a Spotify track id');
  if (!canStoreSongs()) return refuse(503, 'Song links are not available');

  const wait = await secondsUntilNextLink(auth.userId);
  if (wait) return refuse(429, 'Too many song links', wait);

  const id = shareIdFor(trackId);
  try {
    const known = await readSharedSong(id);
    // A song that was saved without its color gets a second chance below.
    if (known && (known.color || !known.cover)) {
      await renewSharedSong(id);
      return link(trackId);
    }

    const accessToken = ownAccessToken(await cookies());
    if (!accessToken) return refuse(401, 'Unauthorized');
    const answer = await fetchSpotifySong(trackId, accessToken);
    if (!answer.ok) return refuse(answer.status, answer.error, answer.retryAfter);

    const color = await coverColor(await loadCover(answer.song.cover));
    await saveSharedSong(id, { ...answer.song, color });
    return link(trackId);
  } catch (error) {
    console.error('[Share] No link was made:', error instanceof Error ? error.message : error);
    return refuse(503, 'Song links are not available');
  }
}
