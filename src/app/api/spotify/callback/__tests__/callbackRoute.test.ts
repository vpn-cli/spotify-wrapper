// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from '../route';

const URL_BASE = 'http://127.0.0.1:3000/api/spotify/callback';
const withVerifier = { headers: { host: '127.0.0.1:3000', cookie: 'spotify_code_verifier=verifier' } };

describe('Spotify login callback', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sends a listener who cancelled back to the app', async () => {
    const res = await GET(new NextRequest(`${URL_BASE}?error=access_denied`, withVerifier));

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://127.0.0.1:3000/?spotify_auth=cancelled');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['Spotify reports another error', `${URL_BASE}?error=server_error`, withVerifier],
    ['there is no code', URL_BASE, withVerifier],
    ['the login took too long and its cookie is gone', `${URL_BASE}?code=abc`, { headers: { host: '127.0.0.1:3000' } }],
  ])('sends the listener back to the app when %s', async (_case, url, init) => {
    const res = await GET(new NextRequest(url, init));

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://127.0.0.1:3000/?spotify_auth=error');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('still logs a listener in', async () => {
    fetchMock.mockResolvedValue(Response.json({ access_token: 'access', refresh_token: 'refresh', expires_in: 3600 }));
    const res = await GET(new NextRequest(`${URL_BASE}?code=abc`, withVerifier));

    expect(res.headers.get('location')).toBe('http://127.0.0.1:3000/?spotify_auth=success');
    expect(res.cookies.get('spotify_access_token')?.value).toBe('access');
  });
});
