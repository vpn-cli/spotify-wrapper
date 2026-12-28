// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, unknown>());
const redis = vi.hoisted(() => ({
  get: vi.fn(async (key: string) => store.get(key) ?? null),
  set: vi.fn(async (key: string, value: unknown, _options: { ex: number }) => {
    store.set(key, structuredClone(value));
    return 'OK';
  }),
  del: vi.fn(async (...keys: string[]) => keys.filter((key) => store.delete(key)).length),
  expire: vi.fn(async (key: string, _seconds: number) => (store.has(key) ? 1 : 0)),
  eval: vi.fn(async (_script: string, [path]: string[], args: (number | string)[]): Promise<unknown> => {
    if (path.startsWith('test:widget:person:')) {
      const person = (store.get(path) ?? {}) as Record<string, string>; // the same step as SWAP_KEY_LUA
      store.set(path, { ...person, [String(args[0])]: args[1] });
      return person[String(args[0])] ?? null;
    }
    if (!path.startsWith('test:widget:song:')) return [1, 0, 1, 1, ''];
    const kept = store.get(path) as { heardAt: string } | undefined; // the same rule as KEEP_NEWEST_SONG_LUA
    if (kept && kept.heardAt > String(args[1])) return 0;
    store.set(path, JSON.parse(String(args[0])));
    return 1;
  }),
}));
vi.mock('@/lib/server/spotifyAuthUser', () => ({ getAuthenticatedSpotifyUserId: vi.fn() }));
vi.mock('@/lib/server/redis', async () => ({
  redis,
  hashToken: (value: string) => `hash(${[...value].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 1e9, 7)})`,
  keyPrefix: () => 'test:',
  SPOTIFY_RATE_LIMIT_LUA: 'lua',
}));
const rows = vi.hoisted(() => ({ all: [] as unknown[] | Promise<unknown[]> }));
const later = vi.hoisted(() => [] as Promise<unknown>[]);
vi.mock('next/server', async (load) => ({ ...(await load<typeof import('next/server')>()), after: (work: () => Promise<unknown>) => void later.push(work()) }));
vi.mock('@/db', () => {
  const query = { from: () => query, where: () => query, orderBy: () => query, limit: async () => rows.all };
  return { memories: {}, db: { select: () => query } };
});

import { getAuthenticatedSpotifyUserId } from '@/lib/server/spotifyAuthUser';
import { GET } from '../feed/route';
import { DELETE, POST as makeKey } from '../key/route';
import { pickMemory } from '../memoryOfTheDay';
import { spotifyPicture } from '../pictures';
import { POST as sendSong } from '../song/route';

