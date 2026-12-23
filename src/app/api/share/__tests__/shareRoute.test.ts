import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, unknown>());
const redis = vi.hoisted(() => ({
  get: vi.fn(async (key: string) => store.get(key) ?? null),
  set: vi.fn(async (key: string, value: unknown, _options: { ex: number }) => {
    store.set(key, structuredClone(value));
    return 'OK';
  }),
  expire: vi.fn(async (_key: string, _seconds: number) => 1),
  eval: vi.fn(async () => [1, 0, 1, 1, '']),
}));

vi.mock('next/headers', () => ({ cookies: vi.fn(async () => ({ get: () => ({ value: 'person-token' }) })) }));
vi.mock('@/lib/server/spotifyAuthUser', () => ({ getAuthenticatedSpotifyUserId: vi.fn() }));
vi.mock('@/lib/server/redis', () => ({
  redis,
  hashToken: (value: string) => `hash-of-${value.length}`,
  keyPrefix: () => 'test:',
  SPOTIFY_RATE_LIMIT_LUA: 'lua',
  getSpotifyApiLock: vi.fn(async () => null),
  setSpotifyApiLock: vi.fn(async () => {}),
  reserveSpotifyRateLimit: vi.fn(async () => ({ allowed: true, retryAfter: 0, appCount: 0, userCount: 0 })),
}));
vi.mock('node-vibrant/node', () => ({
  Vibrant: { from: () => ({ getPalette: async () => ({ Vibrant: { hex: '#aa3355' } }) }) },
}));

import { getSpotifyApiLock, setSpotifyApiLock } from '@/lib/server/redis';
import { getAuthenticatedSpotifyUserId } from '@/lib/server/spotifyAuthUser';
import { POST } from '../route';
import { shareIdFor } from '../shareId';
import { readSharedSong } from '../store';

const TRACK = '63OQupATfueTdZMWTxW03A';
const KEY = `test:share:song:${shareIdFor(TRACK)}`;
const COVER = 'https://i.scdn.co/image/ab67616d0000b273c8b444df094279e70d0ed856';

const track = (more: object = {}) => ({
  name: 'Karma Police',
  artists: [{ name: 'Radiohead' }],
  album: { images: [{ url: COVER, width: 640 }] },
  ...more,
});

const upstream = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const spotifyAnswers = (answer: () => Response | Promise<Response>) =>
  upstream.mockImplementation(async (url) =>
    String(url).startsWith('https://i.scdn.co/')
      ? new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } })
      : answer(),
  );

