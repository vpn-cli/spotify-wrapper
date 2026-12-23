import { cache } from 'react';
import { keyPrefix, redis } from '@/lib/server/redis';
import { isSpotifyMockMode } from '@/mocks/spotify/config';
import { mockSharedSong } from './mockSongs';
import { isShareId, shareIdFor } from './shareId';
import { parseSharedSong, type SharedSong } from './sharedSong';

/** A link works for a year after the last time that somebody shared the song. */
const LIFETIME_SEC = 365 * 24 * 60 * 60;
const STORE_TIMEOUT_MS = 3_000;

const songKey = (id: string) => `${keyPrefix()}share:song:${id}`;

/** The Redis client tries again for a long time. A page or a tap on Share can't wait for that. */
function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('The store of shared songs did not answer in time')), STORE_TIMEOUT_MS);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

export const canStoreSongs = () => redis !== null;

/** Null when there is no such link. It throws when the store does not answer. */
export async function readSharedSong(id: string): Promise<SharedSong | null> {
  if (!isShareId(id)) return null;
  if (isSpotifyMockMode()) return mockSharedSong(id);
  if (!redis) return null;
  const song = parseSharedSong(await inTime(redis.get(songKey(id))));
  return song && shareIdFor(song.trackId) === id ? song : null;
}

/** The same read, once for each page view: the page and its tags both ask for the song. */
export const getSharedSong = cache(readSharedSong);

export async function saveSharedSong(id: string, song: SharedSong): Promise<void> {
  if (!redis) throw new Error('There is no store for shared songs');
  await inTime(redis.set(songKey(id), song, { ex: LIFETIME_SEC }));
}

/** Sharing a song again gives its link a new year. */
export async function renewSharedSong(id: string): Promise<void> {
  if (redis) await inTime(redis.expire(songKey(id), LIFETIME_SEC));
}
