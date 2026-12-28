// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, unknown>());
const ttls = vi.hoisted(() => new Map<string, number>());
const ops = vi.hoisted(() => [] as string[]);
const lockState = vi.hoisted(() => ({ current: null as { locked: boolean; retryAfter: number } | null }));
const rateLimit = vi.hoisted(() => ({ result: [1, 0, 1, 1, ''] as [number, number, number, number, string] }));

const redis = vi.hoisted(() => ({
  get: vi.fn(async (key: string) => store.get(key) ?? null),
  set: vi.fn(async (key: string, value: unknown, options?: { ex?: number; nx?: boolean; px?: number }) => {
    if (options?.nx && store.has(key)) return null;
    store.set(key, structuredClone(value));
    if (options?.ex !== undefined) ttls.set(key, options.ex);
    ops.push(key);
    return 'OK';
  }),
  del: vi.fn(async (...keys: string[]) => keys.filter((key) => store.delete(key)).length),
  expire: vi.fn(async (key: string) => (store.has(key) ? 1 : 0)),
  eval: vi.fn(async (script: string, keys: string[], args: (number | string)[]) => {
    if (keys[0].startsWith('test:widget:person:')) {
      const person = (store.get(keys[0]) ?? {}) as Record<string, string>; // the same step as SWAP_KEY_LUA
      store.set(keys[0], { ...person, [String(args[0])]: args[1] });
      return person[String(args[0])] ?? null;
    }
    if (keys[0].startsWith('test:widget:song:')) {
      const kept = store.get(keys[0]) as { heardAt: string } | undefined; // the same rule as KEEP_NEWEST_SONG_LUA
      if (kept && kept.heardAt > String(args[1])) return 0;
      store.set(keys[0], JSON.parse(String(args[0])));
      ttls.set(keys[0], Number(args[2]));
      ops.push(keys[0]);
      return 1;
    }
    if (script.includes("redis.call('get'")) {
      if (store.get(keys[0]) === args[0]) {
        store.delete(keys[0]);
        return 1;
      }
      return 0;
    }
    return rateLimit.result;
  }),
}));

vi.mock('@/lib/server/spotifyAuthUser', () => ({ getAuthenticatedSpotifyUserId: vi.fn() }));
vi.mock('@/lib/server/spotifyAuthServer', () => ({ refreshSpotifyToken: vi.fn() }));
vi.mock('@/lib/server/redis', () => ({
  redis,
  hashToken: (value: string) => `hash(${[...value].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 1e9, 7)})`,
  keyPrefix: () => 'test:',
  SPOTIFY_RATE_LIMIT_LUA: 'lua',
  getSpotifyApiLock: vi.fn(async () => lockState.current),
  setSpotifyApiLock: vi.fn(async (retryAfter: number) => {
    lockState.current = { locked: true, retryAfter };
  }),
}));
vi.mock('next/server', async (load) => ({
  ...(await load<typeof import('next/server')>()),
  after: (work: () => Promise<unknown>) => {
    void work();
  },
}));
vi.mock('@/db', () => {
  const query = { from: () => query, where: () => query, orderBy: () => query, limit: async () => [] };
  return { memories: {}, db: { select: () => query } };
});

import { NextRequest } from 'next/server';
import { getSpotifyApiLock, hashToken, setSpotifyApiLock } from '@/lib/server/redis';
import { refreshSpotifyToken } from '@/lib/server/spotifyAuthServer';
import { getAuthenticatedSpotifyUserId } from '@/lib/server/spotifyAuthUser';
import { accessTokenFor, buttonsAreOffered, hasWidgetLogin, keepWidgetLogin, WIDGET_LOGIN_COOKIE, WIDGET_LOGIN_SCOPE } from '@/lib/server/widgetLogin';
import { MOCK_WIDGET_SONGS } from '@/mocks/spotify/widgetPlayer';
import { GET as spotifyCallback } from '@/app/api/spotify/callback/route';
import { POST as control } from '../control/route';
import { GET as feed } from '../feed/route';
import { DELETE as deleteKey, GET as getKey, POST as makeKey } from '../key/route';
import { GET as startWidgetLogin } from '../login/route';
import { POST as sendSong } from '../song/route';
import { mockStore } from '../store';

const SECRET_KEY = 'k'.repeat(32);
const COVER_640 = 'https://i.scdn.co/image/cover640';
const COVER_300 = 'https://i.scdn.co/image/cover300';
const COVER_64 = 'https://i.scdn.co/image/cover64';
const HOME = { host: 'music.example', origin: 'https://music.example', 'sec-fetch-site': 'same-origin' };

const refreshKey = (userId: string) => `test:widget:login:refresh:${hashToken(userId)}`;
const accessKey = (userId: string) => `test:widget:login:access:${hashToken(userId)}`;
const lockKey = (userId: string) => `test:widget:login:lock:${hashToken(userId)}`;

const page = (path: string, method: string, body?: unknown) =>
  new Request(`https://music.example/api/widget/${path}`, {
    method,
    headers: HOME,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });

