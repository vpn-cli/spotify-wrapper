import { randomBytes } from 'node:crypto';
import { hashToken, keyPrefix, redis, SPOTIFY_RATE_LIMIT_LUA } from '@/lib/server/redis';
import { isSpotifyMockMode } from '@/mocks/spotify/config';

/** The song that a widget shows. It holds nothing else about the person. */
export interface WidgetSong {
  title: string;
  artist: string;
  cover: string | null;
  url: string;
  colour: string | null;
  isPlaying: boolean;
  startedAt: string;
  endsAt: string;
  heardAt: string;
  /** It stopped, but nobody paused it: a skip left it, or an ad or a podcast plays. */
  wasLeft?: boolean;
}
export interface WidgetMemory {
  note: string;
  dateLabel: string;
  cover: string | null;
}

/** A key ends this long after the last song that the person played in punkrose. */
const KEY_LIFETIME_SEC = 180 * 24 * 60 * 60;
const SONG_LIFETIME_SEC = 30 * 24 * 60 * 60;
const MEMORY_LIFETIME_SEC = 60 * 60;
const TIMEOUT_MS = 3_000;
/** Without the limiter the call is allowed, so a phone does not wait long for it. */
const LIMITER_TIMEOUT_MS = 1_000;

// Mock mode has no Redis. The routes are separate modules in `next dev`, so the map stands on globalThis.
const shared = globalThis as typeof globalThis & { __mwWidgetMock?: Map<string, unknown> };
export const mockStore = () => (shared.__mwWidgetMock ??= new Map());

export const canStoreWidgets = () => redis !== null || isSpotifyMockMode();

/** The Redis client tries again for a long time. A widget has about 8 seconds for its whole call. */
export function inTime<T>(work: Promise<T>, limitMs = TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`No answer in ${limitMs} ms`)), limitMs);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
async function read<T>(key: string): Promise<T | null> {
  if (isSpotifyMockMode()) return (mockStore().get(key) as T) ?? null;
  return redis ? inTime(redis.get<T>(key)) : null;
}
async function write(key: string, value: unknown, ex: number): Promise<void> {
  if (isSpotifyMockMode()) mockStore().set(key, value);
  else if (redis) await inTime(redis.set(key, value, { ex }));
}
/** Gives a key its whole life again. False when it is gone: unlike a new write, this can't bring it back. */
async function renew(key: string, ex: number): Promise<boolean> {
  if (isSpotifyMockMode()) return mockStore().has(key);
  return redis ? (await inTime(redis.expire(key, ex))) === 1 : false;
}
async function remove(...keys: string[]): Promise<void> {
  if (isSpotifyMockMode()) keys.forEach((key) => mockStore().delete(key));
  else if (redis) await inTime(redis.del(...keys));
}

const keyPath = (keyHash: string) => `${keyPrefix()}widget:key:${keyHash}`;
const personPath = (userId: string) => `${keyPrefix()}widget:person:${hashToken(userId)}`;
const songPath = (userId: string) => `${keyPrefix()}widget:song:${hashToken(userId)}`;
const memoryPath = (userId: string) => `${keyPrefix()}widget:memory:${hashToken(userId)}`;

/** The hash of the person's key for each kind of phone. `keyHash` is the iPhone: it was there first. */
type PersonKeys = { keyHash?: string; androidHash?: string };
export type WidgetPhone = 'iphone' | 'android';
const SLOT = { iphone: 'keyHash', android: 'androidHash' } as const;
const hashesOf = (person: PersonKeys | null) => [person?.keyHash, person?.androidHash].filter((hash) => hash !== undefined);

/** Names the new key for one kind of phone and gives the old one back, in one step: another phone can connect at the same moment. */
const SWAP_KEY_LUA = `
local person = cjson.decode(redis.call('GET', KEYS[1]) or '{}')
local old = person[ARGV[1]]
person[ARGV[1]] = ARGV[2]
redis.call('SET', KEYS[1], cjson.encode(person), 'EX', ARGV[3])
return old
`;
async function swapKey(userId: string, slot: keyof PersonKeys, keyHash: string): Promise<string | null | undefined> {
  const path = personPath(userId);
  if (isSpotifyMockMode()) {
    const person = mockStore().get(path) as PersonKeys | undefined;
    mockStore().set(path, { ...person, [slot]: keyHash });
    return person?.[slot];
  }
  return redis ? inTime(redis.eval<(string | number)[], string | null>(SWAP_KEY_LUA, [path], [slot, keyHash, KEY_LIFETIME_SEC])) : null;
}

/** Makes a new key and stops the old one of that kind of phone. Only its hash is kept, so nobody can read it here later. */
export async function makeWidgetKey(userId: string, phone: WidgetPhone): Promise<string> {
  const key = randomBytes(32).toString('base64url');
  const keyHash = hashToken(key);
  await write(keyPath(keyHash), { userId }, KEY_LIFETIME_SEC);
  const old = await swapKey(userId, SLOT[phone], keyHash).catch(async (error) => {
    // The answer is lost. When the store did it, the old key has stopped, so the person needs the new one.
    if (await personOfKey(key)) return null;
    throw error;
  });
  // The record does not name the old key any more, so it has stopped already. After a cut connection the store
  // client sends the swap again: then the "old" key is the new one.
  if (old && old !== keyHash) await remove(keyPath(old)).catch((error) => console.warn('[Widget] An old key was not removed:', error));
  return key;
}