const COVER = 'https://i.scdn.co/image/ab67616d0000b273c8b444df094279e70d0ed856';
const HOME = { host: 'music.example', origin: 'https://music.example', 'sec-fetch-site': 'same-origin' };
const page = (path: string, method: string, body?: unknown, headers: Record<string, string> = HOME) =>
  new Request(`https://music.example/api/widget/${path}`, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
const newKey = async () => (await (await makeKey(page('key', 'POST'))).json()).key as string;
const feed = (key: string) => GET(new Request('https://music.example/api/widget/feed', { headers: { Authorization: `Bearer ${key}` } }));
const song = (more: object = {}) => ({ id: '63OQ', title: 'Paper Boats', artist: 'Lake Day', cover: COVER, colour: '#1f7f88', durationMs: 240_000, positionMs: 60_000, isPlaying: true, ...more });

/** A clock that jumps to the next timer by itself: a time limit runs out at once, and `performance` tells how long it was. */
const jumpingClock = () =>
  vi.useFakeTimers({ now: new Date('2026-12-24T10:00:00Z'), toFake: ['Date', 'setTimeout', 'clearTimeout', 'performance'] }).setTimerTickMode('nextTimerAsync');

describe('the iPhone widget on the server', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-24T10:00:00Z'), toFake: ['Date'] });
    vi.clearAllMocks();
    store.clear();
    rows.all = [];
    later.length = 0;
    vi.stubEnv('SPOTIFY_LIVE', '1');
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ thumbnail_url: COVER })));
    vi.mocked(getAuthenticatedSpotifyUserId).mockResolvedValue({ ok: true, userId: 'vera' });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('gives the song of the page to the widget, and no login or name of the person', async () => {
    const key = await newKey();
    expect(await (await sendSong(page('song', 'POST', song()))).json()).toEqual({ hasWidget: true });
    const answer = await feed(key);
    expect(answer.headers.get('Cache-Control')).toBe('no-store');
    const text = await answer.text();
    expect(text).not.toContain('vera');
    expect(JSON.parse(text)).toEqual({
      v: 1, state: 'playing', colour: '#1f7f88', memory: null,
      song: {
        title: 'Paper Boats', artist: 'Lake Day', cover: COVER, url: 'https://open.spotify.com/track/63OQ',
        startedAt: '2026-12-24T09:59:00.000Z', endsAt: '2026-12-24T10:03:00.000Z', heardAt: '2026-12-24T10:00:00.000Z',
      },
    });
  });

  it('says "last" for a paused song, and after the end of a song', async () => {
    const key = await newKey();
    await sendSong(page('song', 'POST', song({ isPlaying: false })));
    expect((await (await feed(key)).json()).state).toBe('last');
    await sendSong(page('song', 'POST', song()));
    vi.setSystemTime(new Date('2026-12-24T10:04:00Z'));
    expect((await (await feed(key)).json()).state).toBe('last');
  });

  it('says "paused" only for a song that was paused, not for one that ran out', async () => {
    const key = await newKey();
    await sendSong(page('song', 'POST', song({ isPlaying: false })));
    expect(await (await feed(key)).json()).toMatchObject({ state: 'last', paused: true });
    await sendSong(page('song', 'POST', song({ isPlaying: false, positionMs: 240_000 }))); // it ended on another device
    expect(await (await feed(key)).json()).not.toHaveProperty('paused');
    await sendSong(page('song', 'POST', song()));
    vi.setSystemTime(new Date('2026-12-24T10:04:00Z'));
    expect(await (await feed(key)).json()).not.toHaveProperty('paused');
  });

  it('keeps only the hash of a key', async () => {
    const key = await newKey();
    expect(key).toMatch(/^[\w-]{43}$/);
    expect(JSON.stringify([...store])).not.toContain(key);
  });

  it('answers 401 for a wrong, an old and a withdrawn key', async () => {
    const old = await newKey();
    const key = await newKey();
    expect((await feed(key)).status).toBe(200);
    for (const wrong of ['', 'short', 'x'.repeat(43), old]) expect((await feed(wrong)).status).toBe(401);
    expect((await DELETE(page('key', 'DELETE'))).status).toBe(204);
    expect((await feed(key)).status).toBe(401);
    expect(store.size).toBe(0);
  });

  it('has one key for the iPhone and one for Android, and a new one stops only its own old one', async () => {
    const forAndroid = async () => (await (await makeKey(page('key?phone=android', 'POST'))).json()).key as string;
    const iphone = await newKey();
    const oldAndroid = await forAndroid();
    const android = await forAndroid();
    await sendSong(page('song', 'POST', song()));
    for (const key of [iphone, android]) expect((await (await feed(key)).json()).song.title).toBe('Paper Boats');
    expect((await feed(oldAndroid)).status).toBe(401);
    await DELETE(page('key', 'DELETE'));
    for (const key of [iphone, android]) expect((await feed(key)).status).toBe(401);
    expect(store.size).toBe(0);
  });

  it('two scripts made at the same moment: no key is left over that "Turn the widget off" can\'t find', async () => {
    const keys = await Promise.all([newKey(), newKey()]);
    expect((await Promise.all(keys.map(feed))).map((answer) => answer.status).sort()).toEqual([200, 401]);
    await DELETE(page('key', 'DELETE'));
    for (const key of keys) expect((await feed(key)).status).toBe(401);
  });

  it('an iPhone and an Android phone that connect at the same moment both work', async () => {
    const [iphone, android] = await Promise.all([page('key', 'POST'), page('key?phone=android', 'POST')].map(async (call) => (await (await makeKey(call)).json()).key as string));
    for (const key of [iphone, android]) expect((await feed(key)).status).toBe(200);
  });

  it('gives the new key also when the store fails at the end: the old one has stopped by then', async () => {
    const old = await newKey();
    redis.del.mockRejectedValueOnce(new Error('down'));
    const key = await newKey(); // the old key could not be removed
    expect([(await feed(old)).status, (await feed(key)).status]).toEqual([401, 200]);

    const run = redis.eval.getMockImplementation()!;
    redis.eval.mockImplementation(async (...call) => {
      const answer = await run(...call);
      if (call[1][0].startsWith('test:widget:person:')) throw new Error('late'); // it did its work, but the answer is lost
      return answer;
    });
    const last = await newKey();
    redis.eval.mockImplementation(run);
    expect([(await feed(key)).status, (await feed(last)).status]).toEqual([401, 200]);
  });

  it('the store client sends the same step again after a cut connection: the new key works', async () => {
    const run = redis.eval.getMockImplementation()!;
    redis.eval.mockImplementation(async (...call) => {
      await run(...call);
      return run(...call);
    });
    const key = await newKey();
    redis.eval.mockImplementation(run);
    expect((await feed(key)).status).toBe(200);
  });

  it('a song whose way to the store was slow does not replace a newer one', async () => {
    const key = await newKey();
    const get = redis.get.getMockImplementation()!;
    // The first song waits in front of the store, and the person jumps in the song in the meantime.
    redis.get.mockImplementationOnce(async (path) => {
      const person = await get(path);
      vi.setSystemTime(new Date('2026-12-24T10:00:05Z'));
      await sendSong(page('song', 'POST', song({ positionMs: 200_000 })));
      return person;
    });
    expect(await (await sendSong(page('song', 'POST', song({ positionMs: 10_000 })))).json()).toEqual({ hasWidget: true });
    expect((await (await feed(key)).json()).song.startedAt).toBe('2026-12-24T09:56:45.000Z');
  });

  it('keeps no song of a person without a widget', async () => {
    expect(await (await sendSong(page('song', 'POST', song()))).json()).toEqual({ hasWidget: false });
    expect(store.size).toBe(0);
  });

  it('refuses another website, a person who is not logged in, and too many calls', async () => {
    const other = { host: 'music.example', origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' };
    expect((await makeKey(page('key', 'POST', undefined, other))).status).toBe(403);
    expect((await sendSong(page('song', 'POST', song(), other))).status).toBe(403);
    expect((await DELETE(page('key', 'DELETE', undefined, other))).status).toBe(403);
    vi.mocked(getAuthenticatedSpotifyUserId).mockResolvedValueOnce({ ok: false, reason: 'unauthenticated' });
    expect((await makeKey(page('key', 'POST'))).status).toBe(401);
    redis.eval.mockResolvedValueOnce([0, 42, 0, 0, 'user']);
    const late = await makeKey(page('key', 'POST'));
    expect([late.status, late.headers.get('Retry-After')]).toEqual([429, '42']);
    expect(store.size).toBe(0);
  });

  it('refuses what is not a song, and drops a picture or a colour that is not one', async () => {
    const key = await newKey();
    for (const bad of ['no json', '{}', 'null', song({ id: '../me' }), song({ title: ' ' }), song({ durationMs: 0 }), song({ positionMs: 'now' }), 'x'.repeat(3000)]) {
      expect((await sendSong(page('song', 'POST', bad))).status).toBe(400);
    }
    await sendSong(page('song', 'POST', song({ cover: 'https://evil.example/a.jpg', colour: 'red' })));
    const shown = await (await feed(key)).json();
    expect([shown.song.cover, shown.colour]).toEqual([null, null]);
  });

  it('shows one memory for the whole day, and reads the database once', async () => {
    rows.all = [{ spotifyUri: 'spotify:track:abc', note: 'We walked home.', dateLabel: null, createdAt: new Date('2025-11-02T08:00:00Z') }];
    const key = await newKey();
    expect((await (await feed(key)).json()).memory).toEqual({ note: 'We walked home.', dateLabel: 'Nov 2025', cover: COVER });
    rows.all = [];
    expect((await (await feed(key)).json()).memory.note).toBe('We walked home.');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('gives the song at once when the database hangs, and the memory comes with a later look', async () => {
    let answer = (_rows: unknown[]) => {};
    rows.all = new Promise((resolve) => { answer = resolve; });
    const key = await newKey();
    await sendSong(page('song', 'POST', song()));
    jumpingClock();
    const started = performance.now();
    const shown = await (await feed(key)).json();
    expect(performance.now() - started).toBeLessThan(3_000);
    expect([shown.song.title, shown.memory]).toEqual(['Paper Boats', null]);
    answer([{ spotifyUri: 'spotify:track:abc', note: 'We walked home.', dateLabel: null, createdAt: new Date('2025-11-02T08:00:00Z') }]);
    await Promise.all(later);
    expect((await (await feed(key)).json()).memory.note).toBe('We walked home.');
  });

  it('leaves a broken database alone for a while', async () => {
    const ask = vi.fn(() => Promise.reject(new Error('down')));
    Object.defineProperty(rows, 'all', { configurable: true, get: ask });
    const key = await newKey();
    for (let i = 0; i < 5; i++) expect((await feed(key)).status).toBe(200);
    Object.defineProperty(rows, 'all', { configurable: true, writable: true, value: [] });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('keeps the song when only the longer life of the key fails', async () => {
    const key = await newKey();
    redis.expire.mockRejectedValue(new Error('down'));
    const set = redis.set.getMockImplementation()!;
    redis.set.mockImplementation(async (path, value, options) => {
      if (!path.includes(':song:')) throw new Error('down');
      return set(path, value, options);
    });
    const answer = await sendSong(page('song', 'POST', song()));
    redis.set.mockImplementation(set);
    redis.expire.mockImplementation(async () => 1);
    expect([answer.status, await answer.json()]).toEqual([200, { hasWidget: true }]);
    expect((await (await feed(key)).json()).song.title).toBe('Paper Boats');
  });

  it('a song that comes while the widget is turned off does not bring the key back', async () => {
    const key = await newKey();
    const get = redis.get.getMockImplementation()!;
    // The person turns the widget off between the first and the last step of the song.
    redis.get.mockImplementationOnce(async (path) => {
      const person = await get(path);
      await DELETE(page('key', 'DELETE'));
      return person;
    });
    await sendSong(page('song', 'POST', song()));
    expect((await feed(key)).status).toBe(401);
  });

  it('tells the page to try later when the login check hangs', async () => {
    vi.mocked(getAuthenticatedSpotifyUserId).mockReturnValueOnce(new Promise(() => {}));
    jumpingClock();
    const started = performance.now();
    expect((await sendSong(page('song', 'POST', song()))).status).toBe(503);
    expect(performance.now() - started).toBeLessThan(8_000);
  });

  it('answers 503 when the store fails, so the widget shows its last answer', async () => {
    redis.get.mockRejectedValueOnce(new Error('down'));
    expect((await feed('x'.repeat(43))).status).toBe(503);
  });
});

describe('the memory of the day', () => {
  const memory = (note: string, createdAt: string) => ({ spotifyUri: 'spotify:track:a', note, dateLabel: null, createdAt });
  it('is one from this day of an earlier year, if there is one', () => {
    const all = [memory('a', '2026-12-24T09:00:00Z'), memory('b', '2025-12-24T09:00:00Z'), memory('c', '2025-03-01T09:00:00Z')];
    expect(pickMemory(all, new Date('2026-12-24T20:00:00Z'))?.note).toBe('b');
    expect(pickMemory([], new Date())).toBeNull();
  });
  it('changes each day and visits all of them', () => {
    const all = ['a', 'b', 'c'].map((note) => memory(note, '2026-01-01T00:00:00Z'));
    const days = [1, 2, 3].map((day) => pickMemory(all, new Date(`2026-06-0${day}T12:00:00Z`))?.note);
    expect(new Set(days).size).toBe(3);
  });
});

it('takes covers from the servers of Spotify only', () => {
  expect(spotifyPicture('https://image-cdn-ak.spotifycdn.com/image/a')).toBeTruthy();
  for (const bad of ['http://i.scdn.co/a', 'https://i.scdn.co.evil.example/a', 'https://evilscdn.co/a', '/a.png', 7]) expect(spotifyPicture(bad)).toBeNull();
});
