import { desc, eq } from 'drizzle-orm';
import { db, memories } from '@/db';
import { isSpotifyMockMode } from '@/mocks/spotify/config';
import memoriesFixture from '@/mocks/spotify/fixtures/memories.json';
import { spotifyPicture } from './pictures';
import { inTime, keepTodaysMemory, readTodaysMemory, type WidgetMemory } from './store';

const DAY_MS = 86_400_000;
const COVER_TIMEOUT_MS = 2_500;
const DATABASE_TIMEOUT_MS = 6_000;
/** After a fault of the database nobody asks it for this long, so that many phones can't pile up on it. */
const REST_SEC = 5 * 60;

export interface SavedMemory {
  spotifyUri: string;
  note: string;
  dateLabel: string | null;
  createdAt: Date | string;
}

/** The same memory all day, and another one tomorrow. One that was saved on this day of an earlier year goes first. */
export function pickMemory<T extends SavedMemory>(all: T[], now: Date): T | null {
  if (all.length === 0) return null;
  const today = now.toISOString().slice(5, 10);
  const year = now.toISOString().slice(0, 4);
  const anniversaries = all.filter((memory) => {
    const saved = new Date(memory.createdAt).toISOString();
    return saved.slice(5, 10) === today && saved.slice(0, 4) < year;
  });
  const from = anniversaries.length > 0 ? anniversaries : all;
  return from[Math.floor(now.getTime() / DAY_MS) % from.length];
}

/** Spotify's open page for embeds gives the cover without a login. Without an answer, the widget paints one. */
async function coverOf(uri: string): Promise<string | null> {
  const [, type, id] = uri.split(':');
  try {
    const page = encodeURIComponent(`https://open.spotify.com/${type}/${id}`);
    const response = await fetch(`https://open.spotify.com/oembed?url=${page}`, { signal: AbortSignal.timeout(COVER_TIMEOUT_MS) });
    return response.ok ? spotifyPicture((await response.json())?.thumbnail_url) : null;
  } catch {
    return null;
  }
}

/** Null when the database does not answer. */
async function savedMemories(userId: string): Promise<SavedMemory[] | null> {
  try {
    const rows = db
      .select({ spotifyUri: memories.spotifyUri, note: memories.note, dateLabel: memories.dateLabel, createdAt: memories.createdAt })
      .from(memories)
      .where(eq(memories.spotifyUserId, userId))
      .orderBy(desc(memories.createdAt))
      .limit(500);
    return await inTime(Promise.resolve(rows), DATABASE_TIMEOUT_MS);
  } catch (error) {
    console.warn('[Widget] The database did not answer:', error);
    return null;
  }
}

/** Null without memories, or when the database does not answer: the song still shows. */
export async function memoryOfTheDay(userId: string, now = new Date()): Promise<WidgetMemory | null> {
  const day = Math.floor(now.getTime() / DAY_MS);
  try {
    const kept = await readTodaysMemory(userId);
    if (kept?.day === day) return kept.memory;

    const isMock = isSpotifyMockMode();
    const all = isMock ? memoriesFixture : await savedMemories(userId);
    if (!all) {
      await keepTodaysMemory(userId, day, null, REST_SEC);
      return null;
    }
    const picked = pickMemory(all, now);
    const memory = picked && {
      note: picked.note.slice(0, 300),
      dateLabel: picked.dateLabel || new Date(picked.createdAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
      cover: isMock ? null : await coverOf(picked.spotifyUri),
    };
    await keepTodaysMemory(userId, day, memory);
    return memory;
  } catch (error) {
    console.warn('[Widget] No memory of the day:', error);
    return null;
  }
}
