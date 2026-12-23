import { hashToken, keyPrefix, redis, SPOTIFY_RATE_LIMIT_LUA } from '@/lib/server/redis';

const WINDOW_SEC = 60;
const LINKS_PER_PERSON = 20;
const LINKS_FOR_THE_APP = 300;

/**
 * How many seconds a person must wait before the next link, or 0. It uses the limiter of the Spotify
 * proxy with its own keys. The key holds a hash of the person's id for about a minute, and no song.
 */
export async function secondsUntilNextLink(userId: string): Promise<number> {
  if (!redis) return 0;
  const now = Date.now();
  const limits = `${keyPrefix()}share:limit:`;
  try {
    const [allowed, retryAfter] = await redis.eval<(number | string)[], [number, number]>(
      SPOTIFY_RATE_LIMIT_LUA,
      [`${limits}${hashToken(userId)}`, `${limits}app`],
      [now, WINDOW_SEC * 1000, LINKS_PER_PERSON, LINKS_FOR_THE_APP, `${now}:${crypto.randomUUID()}`, WINDOW_SEC + 5],
    );
    return allowed === 1 ? 0 : Math.max(1, Number(retryAfter) || 1);
  } catch (error) {
    // The Spotify proxy does the same: a broken limiter must not stop the app.
    console.warn('[Share] The limiter did not answer, so the link is allowed:', error);
    return 0;
  }
}