const makeWidgetKey = async () => (await (await makeKey(page('key', 'POST'))).json()).key as string;
const callFeed = (key: string) => feed(new Request('https://music.example/api/widget/feed', { headers: { Authorization: `Bearer ${key}` } }));
const callControl = (key: string, body: unknown) =>
  control(
    new Request('https://music.example/api/widget/control', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );

const pageSong = (more: Record<string, unknown> = {}) => ({
  id: '63OQ',
  title: 'Paper Boats',
  artist: 'Lake Day',
  cover: COVER_300,
  colour: '#1f7f88',
  durationMs: 240_000,
  positionMs: 60_000,
  isPlaying: true,
  ...more,
});

const spotifyPlayer = (more: Record<string, unknown> = {}) => ({
  is_playing: true,
  progress_ms: 60_000,
  currently_playing_type: 'track',
  item: {
    id: '63OQ',
    type: 'track',
    name: 'Paper Boats',
    duration_ms: 240_000,
    artists: [{ name: 'Lake Day' }],
    album: {
      images: [
        { url: COVER_640, width: 640 },
        { url: COVER_300, width: 300 },
        { url: COVER_64, width: 64 },
      ],
    },
  },
  ...more,
});

const cookieHeader = (state: string, verifier = 'verifier-123') =>
  `${WIDGET_LOGIN_COOKIE}=${Buffer.from(JSON.stringify({ state, verifier }), 'utf8').toString('base64url')}`;

describe('widget buttons on the server', () => {
  const mockFetch = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-24T10:00:00Z'), toFake: ['Date'] });
    vi.clearAllMocks();
    store.clear();
    ttls.clear();
    ops.length = 0;
    mockStore().clear();
    lockState.current = null;
    rateLimit.result = [1, 0, 1, 1, ''];
    vi.stubEnv('SPOTIFY_LIVE', '1');
    vi.stubEnv('WIDGET_LOGIN_KEY', SECRET_KEY);
    vi.stubEnv('NEXT_PUBLIC_SPOTIFY_CLIENT_ID', 'client-id-123');
    vi.stubGlobal('fetch', mockFetch);
    mockFetch.mockReset();
    vi.mocked(getAuthenticatedSpotifyUserId).mockResolvedValue({ ok: true, userId: 'vera' });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('locks and opens a widget login, refuses another person, and removes tampered records', async () => {
    expect(buttonsAreOffered()).toBe(true);
    await keepWidgetLogin('vera', 'secret-refresh-token');
    const saved = store.get(refreshKey('vera'));
    expect(typeof saved).toBe('string');
    expect(saved).not.toContain('secret-refresh-token');
    expect(ttls.get(refreshKey('vera'))).toBe(180 * 24 * 60 * 60);
    expect(await hasWidgetLogin('vera')).toBe(true);

    // Copied under another person's key: AAD mismatch removes it.
    store.set(refreshKey('alex'), saved);
    expect(await hasWidgetLogin('alex')).toBe(false);
    expect(store.has(refreshKey('alex'))).toBe(false);
    expect(await hasWidgetLogin('vera')).toBe(true);

    // Flipping one character breaks GCM verification and removes the record.
    const text = saved as string;
    const mid = Math.floor(text.length / 2);
    const flipped = text.slice(0, mid) + (text[mid] === 'A' ? 'B' : 'A') + text.slice(mid + 1);
    store.set(refreshKey('vera'), flipped);
    expect(await accessTokenFor('vera')).toBeNull();
    expect(store.has(refreshKey('vera'))).toBe(false);
  });

  it('renews once for two calls at the same time and saves the new refresh token first', async () => {
    await keepWidgetLogin('vera', 'old-refresh');
    ops.length = 0;
    vi.mocked(refreshSpotifyToken).mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 80));
      return {
        success: true,
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        expiresIn: 3600,
        expiresAt: Date.now() + 3600_000,
      };
    });

    const [first, second] = await Promise.all([accessTokenFor('vera'), accessTokenFor('vera')]);
    expect([first, second]).toEqual(['new-access', 'new-access']);
    expect(refreshSpotifyToken).toHaveBeenCalledTimes(1);
    expect(refreshSpotifyToken).toHaveBeenCalledWith('old-refresh');

    const refreshPos = ops.indexOf(refreshKey('vera'));
    const accessPos = ops.indexOf(accessKey('vera'));
    expect(refreshPos).toBeGreaterThan(-1);
    expect(accessPos).toBeGreaterThan(refreshPos);
    expect(ttls.get(refreshKey('vera'))).toBe(180 * 24 * 60 * 60);
    expect(ttls.get(accessKey('vera'))).toBe(3510);
    expect(store.has(lockKey('vera'))).toBe(false);

    // Next call uses the kept access token without renewing again.
    expect(await accessTokenFor('vera')).toBe('new-access');
    expect(refreshSpotifyToken).toHaveBeenCalledTimes(1);

    // Drop the access token and verify the NEW refresh token is used.
    store.delete(accessKey('vera'));
    vi.mocked(refreshSpotifyToken).mockResolvedValueOnce({
      success: true,
      accessToken: 'third-access',
      refreshToken: 'third-refresh',
      expiresIn: 3600,
      expiresAt: Date.now() + 3600_000,
    });
    expect(await accessTokenFor('vera')).toBe('third-access');
    expect(refreshSpotifyToken).toHaveBeenLastCalledWith('new-refresh');
  });

  it('forgets the login on invalid_grant and keeps it on other faults', async () => {
    await keepWidgetLogin('vera', 'old-refresh');
    vi.mocked(refreshSpotifyToken).mockResolvedValueOnce({
      success: false,
      status: 503,
      isInvalidGrant: false,
      errorText: 'temporary',
      retryable: true,
    });
    await expect(accessTokenFor('vera')).rejects.toThrow();
    expect(store.has(refreshKey('vera'))).toBe(true);

    vi.mocked(refreshSpotifyToken).mockResolvedValueOnce({
      success: false,
      status: 400,
      isInvalidGrant: true,
      errorText: 'invalid_grant',
      retryable: false,
    });
    expect(await accessTokenFor('vera')).toBeNull();
    expect(store.has(refreshKey('vera'))).toBe(false);
    expect(store.has(accessKey('vera'))).toBe(false);
  });

  it('keeps three people apart who press a button at the same moment', async () => {
    const people = ['vera', 'alex', 'noor'];
    const keys: string[] = [];
    for (const person of people) {
      vi.mocked(getAuthenticatedSpotifyUserId).mockResolvedValue({ ok: true, userId: person });
      keys.push(await makeWidgetKey());
      await sendSong(page('song', 'POST', pageSong({ title: `Song of ${person}` })));
      await keepWidgetLogin(person, `refresh-${person}`);
    }
    vi.mocked(refreshSpotifyToken).mockImplementation(async (refreshToken) => ({
      success: true,
      accessToken: refreshToken.replace('refresh', 'access'),
      refreshToken,
      expiresIn: 3600,
      expiresAt: Date.now() + 3600_000,
    }));
    const pressed: string[] = [];
    mockFetch.mockImplementation(async (url, init) => {
      const person = String((init?.headers as Record<string, string>).Authorization).replace('Bearer access-', '');
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (init?.method === 'GET') return Response.json(spotifyPlayer({ item: { ...spotifyPlayer().item, name: `Song of ${person}` } }));
      pressed.push(`${person} ${String(url).split('/').pop()}`);
      return new Response(null, { status: 204 });
    });

    const answers = await Promise.all(keys.map((key, i) => callControl(key, { do: i === 1 ? 'play' : 'pause' })));

    expect(answers.map((answer) => answer.status)).toEqual([200, 200, 200]);
    const titles = (await Promise.all(answers.map((answer) => answer.json()))).map((answer) => answer.song.title);
    expect(titles).toEqual(people.map((person) => `Song of ${person}`));
    expect(pressed.sort()).toEqual(['alex play', 'noor pause', 'vera pause']);
  });

  it('answers every status of control', async () => {
    const key = await makeWidgetKey();
    await sendSong(page('song', 'POST', pageSong()));

    expect((await callControl('wrong', { do: 'pause' })).status).toBe(401);
    for (const bad of ['no json', '{}', JSON.stringify({ do: 'rewind' }), JSON.stringify({ do: 'pause', pad: 'x'.repeat(210) })]) {
      expect((await callControl(key, bad)).status).toBe(400);
    }

    rateLimit.result = [0, 17, 0, 0, 'user'];
    const limited = await callControl(key, { do: 'pause' });
    expect([limited.status, limited.headers.get('Retry-After')]).toEqual([429, '17']);
    rateLimit.result = [1, 0, 1, 1, ''];

    // No widget login yet.
    const noLogin = await callControl(key, { do: 'pause' });
    expect(noLogin.status).toBe(409);
    expect((await noLogin.json()).needs).toBe('login');

    await keepWidgetLogin('vera', 'refresh-1');
    vi.mocked(refreshSpotifyToken).mockResolvedValue({
      success: true,
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      expiresIn: 3600,
      expiresAt: Date.now() + 3600_000,
    });

    // 404 -> needs player.
    mockFetch
      .mockResolvedValueOnce(Response.json(spotifyPlayer()))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));
    const noPlayer = await callControl(key, { do: 'pause' });
    expect(noPlayer.status).toBe(409);
    expect((await noPlayer.json()).needs).toBe('player');

    // 403 PREMIUM_REQUIRED -> needs premium.
    mockFetch
      .mockResolvedValueOnce(Response.json(spotifyPlayer()))
      .mockResolvedValueOnce(Response.json({ error: { reason: 'PREMIUM_REQUIRED' } }, { status: 403 }));
    const noPremium = await callControl(key, { do: 'pause' });
    expect(noPremium.status).toBe(409);
    expect((await noPremium.json()).needs).toBe('premium');

    // Other 403 (already paused) counts as done and keeps the colour for the same song.
    mockFetch
      .mockResolvedValueOnce(Response.json(spotifyPlayer()))
      .mockResolvedValueOnce(Response.json({ error: { reason: 'ALREADY_PAUSED' } }, { status: 403 }));
    const paused = await callControl(key, { do: 'pause' });
    expect(paused.status).toBe(200);
    expect(paused.headers.get('Cache-Control')).toBe('no-store');
    expect(await paused.json()).toMatchObject({ state: 'last', colour: '#1f7f88', buttons: 'on' });

    // 401 on the command renews the access token once and retries.
    mockFetch
      .mockResolvedValueOnce(Response.json(spotifyPlayer({ is_playing: false })))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const played = await callControl(key, { do: 'play' });
    expect(played.status).toBe(200);
    expect(await played.json()).toMatchObject({ state: 'playing', buttons: 'on' });
    expect(refreshSpotifyToken).toHaveBeenCalledTimes(2);

    // 429 from Spotify sets the circuit breaker and returns Retry-After.
    mockFetch
      .mockResolvedValueOnce(Response.json(spotifyPlayer()))
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '23' } }));
    const throttled = await callControl(key, { do: 'next' });
    expect([throttled.status, throttled.headers.get('Retry-After')]).toEqual([429, '23']);
    expect(setSpotifyApiLock).toHaveBeenCalledWith(23);
    lockState.current = null;

    // 500 from Spotify -> 503.
    mockFetch
      .mockResolvedValueOnce(Response.json(spotifyPlayer()))
      .mockResolvedValueOnce(new Response(null, { status: 500 }));
    expect((await callControl(key, { do: 'next' })).status).toBe(503);

    // Next polls until the song id changes and resets colour for the new song.
    const nextTrack = spotifyPlayer({
      progress_ms: 1_000,
      item: {
        id: '99ZZ',
        type: 'track',
        name: 'Harbour Lights',
        duration_ms: 200_000,
        artists: [{ name: 'North Pier' }],
        album: { images: [{ url: COVER_300, width: 300 }] },
      },
    });
    mockFetch
      .mockResolvedValueOnce(Response.json(spotifyPlayer()))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json(spotifyPlayer()))
      .mockResolvedValueOnce(Response.json(nextTrack));
    const nextRes = await callControl(key, { do: 'next' });
    expect(nextRes.status).toBe(200);
    expect(await nextRes.json()).toMatchObject({
      state: 'playing',
      colour: null,
      buttons: 'on',
      song: { title: 'Harbour Lights', artist: 'North Pier', cover: COVER_300 },
    });

    // Back polls until position is near the start.
    mockFetch
      .mockResolvedValueOnce(Response.json(spotifyPlayer({ progress_ms: 90_000 })))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json(spotifyPlayer({ progress_ms: 500 })));
    const backRes = await callControl(key, { do: 'back' });
    expect(backRes.status).toBe(200);
    expect(await backRes.json()).toMatchObject({ state: 'playing', buttons: 'on', song: { title: 'Paper Boats' } });
    expect(getSpotifyApiLock).toHaveBeenCalled();
  });

  /** A key and a widget login whose access token is there already. */
  const readyToPress = async () => {
    const key = await makeWidgetKey();
    await sendSong(page('song', 'POST', pageSong()));
    await keepWidgetLogin('vera', 'refresh-1');
    vi.mocked(refreshSpotifyToken).mockResolvedValue({
      success: true,
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      expiresIn: 3600,
      expiresAt: Date.now() + 3600_000,
    });
    await accessTokenFor('vera');
    return key;
  };
  const presses = () => mockFetch.mock.calls.filter(([, options]) => options?.method === 'POST').length;
  /** Spotify's answer after some time, or an error when the call is given up before. */
  const after = (ms: number, answer: () => Response) => (_: unknown, options?: RequestInit) =>
    new Promise<Response>((done, fail) => {
      setTimeout(() => done(answer()), ms);
      options?.signal?.addEventListener('abort', () => fail(options.signal!.reason));
    });

  /** The clock jumps from wait to wait, and the time limit of a call follows it. */
  const jumpingClock = () => {
    vi.useFakeTimers().setTimerTickMode('nextTimerAsync');
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const limit = new AbortController();
      setTimeout(() => limit.abort(new DOMException('Too slow', 'TimeoutError')), ms);
      return limit.signal;
    });
  };

  // With an error the widget says "try again", and the second tap skips one more song.
  it.each([
    ['too many calls', () => new Response(null, { status: 429, headers: { 'Retry-After': '9' } })],
    ['a fault', () => new Response(null, { status: 500 })],
  ])('a press that worked is never an error, also when Spotify then says: %s', async (_, answer) => {
    const key = await readyToPress();
    mockFetch
      .mockResolvedValueOnce(Response.json(spotifyPlayer()))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(answer());
    const res = await callControl(key, { do: 'next' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ buttons: 'on', unsure: true, song: { title: 'Paper Boats' } });
    expect(presses()).toBe(1);
  });

  it('a slow Spotify: the answer comes before the phone stops waiting', async () => {
    const key = await readyToPress();
    jumpingClock();
    const started = Date.now();
    mockFetch.mockImplementation((url, options) =>
      after(3_500, () => (options?.method === 'POST' ? new Response(null, { status: 204 }) : Response.json(spotifyPlayer())))(url, options),
    );
    const res = await callControl(key, { do: 'next' });
    expect(res.status).toBe(200);
    expect(presses()).toBe(1);
    // The phone waits 15 seconds, and a weak network needs a part of them.
    expect(Date.now() - started).toBeLessThan(12_500);
  });

  it('a press that would come too late is not sent: the phone has already said "try again"', async () => {
    const key = await readyToPress();
    store.delete(accessKey('vera'));
    jumpingClock();
    vi.mocked(refreshSpotifyToken).mockImplementation(async () => {
      await new Promise((ready) => setTimeout(ready, 9_000));
      return { success: true, accessToken: 'access-2', refreshToken: 'refresh-2', expiresIn: 3600, expiresAt: Date.now() + 3600_000 };
    });
    mockFetch.mockImplementation(async () => Response.json(spotifyPlayer()));
    expect((await callControl(key, { do: 'next' })).status).toBe(503);
    expect(presses()).toBe(0);
  });

  it('Spotify takes the press but its answer is lost: the new song shows, and nobody is asked to press again', async () => {
    const key = await readyToPress();
    jumpingClock();
    let hasMoved = false;
    mockFetch.mockImplementation(async (url, options) => {
      if (options?.method === 'POST') {
        hasMoved = true;
        return after(60_000, () => new Response(null, { status: 204 }))(url, options);
      }
      const player = spotifyPlayer();
      return Response.json(hasMoved ? { ...player, progress_ms: 900, item: { ...player.item, id: '99ZZ', name: 'Harbour Lights' } } : player);
    });
    const res = await callControl(key, { do: 'next' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ song: { title: 'Harbour Lights' } });
    expect(presses()).toBe(1);
  });

  /** Spotify answers a press with `press`, and then each look with the next of `looks`. */
  const spotifySays = (press: Response, ...looks: (Response | undefined)[]) => {
    mockFetch.mockResolvedValueOnce(Response.json(spotifyPlayer())).mockResolvedValueOnce(press);
    for (const look of looks) mockFetch.mockResolvedValueOnce(look as Response);
  };
  const changed = () => Response.json(spotifyPlayer({ progress_ms: 900, item: { ...spotifyPlayer().item, id: '99ZZ', name: 'Harbour Lights' } }));

  it('no song for a moment while it changes: punkrose looks again, and does not say that the music stopped', async () => {
    const key = await readyToPress();
    spotifySays(new Response(null, { status: 204 }), new Response(null, { status: 204 }), Response.json(spotifyPlayer({ item: null })), changed());
    expect(await (await callControl(key, { do: 'next' })).json()).toMatchObject({ state: 'playing', song: { title: 'Harbour Lights' } });
  });

  it('Spotify shows no song: it was stopped, or it ran out', async () => {
    const key = await readyToPress();
    mockFetch.mockImplementation(async () => new Response(null, { status: 204 }));
    expect(await (await callFeed(key)).json()).toMatchObject({ state: 'last', paused: true, song: { title: 'Paper Boats' } });
    vi.setSystemTime(new Date('2026-12-24T10:30:00Z'));
    const later = await (await callFeed(key)).json();
    expect(later).toMatchObject({ state: 'last', song: { title: 'Paper Boats' } });
    expect(later).not.toHaveProperty('paused');
  });

  it.each(['ad', 'episode'])('Spotify plays something else (%s): nobody paused the last song', async (kind) => {
    const key = await readyToPress();
    mockFetch.mockImplementation(async () => Response.json(spotifyPlayer({ currently_playing_type: kind, item: null })));
    const seen = await (await callFeed(key)).json();
    expect(seen).toMatchObject({ state: 'last', song: { title: 'Paper Boats' } });
    expect(seen).not.toHaveProperty('paused');
    // It stands still too: then the person did pause.
    mockFetch.mockImplementation(async () => Response.json(spotifyPlayer({ currently_playing_type: kind, item: null, is_playing: false })));
    expect(await (await callFeed(key)).json()).toMatchObject({ state: 'last', paused: true });
  });

  it.each(['the song played until then', 'Spotify showed no song before'])('"next" and then no song (%s): nobody paused, so the widget does not say it', async (before) => {
    const key = await readyToPress();
    const wasPlaying = before === 'the song played until then';
    mockFetch.mockImplementation(async () => new Response(null, { status: 204 }));
    if (wasPlaying) mockFetch.mockResolvedValueOnce(Response.json(spotifyPlayer()));
    const answer = await (await callControl(key, { do: 'next' })).json();
    expect(answer).toMatchObject({ state: 'last', song: { title: 'Paper Boats' } });
    expect(answer).not.toHaveProperty('paused');
    if (!wasPlaying) return;
    vi.setSystemTime(Date.now() + 60_000); // the next look says the same
    const later = await (await callFeed(key)).json();
    expect(later).toMatchObject({ state: 'last', song: { title: 'Paper Boats' } });
    expect(later).not.toHaveProperty('paused');
  });

  it('"next" at the end of a list, then "play": the song plays, and it did not end', async () => {
    const key = await readyToPress();
    mockFetch.mockImplementation(async () => new Response(null, { status: 204 }));
    mockFetch.mockResolvedValueOnce(Response.json(spotifyPlayer()));
    await callControl(key, { do: 'next' });
    vi.setSystemTime(Date.now() + 60_000);
    expect(await (await callControl(key, { do: 'play' })).json()).toMatchObject({ state: 'playing', song: { title: 'Paper Boats' } });
    vi.setSystemTime(Date.now() + 1_000);
    const paused = await (await callControl(key, { do: 'pause' })).json(); // and this pause is a pause again
    expect(paused).toMatchObject({ state: 'last', paused: true });
  });

  it('"next", and the open page tells the new song before Spotify does: the old song does not replace it', async () => {
    const key = await readyToPress();
    let calls = 0;
    mockFetch.mockImplementation(async () => {
      calls += 1;
      if (calls === 1) return Response.json(spotifyPlayer());
      if (calls === 3) {
        vi.setSystemTime(Date.now() + 1_000);
        await sendSong(page('song', 'POST', pageSong({ id: '99ZZ', title: 'Harbour Lights', positionMs: 0 })));
        vi.setSystemTime(Date.now() + 1_000);
      }
      return new Response(null, { status: 204 });
    });
    const answer = await (await callControl(key, { do: 'next' })).json();
    expect(answer).toMatchObject({ state: 'playing', song: { title: 'Harbour Lights' } });
    mockFetch.mockRejectedValue(new TypeError('fetch failed')); // Spotify can't be read: the kept song shows
    expect(await (await callFeed(key)).json()).toMatchObject({ state: 'playing', song: { title: 'Harbour Lights' } });
  });

  it('the end of a list: the last song rests', async () => {
    const key = await readyToPress();
    const none = () => new Response(null, { status: 204 });
    spotifySays(none(), none(), none(), none(), none());
    const answer = await (await callControl(key, { do: 'next' })).json();
    expect(answer).toMatchObject({ state: 'last', song: { title: 'Paper Boats' } });
    expect(answer).not.toHaveProperty('unsure');
  });

  it('Spotify does not allow it, as "back" at the first song: the song stays, and nothing false is said', async () => {
    const key = await readyToPress();
    spotifySays(Response.json({ error: { reason: 'UNKNOWN' } }, { status: 403 }));
    const answer = await (await callControl(key, { do: 'back' })).json();
    expect(answer).toMatchObject({ state: 'playing', song: { title: 'Paper Boats' } });
    expect(answer).not.toHaveProperty('unsure');
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('a fault of Spotify that did skip the song shows the new song', async () => {
    const key = await readyToPress();
    spotifySays(new Response(null, { status: 502 }), changed());
    expect(await (await callControl(key, { do: 'next' })).json()).toMatchObject({ song: { title: 'Harbour Lights' } });
  });

  it('the answer is lost and nobody can look: not sure, in place of "try again"', async () => {
    const key = await readyToPress();
    mockFetch.mockResolvedValueOnce(Response.json(spotifyPlayer())).mockRejectedValue(new TypeError('fetch failed'));
    const res = await callControl(key, { do: 'next' });
    expect([res.status, await res.json()]).toMatchObject([200, { unsure: true, song: { title: 'Paper Boats' } }]);
    expect(presses()).toBe(1);
  });

  it('the answer is lost and the old song still plays: the press did not arrive', async () => {
    const key = await readyToPress();
    mockFetch.mockImplementation(async (_, options) => {
      if (options?.method === 'POST') throw new TypeError('fetch failed');
      return Response.json(spotifyPlayer());
    });
    expect((await callControl(key, { do: 'next' })).status).toBe(503);
  });

  describe('the same tap comes again, because the phone lost the answer', () => {
    const TAP = 'mabc123-0a1b2c3d4e';
    /** A Spotify that remembers how many songs were skipped. `says`: its answer to a press. */
    const spotifyWith = (says: () => Response | Promise<Response> = () => new Response(null, { status: 204 })) => {
      let at = 0;
      mockFetch.mockImplementation(async (_, options) => {
        if (options?.method === 'POST') {
          const answer = await says();
          if (answer.status !== 429) at++;
          return answer;
        }
        return Response.json(spotifyPlayer({ progress_ms: at ? 900 : 60_000, item: { ...spotifyPlayer().item, id: `song${at}`, name: `Song ${at}` } }));
      });
    };
    const again = (key: string, tap: unknown = TAP) => callControl(key, { do: 'next', tap });

    it('it is sent to Spotify once, and the answer has the new song', async () => {
      const key = await readyToPress();
      spotifyWith();
      for (let i = 0; i < 3; i++) expect(await (await again(key)).json()).toMatchObject({ song: { title: 'Song 1' } });
      expect(presses()).toBe(1);
      expect(await (await again(key, 'mabc123-another-tap')).json()).toMatchObject({ song: { title: 'Song 2' } });
      expect(presses()).toBe(2);
    });

    it('also when the first one is still under way', async () => {
      const key = await readyToPress();
      spotifyWith();
      const answers = await Promise.all([again(key), again(key), again(key)]);
      expect(answers.map(({ status }) => status)).toEqual([200, 200, 200]);
      expect(presses()).toBe(1);
    });

    it('Spotify failed and the old song goes on: the second call says so too, and not that the song changes soon', async () => {
      const key = await readyToPress();
      mockFetch.mockImplementation(async (_, options) => (options?.method === 'POST' ? new Response(null, { status: 502 }) : Response.json(spotifyPlayer())));
      expect((await again(key)).status).toBe(503);
      expect((await again(key)).status).toBe(503);
      expect(presses()).toBe(1);
    });

    // The phone waits 6 seconds for the second call. A song that skips after them would be a "try again" and one more tap.
    it.each([1_000, 1_500, 2_000, 3_000, 3_900])('the second call is the first that arrives, and Spotify needs %i ms: the answer comes in time', async (ms) => {
      const key = await readyToPress();
      jumpingClock();
      mockFetch.mockImplementation((url, options) =>
        after(ms, () => (options?.method === 'POST' ? new Response(null, { status: 204 }) : Response.json(spotifyPlayer())))(url, options),
      );
      const started = Date.now();
      const res = await callControl(key, { do: 'next', tap: TAP, waits: 6 });
      expect(Date.now() - started).toBeLessThan(5_000);
      expect(res.status).toBe(presses() ? 200 : 503);
      await new Promise((ready) => setTimeout(ready, 10_000));
      expect(presses()).toBeLessThanOrEqual(1);
      if (res.status === 503) expect(presses()).toBe(0);
    });

    it('"back" started the same song again, and the second call comes 7 seconds later: it is the right song', async () => {
      const key = await readyToPress();
      jumpingClock();
      let restarted = 0;
      mockFetch.mockImplementation(async (_, options) => {
        if (options?.method === 'POST') {
          restarted = Date.now();
          return new Response(null, { status: 204 });
        }
        return Response.json(spotifyPlayer({ progress_ms: restarted ? Date.now() - restarted : 60_000 }));
      });
      await callControl(key, { do: 'back', tap: TAP });
      await new Promise((ready) => setTimeout(ready, 7_000));
      const answer = await (await callControl(key, { do: 'back', tap: TAP, waits: 6 })).json();
      expect(answer).toMatchObject({ song: { title: 'Paper Boats' } });
      expect(answer).not.toHaveProperty('unsure');
      expect(presses()).toBe(1);
    });

    it('pause worked, and the person plays again: the second call does not stop the music', async () => {
      const key = await readyToPress();
      const puts = () => mockFetch.mock.calls.filter(([, options]) => options?.method === 'PUT').length;
      mockFetch.mockImplementation(async (_, options) => (options?.method === 'PUT' ? new Response(null, { status: 204 }) : Response.json(spotifyPlayer())));
      const pause = async () => (await callControl(key, { do: 'pause', tap: TAP })).json();
      expect(await pause()).toMatchObject({ state: 'last' });
      expect(await pause()).toMatchObject({ state: 'playing' });
      expect(puts()).toBe(1);
      mockFetch.mockRejectedValue(new TypeError('fetch failed'));
      expect(await pause()).toMatchObject({ state: 'last', song: { title: 'Paper Boats' } });
    });

    it('play after a rest, and Spotify does not show the song: it goes on where it stopped', async () => {
      const key = await readyToPress();
      await sendSong(page('song', 'POST', pageSong({ isPlaying: false })));
      vi.setSystemTime(new Date('2026-12-24T10:10:00Z'));
      mockFetch.mockImplementation(async () => new Response(null, { status: 204 }));
      const answer = await (await callControl(key, { do: 'play', tap: TAP })).json();
      expect(answer).toMatchObject({ state: 'playing', song: { startedAt: '2026-12-24T10:09:00.000Z', endsAt: '2026-12-24T10:13:00.000Z' } });
    });

    it('pause for a song that rests already, then play: its place in the song stays', async () => {
      const key = await readyToPress();
      mockFetch.mockImplementation(async (_, options) => (options?.method === 'PUT' ? new Response(null, { status: 204 }) : Response.json(spotifyPlayer({ is_playing: false }))));
      vi.setSystemTime(new Date('2026-12-24T10:20:00Z'));
      expect(await (await callControl(key, { do: 'pause', tap: TAP })).json()).toMatchObject({ state: 'last', paused: true, song: { startedAt: '2026-12-24T10:19:00.000Z', heardAt: '2026-12-24T10:20:00.000Z' } });
      vi.setSystemTime(new Date('2026-12-24T10:30:00Z'));
      mockFetch.mockImplementation(async () => new Response(null, { status: 204 }));
      expect(await (await callControl(key, { do: 'play', tap: `${TAP}2` })).json()).toMatchObject({ state: 'playing', song: { startedAt: '2026-12-24T10:29:00.000Z' } });
    });

    it('pause was lost: the second call sends it', async () => {
      const key = await readyToPress();
      let isLost = true;
      mockFetch.mockImplementation(async (_, options) => {
        if (options?.method !== 'PUT') return Response.json(spotifyPlayer());
        if (isLost) throw new TypeError('fetch failed');
        return new Response(null, { status: 204 });
      });
      expect((await callControl(key, { do: 'pause', tap: TAP })).status).toBe(503);
      isLost = false;
      expect(await (await callControl(key, { do: 'pause', tap: TAP })).json()).toMatchObject({ state: 'last' });
    });

    it('the login runs out at the press, and Spotify is slow: the answer to the second call still comes in time', async () => {
      const key = await readyToPress();
      jumpingClock();
      vi.mocked(refreshSpotifyToken).mockImplementation(async () => {
        await new Promise((ready) => setTimeout(ready, 1_300));
        return { success: true, accessToken: 'access-2', refreshToken: 'refresh-2', expiresIn: 3600, expiresAt: Date.now() + 3600_000 };
      });
      mockFetch.mockImplementation((url, options) => {
        if (options?.method !== 'POST') return after(900, () => Response.json(spotifyPlayer()))(url, options);
        return after(presses() === 1 ? 10 : 60_000, () => new Response(null, { status: 401 }))(url, options);
      });
      const started = Date.now();
      await callControl(key, { do: 'next', tap: TAP, waits: 6 });
      expect(Date.now() - started).toBeLessThan(5_000);
      expect(presses()).toBe(2);
    });

    it('the store took the number but answers too late: nothing goes out, and the second call sends it', async () => {
      const key = await readyToPress();
      spotifyWith();
      const set = redis.set.getMockImplementation()!;
      let isSlow = true;
      redis.set.mockImplementation(async (...args: Parameters<typeof set>) => {
        const answer = await set(...args);
        if (isSlow && String(args[0]).includes('widget:tap')) throw new Error('Too slow');
        return answer;
      });
      try {
        expect((await again(key)).status).toBe(503);
        expect(presses()).toBe(0);
        isSlow = false;
        expect(await (await again(key)).json()).toMatchObject({ song: { title: 'Song 1' } });
      } finally {
        redis.set.mockImplementation(set);
      }
    });

    it('"back" failed on a paused song at 9 seconds: the second call does not say that it worked', async () => {
      const key = await readyToPress();
      jumpingClock();
      mockFetch.mockImplementation(async (_, options) =>
        options?.method === 'POST' ? new Response(null, { status: 502 }) : Response.json(spotifyPlayer({ is_playing: false, progress_ms: 9_000 })),
      );
      expect((await callControl(key, { do: 'back', tap: TAP })).status).toBe(503);
      await new Promise((ready) => setTimeout(ready, 5_000));
      expect((await callControl(key, { do: 'back', tap: TAP, waits: 6 })).status).toBe(503);
    });

    it('a tap that Spotify refused is sent again', async () => {
      const key = await readyToPress();
      let isBusy = true;
      spotifyWith(() => new Response(null, isBusy ? { status: 429, headers: { 'Retry-After': '1' } } : { status: 204 }));
      expect((await again(key)).status).toBe(429);
      isBusy = false;
      lockState.current = null;
      expect(await (await again(key)).json()).toMatchObject({ song: { title: 'Song 1' } });
      expect(presses()).toBe(2);
    });

    it('two people may have the same number, and a strange number counts as none', async () => {
      const key = await readyToPress();
      spotifyWith();
      await again(key, '../x');
      await again(key, '../x');
      expect(presses()).toBe(2);
      expect([...store.keys()].filter((name) => name.includes('widget:tap'))).toEqual([]);
      await again(key);
      expect([...store.keys()].filter((name) => name.includes('widget:tap'))).toEqual([`test:widget:tap:${hashToken('vera')}:${TAP}`]);
    });
  });

  it('not sure during a podcast: the last song stays, and the widget does not get empty', async () => {
    const key = await readyToPress();
    mockFetch
      .mockResolvedValueOnce(Response.json(spotifyPlayer({ currently_playing_type: 'episode' })))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockRejectedValue(new TypeError('fetch failed'));
    expect(await (await callControl(key, { do: 'next' })).json()).toMatchObject({ unsure: true, state: 'last', song: { title: 'Paper Boats' } });
  });

  it('a slow store and a slow Spotify together: still in the time of the phone', async () => {
    const key = await readyToPress();
    jumpingClock();
    const started = Date.now();
    const quick = redis.get.getMockImplementation()!;
    redis.get.mockImplementation(async (name: string) => {
      await new Promise((ready) => setTimeout(ready, 700));
      return quick(name);
    });
    try {
      mockFetch.mockImplementation((url, options) =>
        after(3_500, () => (options?.method === 'POST' ? new Response(null, { status: 204 }) : Response.json(spotifyPlayer())))(url, options),
      );
      const res = await callControl(key, { do: 'next' });
      expect([200, 503]).toContain(res.status);
      // An error is only right when nothing was sent.
      expect(presses()).toBe(res.status === 200 ? 1 : 0);
      expect(Date.now() - started).toBeLessThan(13_500);
    } finally {
      redis.get.mockImplementation(quick);
    }
  });

  it('serves the feed with a live song, nothing playing, a slow Spotify, and without a login', async () => {
    const key = await makeWidgetKey();
    await sendSong(page('song', 'POST', pageSong()));

    // Without a login: exactly today's answer, no Spotify call.
    const withoutLogin = await (await callFeed(key)).json();
    expect(withoutLogin).toMatchObject({ v: 1, state: 'playing', song: { title: 'Paper Boats' } });
    expect(withoutLogin).not.toHaveProperty('buttons');
    expect(mockFetch).not.toHaveBeenCalled();

    // With a login: reads Spotify live, picks the smallest image >= 150 px, keeps colour for the same song.
    await keepWidgetLogin('vera', 'refresh-1');
    vi.mocked(refreshSpotifyToken).mockResolvedValue({
      success: true,
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      expiresIn: 3600,
      expiresAt: Date.now() + 3600_000,
    });
    mockFetch.mockResolvedValueOnce(Response.json(spotifyPlayer({ progress_ms: 90_000 })));
    const live = await (await callFeed(key)).json();
    expect(live).toMatchObject({ v: 1, state: 'playing', colour: '#1f7f88', buttons: 'on', song: { cover: COVER_300 } });

    // Spotify says nothing plays (204): kept song is shown as last.
    mockFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const stopped = await (await callFeed(key)).json();
    expect(stopped).toMatchObject({ state: 'last', buttons: 'on', song: { title: 'Paper Boats' } });

    // Slow Spotify (> 2.5 s): falls back to the kept song.
    mockFetch.mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const started = performance.now();
    const slow = await (await callFeed(key)).json();
    expect(performance.now() - started).toBeLessThan(3_500);
    expect(slow).toMatchObject({ state: 'playing', buttons: 'on', song: { title: 'Paper Boats' } });
  });

  it('keeps the time at which a resting song was heard, and has no colour for a new one', async () => {
    const key = await makeWidgetKey();
    await sendSong(page('song', 'POST', pageSong({ isPlaying: false })));
    await keepWidgetLogin('vera', 'refresh-1');
    vi.mocked(refreshSpotifyToken).mockResolvedValue({ success: true, accessToken: 'access-1', refreshToken: 'refresh-2', expiresIn: 3600, expiresAt: Date.now() + 3600_000 });
    vi.setSystemTime(new Date('2026-12-24T10:40:00Z'));
    mockFetch.mockResolvedValueOnce(Response.json(spotifyPlayer({ is_playing: false })));
    expect((await (await callFeed(key)).json()).song.heardAt).toBe('2026-12-24T10:00:00.000Z');

    const other = spotifyPlayer();
    mockFetch.mockResolvedValueOnce(Response.json({ ...other, item: { ...other.item, id: 'next1', name: 'Slow Swim' } }));
    expect(await (await callFeed(key)).json()).toMatchObject({ state: 'playing', colour: null, song: { title: 'Slow Swim', heardAt: '2026-12-24T10:40:00.000Z' } });
  });

  it('checks key GET states and forgets the widget login on DELETE', async () => {
    vi.stubEnv('WIDGET_LOGIN_KEY', '');
    expect(await (await getKey(page('key', 'GET'))).json()).toEqual({ buttons: 'off' });

    vi.stubEnv('WIDGET_LOGIN_KEY', SECRET_KEY);
    expect(await (await getKey(page('key', 'GET'))).json()).toEqual({ buttons: 'ask' });

    await makeWidgetKey();
    await keepWidgetLogin('vera', 'refresh-1');
    expect(await (await getKey(page('key', 'GET'))).json()).toEqual({ buttons: 'on' });

    const del = await deleteKey(page('key', 'DELETE'));
    expect(del.status).toBe(204);
    expect(del.headers.get('Cache-Control')).toBe('no-store');
    expect(store.size).toBe(0);
    expect(await (await getKey(page('key', 'GET'))).json()).toEqual({ buttons: 'ask' });
  });

  it('runs the widget login start and callback without touching normal login cookies', async () => {
    vi.stubEnv('WIDGET_LOGIN_KEY', '');
    const offRes = await startWidgetLogin(page('login', 'GET'));
    expect(offRes.headers.get('location')).toBe('https://music.example/?widget_login=error');

    vi.stubEnv('WIDGET_LOGIN_KEY', SECRET_KEY);
    // A person taps a link here, so also a refusal goes back to the page.
    vi.mocked(getAuthenticatedSpotifyUserId).mockResolvedValueOnce({ ok: false, reason: 'unauthenticated' } as never);
    expect((await startWidgetLogin(page('login', 'GET'))).headers.get('location')).toBe('https://music.example/?widget_login=error');

    const startRes = await startWidgetLogin(page('login', 'GET'));
    const location = new URL(startRes.headers.get('location') ?? '');
    expect(location.origin).toBe('https://accounts.spotify.com');
    expect(location.searchParams.get('scope')).toBe(WIDGET_LOGIN_SCOPE);
    expect(location.searchParams.get('state')).toMatch(/^widget\./);
    expect(location.searchParams.get('redirect_uri')).toBe('https://music.example/api/spotify/callback');
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');
    const cookie = startRes.cookies.get(WIDGET_LOGIN_COOKIE);
    expect(cookie).toMatchObject({ path: '/api/spotify/callback', httpOnly: true, sameSite: 'lax', maxAge: 600 });

    // Wrong state: error, cookie cleared, no fetch.
    const wrongState = await spotifyCallback(
      new NextRequest('https://music.example/api/spotify/callback?code=abc&state=widget.wrong', {
        headers: { host: 'music.example', cookie: cookieHeader('widget.right') },
      }),
    );
    expect(wrongState.headers.get('location')).toBe('https://music.example/?widget_login=error');
    expect(wrongState.headers.get('Cache-Control')).toBe('no-store');
    expect(wrongState.cookies.get(WIDGET_LOGIN_COOKIE)?.maxAge).toBe(0);
    expect(mockFetch).not.toHaveBeenCalled();

    // Cancelled: cancelled, no fetch.
    const cancelled = await spotifyCallback(
      new NextRequest('https://music.example/api/spotify/callback?error=access_denied&state=widget.right', {
        headers: { host: 'music.example', cookie: cookieHeader('widget.right') },
      }),
    );
    expect(cancelled.headers.get('location')).toBe('https://music.example/?widget_login=cancelled');
    expect(mockFetch).not.toHaveBeenCalled();

    // Another account: other-account, nothing kept.
    mockFetch
      .mockResolvedValueOnce(Response.json({ access_token: 'tok', refresh_token: 'ref', expires_in: 3600 }))
      .mockResolvedValueOnce(Response.json({ id: 'someone-else' }));
    const other = await spotifyCallback(
      new NextRequest('https://music.example/api/spotify/callback?code=abc&state=widget.right', {
        headers: { host: 'music.example', cookie: cookieHeader('widget.right') },
      }),
    );
    expect(other.headers.get('location')).toBe('https://music.example/?widget_login=other-account');
    expect(await hasWidgetLogin('vera')).toBe(false);

    // Matching account: success, keeps widget login, leaves normal login cookies untouched.
    mockFetch
      .mockResolvedValueOnce(Response.json({ access_token: 'tok', refresh_token: 'ref', expires_in: 3600 }))
      .mockResolvedValueOnce(Response.json({ id: 'vera' }));
    const ok = await spotifyCallback(
      new NextRequest('https://music.example/api/spotify/callback?code=abc&state=widget.right', {
        headers: { host: 'music.example', cookie: cookieHeader('widget.right') },
      }),
    );
    expect(ok.headers.get('location')).toBe('https://music.example/?widget_login=success');
    const okCookies = ok.headers.getSetCookie().join('\n');
    expect(okCookies).not.toContain('spotify_access_token');
    expect(okCookies).not.toContain('spotify_refresh_token');
    expect(okCookies).not.toContain('spotify_login_proof');
    expect(okCookies).not.toContain('spotify_code_verifier');
    expect(await hasWidgetLogin('vera')).toBe(true);

    // Normal callback still works as before.
    mockFetch.mockResolvedValueOnce(Response.json({ access_token: 'normal-tok', refresh_token: 'normal-ref', expires_in: 3600 }));
    const normal = await spotifyCallback(
      new NextRequest('https://music.example/api/spotify/callback?code=abc', {
        headers: { host: 'music.example', cookie: 'spotify_code_verifier=norm-verifier' },
      }),
    );
    expect(normal.headers.get('location')).toBe('https://music.example/?spotify_auth=success');
    const normalCookies = normal.headers.getSetCookie();
    expect(normalCookies.some((line) => line.startsWith('spotify_access_token=normal-tok;'))).toBe(true);
    expect(normalCookies.some((line) => line.startsWith('spotify_refresh_token=normal-ref;'))).toBe(true);
    expect(normalCookies.some((line) => line.startsWith('spotify_login_proof=') && !line.startsWith('spotify_login_proof=;'))).toBe(true);
  });

  it('cycles through the three invented songs in mock mode', async () => {
    vi.stubEnv('SPOTIFY_LIVE', '');
    vi.stubEnv('WIDGET_LOGIN_KEY', '');

    expect(await (await getKey(page('key', 'GET'))).json()).toEqual({ buttons: 'ask' });
    const key = await makeWidgetKey();
    expect((await callControl(key, { do: 'next' })).status).toBe(409);

    const loginRes = await startWidgetLogin(page('login', 'GET'));
    expect(loginRes.headers.get('location')).toBe('https://music.example/?widget_login=success');
    expect(await (await getKey(page('key', 'GET'))).json()).toEqual({ buttons: 'on' });

    const first = await (await callControl(key, { do: 'next' })).json();
    expect(first.song.title).toBe(MOCK_WIDGET_SONGS[1].title);
    const second = await (await callControl(key, { do: 'next' })).json();
    expect(second.song.title).toBe(MOCK_WIDGET_SONGS[2].title);
    const wrapped = await (await callControl(key, { do: 'next' })).json();
    expect(wrapped.song.title).toBe(MOCK_WIDGET_SONGS[0].title);
    const back = await (await callControl(key, { do: 'back' })).json();
    expect(back.song.title).toBe(MOCK_WIDGET_SONGS[2].title);

    expect((await (await callControl(key, { do: 'pause' })).json()).state).toBe('last');
    expect((await (await callControl(key, { do: 'play' })).json()).state).toBe('playing');

    await deleteKey(page('key', 'DELETE'));
    expect(await (await getKey(page('key', 'GET'))).json()).toEqual({ buttons: 'ask' });
  });
});