/** Takes all keys back and forgets what the widgets showed. */
export async function dropWidgetKey(userId: string): Promise<void> {
  const person = await read<PersonKeys>(personPath(userId));
  await remove(personPath(userId), songPath(userId), memoryPath(userId), ...hashesOf(person).map(keyPath));
}

/** Null for every wrong key, and for one that the person's own record does not name (two were made at the same moment). */
export async function personOfKey(key: string): Promise<string | null> {
  if (!/^[\w-]{43}$/.test(key)) return null;
  const keyHash = hashToken(key);
  const userId = (await read<{ userId: string }>(keyPath(keyHash)))?.userId;
  return userId && hashesOf(await read<PersonKeys>(personPath(userId))).includes(keyHash) ? userId : null;
}

export const readWidgetSong = (userId: string) => read<WidgetSong>(songPath(userId));

/** A slow write can end after a newer one. `heardAt` has always the same length, so the later one is the greater text. */
const KEEP_NEWEST_SONG_LUA = `
local kept = redis.call('GET', KEYS[1])
local keptAt = kept and string.match(kept, '"heardAt":"([^"]+)"')
if keptAt and keptAt > ARGV[2] then return 0 end
redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[3])
return 1
`;
async function keepNewestSong(path: string, song: WidgetSong): Promise<void> {
  if (isSpotifyMockMode()) mockStore().set(path, song);
  else if (redis) await inTime(redis.eval(KEEP_NEWEST_SONG_LUA, [path], [JSON.stringify(song), song.heardAt, SONG_LIFETIME_SEC]));
}

/** False when the person has no widget: then nothing is kept. */
export async function saveWidgetSong(userId: string, song: WidgetSong): Promise<boolean> {
  const person = await read<PersonKeys>(personPath(userId));
  if (!person) return false;
  await keepNewestSong(songPath(userId), song);
  try {
    const [isStillThere] = await Promise.all([personPath(userId), ...hashesOf(person).map(keyPath)].map((key) => renew(key, KEY_LIFETIME_SEC)));
    if (isStillThere) return true;
    await remove(songPath(userId)); // the widget was turned off in the meantime
    return false;
  } catch (error) {
    console.warn('[Widget] The song is kept, but the key did not get a longer life:', error);
    return true;
  }
}

export const readTodaysMemory = (userId: string) => read<{ day: number; memory: WidgetMemory | null }>(memoryPath(userId));
export const keepTodaysMemory = (userId: string, day: number, memory: WidgetMemory | null, ex = MEMORY_LIFETIME_SEC) =>
  write(memoryPath(userId), { day, memory }, ex);

/** One tap on a widget. Its number comes back when the phone lost the answer and asks again: a tap is sent to Spotify once. */
export interface WidgetTap {
  at: number;
  /** What played before the tap, or null. */
  before: { id: string; progressMs: number } | null;
  /** taken: Spotify said yes. fault: Spotify failed, and the old song went on. None: still under way. */
  outcome?: 'taken' | 'fault';
}
const TAP_LIFETIME_MS = 60_000;
const tapPath = (userId: string, tapId: string) => `${keyPrefix()}widget:tap:${hashToken(userId)}:${tapId}`;
export const readTap = (userId: string, tapId: string) => read<WidgetTap>(tapPath(userId, tapId));
/** False when another call has this tap already. */
export async function claimTap(userId: string, tapId: string, tap: WidgetTap): Promise<boolean> {
  const path = tapPath(userId, tapId);
  if (isSpotifyMockMode()) return !mockStore().has(path) && Boolean(mockStore().set(path, tap));
  return redis ? (await inTime(redis.set(path, tap, { nx: true, px: TAP_LIFETIME_MS }))) === 'OK' : true;
}
export const saveTap = (userId: string, tapId: string, tap: WidgetTap) => write(tapPath(userId, tapId), tap, TAP_LIFETIME_MS / 1000);
export const dropTap = (userId: string, tapId: string) => remove(tapPath(userId, tapId));

const LIMITS = {
  key: { windowSec: 600, person: 10, app: 100 },
  song: { windowSec: 60, person: 20, app: 300 },
  look: { windowSec: 60, person: 20, app: 300 }, // the page asks whether the buttons work
  feed: { windowSec: 300, person: 30, app: 600 },
  control: { windowSec: 60, person: 30, app: 300 },
} as const;

/** How many seconds the person must wait, or 0. The limiter of the Spotify proxy, with its own names. */
export async function secondsToWait(kind: keyof typeof LIMITS, userId: string): Promise<number> {
  if (!redis || isSpotifyMockMode()) return 0;
  const { windowSec, person, app } = LIMITS[kind];
  const now = Date.now();
  const path = `${keyPrefix()}widget:limit:${kind}:`;
  try {
    const [allowed, retryAfter] = await inTime(
      redis.eval<(number | string)[], [number, number]>(
        SPOTIFY_RATE_LIMIT_LUA,
        [`${path}${hashToken(userId)}`, `${path}app`],
        [now, windowSec * 1000, person, app, `${now}:${crypto.randomUUID()}`, windowSec + 5],
      ),
      LIMITER_TIMEOUT_MS,
    );
    return allowed === 1 ? 0 : Math.max(1, Number(retryAfter) || 1);
  } catch (error) {
    console.warn('[Widget] The limiter did not answer, so the call is allowed:', error);
    return 0;
  }
}