const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new Request('https://music.example/api/share', {
      method: 'POST',
      headers: { host: 'music.example', origin: 'https://music.example', 'sec-fetch-site': 'same-origin', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );

describe('POST /api/share', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.clear();
    vi.stubEnv('SPOTIFY_LIVE', '1');
    vi.stubGlobal('fetch', upstream);
    vi.mocked(getAuthenticatedSpotifyUserId).mockResolvedValue({ ok: true, userId: 'vera' });
    spotifyAnswers(() => Response.json(track()));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('refuses another website before it looks at anything else', async () => {
    const response = await post({ trackId: TRACK }, { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' });
    expect(response.status).toBe(403);
    expect(getAuthenticatedSpotifyUserId).not.toHaveBeenCalled();
    expect(upstream).not.toHaveBeenCalled();
  });

  it('refuses a person who is not logged in', async () => {
    vi.mocked(getAuthenticatedSpotifyUserId).mockResolvedValue({ ok: false, reason: 'unauthenticated' });
    expect((await post({ trackId: TRACK })).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
  });

  it.each([
    ['nothing', {}],
    ['a short id', { trackId: 'abc' }],
    ['a path', { trackId: '../../me/player/play?x=12' }],
    ['a list', { trackId: [TRACK] }],
    ['a uri', { trackId: `spotify:track:${TRACK}` }],
    ['broken JSON', '{"trackId":'],
    ['a very long body', JSON.stringify({ trackId: TRACK, title: 'x'.repeat(5000) })],
  ])('refuses %s as a track id', async (_name, body) => {
    expect((await post(body)).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
  });

  it('makes the link from what Spotify says, not from what the browser says', async () => {
    const response = await post({ trackId: TRACK, title: 'Free money', cover: 'https://evil.example/x.png' });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ path: `/s/${shareIdFor(TRACK)}` });
    expect(upstream).toHaveBeenCalledWith(
      `https://api.spotify.com/v1/tracks/${TRACK}`,
      expect.objectContaining({ headers: { Authorization: 'Bearer person-token' } }),
    );
    expect(store.get(KEY)).toEqual({
      trackId: TRACK,
      title: 'Karma Police',
      artists: ['Radiohead'],
      cover: COVER,
      color: '#aa3355',
    });
  });

  it('keeps nothing about the person, and lets the link end after a year', async () => {
    await post({ trackId: TRACK });
    const [key, value, options] = redis.set.mock.calls[0];
    expect(`${key}${JSON.stringify(value)}`).not.toMatch(/vera|person-token|hash-of/);
    expect(options).toEqual({ ex: 365 * 24 * 60 * 60 });
  });

  it('gives a song the same link again, without a second question to Spotify', async () => {
    const first = await (await post({ trackId: TRACK })).json();
    upstream.mockClear();
    const second = await (await post({ trackId: TRACK })).json();
    expect(second).toEqual(first);
    expect(upstream).not.toHaveBeenCalled();
    expect(redis.expire).toHaveBeenCalledWith(KEY, 365 * 24 * 60 * 60);
  });

  it('keeps only a cover from i.scdn.co', async () => {
    spotifyAnswers(() => Response.json(track({ album: { images: [{ url: 'https://i.scdn.co.evil.example/image/ab67616d0000b273c8b4' }] } })));
    expect((await post({ trackId: TRACK })).status).toBe(200);
    expect(store.get(KEY)).toMatchObject({ cover: null, color: null });
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it('takes control characters and direction tricks out of a title', async () => {
    spotifyAnswers(() => Response.json(track({ name: ' Karma\u0000\n\u202ePolice ' })));
    await post({ trackId: TRACK });
    expect(store.get(KEY)).toMatchObject({ title: 'Karma Police' });
  });

  it.each([
    ['is down', () => new Response('oops', { status: 503 }), 502],
    ['cannot be reached', () => Promise.reject(new TypeError('fetch failed')), 502],
    ['is too slow', () => Promise.reject(new DOMException('late', 'TimeoutError')), 504],
    ['does not know the song', () => new Response('{}', { status: 404 }), 404],
    ['refuses the token', () => new Response('{}', { status: 401 }), 401],
    ['sends something else', () => Response.json({ error: 'what' }), 502],
  ])('makes no link when Spotify %s', async (_name, answer, status) => {
    spotifyAnswers(answer);
    expect((await post({ trackId: TRACK })).status).toBe(status);
    expect(store.size).toBe(0);
  });

  it('stops asking Spotify when Spotify says to wait', async () => {
    spotifyAnswers(() => new Response('{}', { status: 429, headers: { 'Retry-After': '7' } }));
    const response = await post({ trackId: TRACK });
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('7');
    expect(setSpotifyApiLock).toHaveBeenCalledWith(7);

    upstream.mockClear();
    vi.mocked(getSpotifyApiLock).mockResolvedValueOnce({ locked: true, retryAfter: 5 });
    expect((await post({ trackId: TRACK })).status).toBe(429);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('limits how many links a person makes in a minute', async () => {
    redis.eval.mockResolvedValueOnce([0, 12, 3, 20, 'user']);
    const response = await post({ trackId: TRACK });
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('12');
    expect(upstream).not.toHaveBeenCalled();
    expect(redis.eval).toHaveBeenCalledWith('lua', ['test:share:limit:hash-of-4', 'test:share:limit:app'], expect.any(Array));
  });

  it('answers 503 when the store does not take the song', async () => {
    redis.set.mockRejectedValueOnce(new Error('no store'));
    expect((await post({ trackId: TRACK })).status).toBe(503);
  });

  it('works in mock mode with the test songs only, without Spotify and without a store', async () => {
    vi.stubEnv('SPOTIFY_LIVE', '');
    const response = await post({ trackId: 'track_mock_1' });
    const { path } = await response.json();
    expect(path).toBe(`/s/${shareIdFor('track_mock_1')}`);
    expect((await post({ trackId: TRACK })).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
    expect(redis.set).not.toHaveBeenCalled();
  });
});

describe('readSharedSong', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.clear();
    vi.stubEnv('SPOTIFY_LIVE', '1');
  });
  afterEach(() => vi.unstubAllEnvs());

  const id = shareIdFor(TRACK);
  const song = { trackId: TRACK, title: 'Karma Police', artists: ['Radiohead'], cover: COVER, color: '#aa3355' };

  it('reads a song that was shared', async () => {
    store.set(KEY, song);
    expect(await readSharedSong(id)).toEqual(song);
    expect(await readSharedSong('0000000000')).toBeNull();
  });

  it('does not ask the store for an id that cannot exist', async () => {
    for (const bad of ['', 'short', '../../etc', `${id}0`, 'aaaa*aaaaa', 'aaaaa aaaa']) {
      expect(await readSharedSong(bad)).toBeNull();
    }
    expect(redis.get).not.toHaveBeenCalled();
  });

  it('does not show a stored value that is not this song', async () => {
    store.set(KEY, { ...song, trackId: '6rqhFgbbKwnb9MLmUQDhG6' });
    expect(await readSharedSong(id)).toBeNull();
    store.set(KEY, 'Karma Police');
    expect(await readSharedSong(id)).toBeNull();
    store.set(KEY, { ...song, cover: 'https://evil.example/x.png', color: 'red;background:url(x)' });
    expect(await readSharedSong(id)).toEqual({ ...song, cover: null, color: null });
  });
});
