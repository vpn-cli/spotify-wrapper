import { NextResponse } from 'next/server';
import { isFromThisApp } from '@/lib/server/sameOrigin';
import { getAuthenticatedSpotifyUserId } from '@/lib/server/spotifyAuthUser';
import { isSpotifyMockMode } from '@/mocks/spotify/config';
import { canStoreWidgets, inTime, secondsToWait } from './store';

/** The page waits 10 seconds for its whole call. */
const LOGIN_TIMEOUT_MS = 5_000;

export const refuse = (status: number, error: string, retryAfter?: number) =>
  NextResponse.json(
    { error, ...(retryAfter ? { retryAfter } : {}) },
    { status, headers: { 'Cache-Control': 'no-store', ...(retryAfter ? { 'Retry-After': String(retryAfter) } : {}) } },
  );

/** The logged-in person behind a request from this app's own page, or the answer that refuses it. */
export async function personOfPage(request: Request, kind: 'key' | 'song' | 'look'): Promise<{ userId: string } | { refusal: NextResponse }> {
  if (!isFromThisApp(request)) return { refusal: refuse(403, 'Forbidden: Origin mismatch') };
  if (isSpotifyMockMode()) return { userId: 'mock-user' };
  const auth = await inTime(getAuthenticatedSpotifyUserId(), LOGIN_TIMEOUT_MS).catch((error) => {
    console.warn('[Widget] The login was not checked in time:', error);
    return { ok: false, reason: 'upstream' } as const;
  });
  if (!auth.ok) {
    if (auth.reason === 'unauthenticated') return { refusal: refuse(401, 'Unauthorized') };
    if (auth.reason === 'rate_limited') return { refusal: refuse(429, auth.error, auth.retryAfter) };
    return { refusal: refuse(503, 'Upstream Spotify service unavailable') };
  }
  if (!canStoreWidgets()) return { refusal: refuse(503, 'Widgets are not available') };
  const wait = await secondsToWait(kind, auth.userId);
  return wait ? { refusal: refuse(429, 'Too many calls', wait) } : { userId: auth.userId };
}
