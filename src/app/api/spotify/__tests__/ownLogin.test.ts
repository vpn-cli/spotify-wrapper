// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const jar = vi.hoisted(() => new Map<string, string>());
const store = vi.hoisted(() => ({ reserve: vi.fn(), lock: vi.fn() }));
const reader = { get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined) };

vi.mock('next/headers', () => ({ cookies: vi.fn(async () => reader) }));
vi.mock('@/lib/server/redis', () => ({
  redis: null,
  hashToken: (token: string) => `hash-${token}`,
  keyPrefix: () => '',
  getSpotifyApiLock: async () => null,
  setSpotifyApiLock: store.lock,
  deleteByPattern: async () => {},
  reserveSpotifyRateLimit: store.reserve,
}));
vi.mock('@/db', () => ({
  db: { select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }) },
  lyricsCache: {},
}));

import { GET as callback } from '../callback/route';
import { GET as session } from '../session/route';
import { POST as logout } from '../logout/route';
import * as proxy from '../proxy/[...path]/route';
import { GET as lyrics } from '../../lyrics/route';
import { getAuthenticatedSpotifyUserId } from '@/lib/server/spotifyAuthUser';

const APP = 'http://127.0.0.1:3000';
const upstream = vi.fn();
const originalLive = process.env.SPOTIFY_LIVE;

/** What a browser does with the cookies of an answer. */
function keepCookies(res: { cookies: { getAll(): { name: string; value: string }[] } }) {
  for (const { name, value } of res.cookies.getAll()) value ? jar.set(name, value) : jar.delete(name);
}
const askProxy = (...path: string[]) =>
  proxy.GET(new Request(`${APP}/api/spotify/proxy/${path.map(encodeURIComponent).join('/')}`), { params: Promise.resolve({ path }) });
const askLyrics = () => {
  const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
  return lyrics(new NextRequest(`${APP}/api/lyrics?trackId=abc&title=a&artist=b`, { headers: { cookie } }));
};
const spotifyCalls = () => upstream.mock.calls.map(([url]) => String(url));

async function logIn(token: string) {
  jar.set('spotify_code_verifier', 'verifier');
  const cookie = 'spotify_code_verifier=verifier';
  upstream.mockResolvedValueOnce(Response.json({ access_token: token, refresh_token: `${token}-refresh`, expires_in: 3600 }));
  keepCookies(await callback(new NextRequest(`${APP}/api/spotify/callback?code=abc`, { headers: { host: '127.0.0.1:3000', cookie } })));
  upstream.mockClear();
}

beforeEach(() => {
  process.env.SPOTIFY_LIVE = '1';
  jar.clear();
  store.lock.mockReset();
  store.reserve.mockReset().mockResolvedValue({ allowed: true, retryAfter: 0, appCount: 0, userCount: 0 });
  upstream.mockReset().mockImplementation(async (url: string) =>
    String(url).includes('lrclib') ? Response.json([]) : Response.json({ id: 'person', name: 'Song', artists: [{ name: 'Artist' }] }),
  );
  vi.stubGlobal('fetch', upstream);
  for (const level of ['log', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (originalLive === undefined) delete process.env.SPOTIFY_LIVE;
  else process.env.SPOTIFY_LIVE = originalLive;
});

describe('a login that this app made', () => {
  it('opens the proxy, the lyrics and the personal routes', async () => {
    await logIn('own');
    expect((await askProxy('me')).status).toBe(200);
    expect(await getAuthenticatedSpotifyUserId()).toEqual({ ok: true, userId: 'person' });
    expect((await askLyrics()).status).toBe(200);
  });

  it('is renewed without a question', async () => {
    await logIn('first');
    jar.set('spotify_token_expires_at', '1');
    upstream.mockResolvedValueOnce(Response.json({ access_token: 'second', refresh_token: 'r2', expires_in: 3600 }));
    keepCookies(await session());
    expect(jar.get('spotify_access_token')).toBe('second');
    expect((await askProxy('me')).status).toBe(200);
  });

  it('leaves nothing behind after a logout', async () => {
    await logIn('own');
    keepCookies(await logout());
    expect([...jar.keys()].filter((name) => name.startsWith('spotify_'))).toEqual([]);
  });
});

describe('a login token from anywhere else', () => {
  beforeEach(async () => {
    await logIn('own'); // the caller may have an own login here, and puts another token in its place
    jar.set('spotify_access_token', 'foreign');
  });

  it('is refused everywhere, before the store or an outside service hears of it', async () => {
    expect((await askProxy('me')).status).toBe(401);
    expect(await getAuthenticatedSpotifyUserId()).toEqual({ ok: false, reason: 'unauthenticated' });
    expect((await askLyrics()).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
    expect(store.reserve).not.toHaveBeenCalled();
    expect(store.lock).not.toHaveBeenCalled();
  });

  it('is not handed out by the session', async () => {
    jar.delete('spotify_refresh_token');
    expect((await session()).status).toBe(401);
  });
});

describe('people who were logged in before the check existed', () => {
  beforeEach(async () => {
    await logIn('old');
    for (const name of jar.keys()) if (/proof/.test(name)) jar.delete(name);
  });

  it('get a new token once, and stay logged in', async () => {
    upstream.mockResolvedValueOnce(Response.json({ access_token: 'new', expires_in: 3600 }));
    const res = await session();
    expect((await res.json()).accessToken).toBe('new');
    keepCookies(res);
    upstream.mockClear();
    await session();
    expect(upstream).not.toHaveBeenCalled();
    expect((await askProxy('me')).status).toBe(200);
  });

  it('are not logged out when Spotify does not answer', async () => {
    upstream.mockResolvedValueOnce(new Response('down', { status: 503 }));
    const res = await session();
    expect(res.status).toBe(503);
    expect(res.cookies.getAll()).toEqual([]);
  });
});

describe('the Spotify proxy', () => {
  beforeEach(() => logIn('own'));

  it.each([[['..', '..', 'secret']], [['../../secret']], [['me?x=1#y']], [['me', 'player', '..']], [['me', '']]])(
    'refuses the path %j',
    async (path) => {
      expect((await askProxy(...path)).status).toBe(400);
      expect(upstream).not.toHaveBeenCalled();
    },
  );

  it('passes on the content, not the headers of Spotify', async () => {
    const headers = { 'set-cookie': 'a=b', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=600', 'retry-after': '3' };
    upstream.mockResolvedValueOnce(Response.json({ ok: true }, { headers }));
    const res = await askProxy('me', 'player', 'queue');
    expect(Object.fromEntries(res.headers)).toEqual({ 'content-type': 'application/json', 'retry-after': '3' });
    expect(spotifyCalls()).toEqual(['https://api.spotify.com/v1/me/player/queue']);
  });
});
