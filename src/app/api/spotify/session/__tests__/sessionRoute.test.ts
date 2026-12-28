// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('next/headers', () => ({
  cookies: vi.fn(),
}));

vi.mock('@/lib/server/spotifyAuthServer', () => ({
  refreshSpotifyToken: vi.fn(),
}));

vi.mock('@/mocks/spotify/config', () => ({
  isSpotifyMockMode: vi.fn().mockReturnValue(false),
  MOCK_ACCESS_TOKEN: 'mock_access',
  MOCK_REFRESH_TOKEN: 'mock_refresh',
}));

import { cookies } from 'next/headers';
import { refreshSpotifyToken } from '@/lib/server/spotifyAuthServer';
import { loginProofFor } from '@/lib/server/loginCookies';
import { GET } from '../route';

describe('/api/spotify/session Route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('on invalid_grant returns 401 and sets no Set-Cookie deletions', async () => {
    vi.mocked(cookies).mockResolvedValue({
      get: vi.fn((name: string) => {
        if (name === 'spotify_access_token') return undefined; // expired
        if (name === 'spotify_token_expires_at') return { value: '0' }; // expired
        if (name === 'spotify_refresh_token') return { value: 'losing_refresh_token' };
        return undefined;
      }),
    } as any);

    vi.mocked(refreshSpotifyToken).mockResolvedValue({
      success: false,
      status: 400,
      isInvalidGrant: true,
      errorText: '{"error":"invalid_grant","error_description":"Invalid refresh token"}',
      retryable: false,
    });

    const res = await GET();

    // 1. Status must be 401
    expect(res.status).toBe(401);

    const body = await res.json();
    expect(body.error).toBe('Session expired');

    // 2. Must NOT emit any Set-Cookie deletions (retaining cookies so winner's refresh is not erased)
    const setCookieHeaders = res.headers.getSetCookie?.() || [];
    expect(setCookieHeaders).toEqual([]);

    // Check that cookies list on the response object is empty
    expect(res.cookies.getAll()).toEqual([]);
  });

  describe('a login that ends soon', () => {
    const cookiesOf = (minutesLeft: number) => {
      const values: Record<string, string> = {
        spotify_access_token: 'old',
        spotify_login_proof: loginProofFor('old'),
        spotify_token_expires_at: String(Date.now() + minutesLeft * 60_000),
        spotify_refresh_token: 'refresh',
      };
      vi.mocked(cookies).mockResolvedValue({ get: (name: string) => (values[name] ? { value: values[name] } : undefined) } as any);
    };

    it.each([
      [30, 'old'],
      [9, 'new'],
    ])('with %i minutes left the page gets the %s one', async (minutesLeft, expected) => {
      cookiesOf(minutesLeft);
      vi.mocked(refreshSpotifyToken).mockResolvedValue({
        success: true, accessToken: 'new', refreshToken: 'refresh 2', expiresIn: 3600, expiresAt: Date.now() + 3_600_000,
      });
      expect((await (await GET()).json()).accessToken).toBe(expected);
    });

    it('stays good to its end while Spotify can not renew it', async () => {
      cookiesOf(9);
      vi.mocked(refreshSpotifyToken).mockResolvedValue({
        success: false, status: 503, isInvalidGrant: false, errorText: 'busy', retryable: true,
      });
      const res = await GET();
      expect(res.status).toBe(200);
      expect((await res.json()).accessToken).toBe('old');
    });
  });
});
