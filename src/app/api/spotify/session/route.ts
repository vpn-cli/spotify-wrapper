import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { ownAccessToken, setLoginCookies } from '@/lib/server/loginCookies';
import { refreshSpotifyToken } from '@/lib/server/spotifyAuthServer';
import { isSpotifyMockMode, MOCK_ACCESS_TOKEN, MOCK_REFRESH_TOKEN } from '@/mocks/spotify/config';

const RENEW_BEFORE_END_MS = 10 * 60_000;

export async function GET() {
  const cookieStore = await cookies();
  let accessToken = cookieStore.get('spotify_access_token')?.value;
  const refreshToken = cookieStore.get('spotify_refresh_token')?.value;
  const expiresAtStr = cookieStore.get('spotify_token_expires_at')?.value;
  const expiresAt = expiresAtStr ? parseInt(expiresAtStr, 10) : 0;

  // In mock mode: yield fake session/token so app loads signed in without Spotify OAuth
  if (isSpotifyMockMode()) {
    const mockAccessToken = accessToken || MOCK_ACCESS_TOKEN;
    const mockExpiresAt = expiresAt && expiresAt > Date.now() ? expiresAt : Date.now() + 3600 * 1000;
    const res = NextResponse.json({ accessToken: mockAccessToken, expiresAt: mockExpiresAt });

    if (!accessToken || !expiresAt || expiresAt <= Date.now()) {
      res.cookies.set('spotify_access_token', mockAccessToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: false,
        path: '/',
        maxAge: 3600,
      });
      res.cookies.set('spotify_token_expires_at', String(mockExpiresAt), {
        httpOnly: true,
        sameSite: 'lax',
        secure: false,
        path: '/',
        maxAge: 3600,
      });
      res.cookies.set('spotify_refresh_token', MOCK_REFRESH_TOKEN, {
        httpOnly: true,
        sameSite: 'lax',
        secure: false,
        path: '/',
        maxAge: 3600 * 24 * 30,
      });
    }

    return res;
  }

  // A token without this app's own signature is not a login here. People from before the signature get a new token once.
  accessToken = ownAccessToken(cookieStore) ?? undefined;

  // In good time: a weak network then has ten minutes to renew it, and the music never waits for a login.
  const isExpiringSoon = !expiresAt || expiresAt - Date.now() <= RENEW_BEFORE_END_MS;

  if ((!accessToken || isExpiringSoon) && refreshToken) {
    const refreshResult = await refreshSpotifyToken(refreshToken);

    if (refreshResult.success) {
      const res = NextResponse.json({ accessToken: refreshResult.accessToken, expiresAt: refreshResult.expiresAt });
      setLoginCookies(res, {
        accessToken: refreshResult.accessToken,
        expiresInSec: refreshResult.expiresIn,
        expiresAt: refreshResult.expiresAt,
        refreshToken: refreshResult.refreshToken,
      });
      return res;
    } else {
      // Differentiate between revoked token (invalid_grant) and transient blip / Spotify 5xx
      if (refreshResult.isInvalidGrant) {
        console.warn(`[${new Date().toISOString()}] [Spotify Session] Refresh token rejected with invalid_grant. Retaining session cookies.`);
        return NextResponse.json(
          { error: 'Session expired', details: refreshResult.errorText },
          { status: 401 }
        );
      } else {
        // Transient network or Spotify 5xx error: DO NOT delete cookies.
        console.warn(`[${new Date().toISOString()}] [Spotify Session] Transient refresh error (${refreshResult.status}). Retaining cookies.`);
        if (accessToken && expiresAt > Date.now()) {
          // Current access token hasn't strictly expired yet; return it with warning
          return NextResponse.json({
            accessToken,
            expiresAt,
            warning: 'Upstream refresh failed; retained existing access token',
          });
        }

        return NextResponse.json(
          {
            error: 'Spotify auth service temporarily unavailable',
            retryable: true,
            details: refreshResult.errorText,
          },
          { status: 503 }
        );
      }
    }
  }

  if (!accessToken) {
    return NextResponse.json({ error: 'No active session' }, { status: 401 });
  }

  return NextResponse.json({ accessToken, expiresAt });
}
