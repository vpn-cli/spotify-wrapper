import { eq, sql } from 'drizzle-orm';
import { db, memories } from '@/db';

export const VALID_TYPES = ['track', 'artist', 'playlist'] as const;
type EntityType = (typeof VALID_TYPES)[number];

/** Spotify's ids have 22 characters. */
export const isSpotifyUri = (uri: unknown, type: EntityType): uri is string =>
  typeof uri === 'string' && new RegExp(`^spotify:${type}:[a-zA-Z0-9]{1,64}$`).test(uri);

/** Far more than anybody writes. Without a limit, one person could fill the database of all. */
export const MAX_MEMORIES = 5_000;

export async function hasRoomFor(userId: string, count: number): Promise<boolean> {
  const [row] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(memories)
    .where(eq(memories.spotifyUserId, userId));
  return (row?.total ?? 0) + count <= MAX_MEMORIES;
}
