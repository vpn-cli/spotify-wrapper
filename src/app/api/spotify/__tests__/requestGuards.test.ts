// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('next/headers', async () => {
  const { loginProofFor } = await import('@/lib/server/loginCookies');
  const values: Record<string, string> = {
    spotify_access_token: 'token',
    spotify_login_proof: loginProofFor('token'),
    spotify_refresh_token: 'refresh',
    spotify_token_expires_at: '1',
  };
  return { cookies: vi.fn(async () => ({ get: (name: string) => ({ name, value: values[name] }) })) };
});
vi.mock('@/lib/server/redis', () => ({
  redis: null,
  hashToken: () => 'hash',
  keyPrefix: () => '',
  getSpotifyApiLock: async () => null,
  setSpotifyApiLock: async () => {},
  deleteByPattern: async () => {},
  reserveSpotifyRateLimit: async () => ({ allowed: true, retryAfter: 0, appCount: 0, userCount: 0 }),
}));

import * as proxy from '../proxy/[...path]/route';
import { GET as session } from '../session/route';
import { GET as callback } from '../callback/route';
import { POST as logout } from '../logout/route';
import { GET as palette } from '../../album-palette/route';
import nextConfig from '../../../../../next.config';

const APP = 'http://127.0.0.1:3000';
const EVIL = { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' };
const OWN = { origin: APP, 'sec-fetch-site': 'same-origin' };

const upstream = vi.fn();
const originalFetch = global.fetch;
const originalLive = process.env.SPOTIFY_LIVE;

beforeEach(() => {
  process.env.SPOTIFY_LIVE = '1';
  upstream.mockReset().mockImplementation(async () => new Response(null, { status: 204 }));
  global.fetch = upstream as unknown as typeof fetch;
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  global.fetch = originalFetch;
  if (originalLive === undefined) delete process.env.SPOTIFY_LIVE;
  else process.env.SPOTIFY_LIVE = originalLive;
  vi.restoreAllMocks();
});

const write = (method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', headers: Record<string, string>) =>
  proxy[method](new Request(`${APP}/api/spotify/proxy/me/library?uris=spotify:track:a`, { method, headers: { host: '127.0.0.1:3000', ...headers } }), {
    params: Promise.resolve({ path: ['me', 'library'] }),
  });

describe('requests that another website sends', () => {
  it.each(['POST', 'PUT', 'PATCH', 'DELETE'] as const)('%s to the Spotify proxy is refused', async (method) => {
    expect((await write(method, EVIL)).status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('is refused when it has only one of the two headers', async () => {
    expect((await write('PUT', { origin: EVIL.origin })).status).toBe(403);
    expect((await write('PUT', { 'sec-fetch-site': 'same-site' })).status).toBe(403);
    expect((await write('PUT', { origin: 'null' })).status).toBe(403);
  });

  it("the app's own request goes through", async () => {
    expect((await write('PUT', OWN)).status).toBe(204);
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it('cannot log a listener out, or have a picture read', async () => {
    const ask = (path: string, method: string) => new Request(`${APP}${path}`, { method, headers: EVIL });
    expect((await logout(ask('/api/spotify/logout', 'POST'))).status).toBe(403);
    expect((await palette(ask('/api/album-palette?url=https%3A%2F%2Fi.scdn.co%2Fimage%2Fa', 'GET'))).status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
  });
});

describe('login cookies', () => {
  const TOKENS = { access_token: 'a', refresh_token: 'r', expires_in: 3600 };
  const NAMES = ['spotify_access_token', 'spotify_login_proof', 'spotify_token_expires_at', 'spotify_refresh_token'];

  it.each([
    ['the login', () => callback(new NextRequest(`${APP}/api/spotify/callback?code=c`, { headers: { cookie: 'spotify_code_verifier=v' } }))],
    ['a new token', () => session()],
  ])('after %s, no other website can make the browser send them', async (_name, run) => {
    upstream.mockImplementation(async () => Response.json(TOKENS));
    const set = (await run()).headers.getSetCookie();
    for (const name of NAMES) {
      expect(set.find((c) => c.startsWith(`${name}=`) && !/Max-Age=0/i.test(c))).toMatch(/HttpOnly.*SameSite=lax|SameSite=lax.*HttpOnly/i);
    }
  });
});

describe('Spotify does not answer', () => {
  it('the proxy stops waiting and says so', async () => {
    const limits: number[] = [];
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      limits.push(ms);
      return AbortSignal.abort(new DOMException('slow', 'TimeoutError'));
    });
    upstream.mockImplementation(async (_url: string, init?: RequestInit) => {
      init?.signal?.throwIfAborted();
      return new Response(null, { status: 204 });
    });
    expect((await write('PUT', OWN)).status).toBe(504);
    expect(limits).toEqual([10_000]);
  });
});

describe('answers', () => {
  it('every page says who may frame it, and that types are not to be guessed', async () => {
    const rules = await nextConfig.headers!();
    const everyPage = Object.fromEntries(rules.find((r) => r.source === '/:path*')!.headers.map((h) => [h.key, h.value]));
    expect(everyPage['Content-Security-Policy']).toContain("frame-ancestors 'self'");
    expect(everyPage['X-Content-Type-Options']).toBe('nosniff');
    expect(everyPage['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
