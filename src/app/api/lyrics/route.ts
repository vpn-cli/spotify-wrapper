import { NextRequest, NextResponse } from 'next/server';
import { parseLrc, detectLyrics, stripTimestamps, timingFitsSong } from '@/lib/lyrics';
import { lookupLyrics } from '@/lib/lyricsLookup';
import { db, lyricsCache } from '@/db';
import { eq, sql } from 'drizzle-orm';
import { GET as getFromSpotifyProxy } from '@/app/api/spotify/proxy/[...path]/route';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const TEN_MINUTES_MS = 10 * 60 * 1000;
export const SERVER_UPSTREAM_COOLDOWN_MS = 60 * 1000;
/** Covers Spotify's 22-character IDs and the mock songs, and leaves out anything that could change a URL path. */
const TRACK_ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_NAME_LENGTH = 300;
const SPOTIFY_TIMEOUT_MS = 5000;
const upstreamErrorCooldown = new Map<string, { timestamp: number; error: string }>();

export function clearUpstreamErrorCooldown() {
  upstreamErrorCooldown.clear();
}

/**
 * The database only remembers earlier answers. When it does not answer (no DATABASE_URL, an outage),
 * the lookup goes on without it, so a song still gets its lyrics.
 */
async function withoutDatabase<T>(step: string, query: () => PromiseLike<T>, fallback: T): Promise<T> {
  try {
    return await query();
  } catch (error) {
    const cause = error instanceof Error ? (error.cause instanceof Error ? error.cause : error) : null;
    console.warn(`[Lyrics Cache] ${step} failed, going on without the database: ${cause?.message ?? error}`);
    return fallback;
  }
}

interface TrackDetails {
  title: string;
  artist: string;
  album?: string;
  durationSec: number;
}

/**
 * Asks Spotify, with the caller's own login, which song this ID is. It calls the proxy's code, not its
 * web address: the address comes from the request, so a caller could send the question somewhere else.
 */
async function fetchTrackFromSpotify(
  request: NextRequest,
  trackId: string
): Promise<{ track: TrackDetails | null; status: number }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const res = await Promise.race([
      getFromSpotifyProxy(new Request(new URL(`/api/spotify/proxy/tracks/${trackId}`, request.url)), {
        params: Promise.resolve({ path: ['tracks', trackId] }),
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('no answer in time')), SPOTIFY_TIMEOUT_MS);
      }),
    ]);
    if (!res.ok) return { track: null, status: res.status };
    const data = await res.json();
    const title = data?.name;
    const artist = data?.artists?.[0]?.name;
    if (!title || !artist) return { track: null, status: 400 };
    return {
      track: { title, artist, album: data.album?.name, durationSec: Math.round((data.duration_ms || 0) / 1000) },
      status: res.status,
    };
  } catch (error) {
    console.warn(`[Lyrics Lookup] Spotify did not confirm track "${trackId}": ${error instanceof Error ? error.message : error}`);
    return { track: null, status: 503 };
  } finally {
    clearTimeout(timer);
  }
}

/** The song as the caller names it. Good enough to look lyrics up, never to save them. */
function readTrackFromQuery(searchParams: URLSearchParams): TrackDetails | null {
  const read = (...names: string[]) =>
    names.map((name) => searchParams.get(name)).find(Boolean)?.slice(0, MAX_NAME_LENGTH);
  const title = read('title', 'track_name');
  const artist = read('artist', 'artist_name');
  if (!title || !artist) return null;
  return {
    title,
    artist,
    album: read('album', 'album_name'),
    durationSec: parseInt(searchParams.get('duration') ?? '', 10) || 0,
  };
}

/** Saves a lookup's answer for every listener and returns the song's saved offset. Lyrics added by hand always stay. */
async function saveLookup(
  trackId: string,
  answer: { source: 'lrclib' | 'not_found'; synced: string | null; plain: string | null; instrumental: boolean }
): Promise<number> {
  const values = { ...answer, fetchedAt: new Date() };
  const [savedRow] = await withoutDatabase(
    'save',
    () =>
      db
        .insert(lyricsCache)
        .values({ spotifyId: trackId, ...values })
        .onConflictDoUpdate({
          target: lyricsCache.spotifyId,
          set: values,
          where: sql`${lyricsCache.source} != 'manual'`,
        })
        .returning({ offsetMs: lyricsCache.offsetMs }),
    []
  );
  return savedRow?.offsetMs ?? 0;
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const trackId = searchParams.get('trackId');
  const isRefresh = searchParams.get('refresh') === 'true';

  if (!trackId) {
    return NextResponse.json({ error: 'Missing trackId' }, { status: 400 });
  }
  if (!TRACK_ID.test(trackId)) {
    return NextResponse.json({ error: 'Invalid trackId' }, { status: 400 });
  }

  try {
    // 1. Check Neon Database Cache
    const cachedRows = await withoutDatabase(
      'read',
      () => db.select().from(lyricsCache).where(eq(lyricsCache.spotifyId, trackId)).limit(1),
      []
    );

    // Saved words whose timing cannot be right for this song: shown without timing when no better record turns up.
    let mistimed: (typeof cachedRows)[number] | null = null;
    const answerUntimed = (row: (typeof cachedRows)[number]) =>
      NextResponse.json({
        status: 'found',
        synced: null,
        plain: row.plain || (row.synced ? stripTimestamps(row.synced) : null),
        instrumental: false,
        source: row.source,
        notFound: false,
        offsetMs: 0,
      });

    if (cachedRows.length > 0) {
      const row = cachedRows[0];

      // Manual entries ALWAYS win and are NEVER overwritten
      if (row.source === 'manual') {
        console.log(`[Lyrics Cache] HIT for track "${trackId}" (source: manual)`);
        return NextResponse.json({
          status: row.instrumental ? 'instrumental' : 'found',
          synced: row.synced ? parseLrc(row.synced) : null,
          plain: row.plain || null,
          instrumental: row.instrumental,
          source: 'manual',
          notFound: false,
          offsetMs: row.offsetMs ?? 0,
        });
      }

      // Check if negative (not_found) cache is still valid (< 7 days)
      if (row.source === 'not_found') {
        const age = Date.now() - new Date(row.fetchedAt).getTime();
        // If refresh requested, enforce a 10-minute rate limit per track
        if (isRefresh && age < TEN_MINUTES_MS) {
          console.log(`[Lyrics Cache] RATE-LIMITED refresh for track "${trackId}" (last checked ${Math.round(age / 1000)}s ago)`);
          return NextResponse.json({
            status: 'not_found',
            synced: null,
            plain: null,
            instrumental: false,
            source: 'not_found',
            notFound: true,
            step: 'none',
            offsetMs: row.offsetMs ?? 0,
          });
        }

        if (!isRefresh && age < SEVEN_DAYS_MS) {
          console.log(`[Lyrics Cache] HIT for track "${trackId}" (source: not_found, cached)`);
          return NextResponse.json({
            status: 'not_found',
            synced: null,
            plain: null,
            instrumental: false,
            source: 'not_found',
            notFound: true,
            step: 'none',
            offsetMs: row.offsetMs ?? 0,
          });
        }
        console.log(`[Lyrics Cache] ${isRefresh ? 'FORCED REFRESH' : 'EXPIRED negative cache'} for track "${trackId}" -> retrying lookup`);
      } else if (row.source === 'lrclib' && !timingFitsSong(row.synced, Number(searchParams.get('duration')) || 0)) {
        console.log(`[Lyrics Cache] Track "${trackId}": the saved timing runs past the end of the song -> looking for another record`);
        mistimed = row;
      } else if (row.source === 'lrclib') {
        console.log(`[Lyrics Cache] HIT for track "${trackId}" (source: lrclib)`);
        return NextResponse.json({
          status: row.instrumental ? 'instrumental' : 'found',
          synced: row.synced ? parseLrc(row.synced) : null,
          plain: row.plain || null,
          instrumental: row.instrumental,
          source: 'lrclib',
          notFound: false,
          offsetMs: row.offsetMs ?? 0,
        });
      }
    }

    console.log(`[Lyrics Cache] MISS for track "${trackId}"`);

    // Only a logged-in listener can start a new lookup.
    if (!request.cookies.has('spotify_access_token') && !request.cookies.has('spotify_refresh_token')) {
      if (mistimed) return answerUntimed(mistimed);
      return NextResponse.json({ error: 'Log in to Spotify to look up lyrics' }, { status: 401 });
    }

    // Check server-side in-memory cooldown for upstream errors (e.g. LRCLIB 5xx, 429, timeouts)
    const cooldownEntry = upstreamErrorCooldown.get(trackId);
    if (!isRefresh && cooldownEntry) {
      if (Date.now() - cooldownEntry.timestamp < SERVER_UPSTREAM_COOLDOWN_MS) {
        console.warn(`[Lyrics Upstream Cooldown] Track "${trackId}" is in server cooldown (${Math.round((SERVER_UPSTREAM_COOLDOWN_MS - (Date.now() - cooldownEntry.timestamp)) / 1000)}s remaining). Skipping LRCLIB.`);
        if (mistimed) return answerUntimed(mistimed);
        return NextResponse.json({
          status: 'upstream_error',
          synced: null,
          plain: null,
          instrumental: false,
          source: null,
          notFound: false,
          step: 'none',
          error: `LRCLIB upstream cooldown: ${cooldownEntry.error}`,
        }, { status: 503 });
      }
      upstreamErrorCooldown.delete(trackId);
    }

    // 2. Every listener reads the saved lyrics, so they are saved only for the song that Spotify itself
    // names. When Spotify does not answer, the caller's words still find lyrics for the caller.
    const spotify = await fetchTrackFromSpotify(request, trackId);
    const track = spotify.track ?? readTrackFromQuery(searchParams);
    if (!track) {
      return NextResponse.json({ error: 'Failed to fetch track from Spotify' }, { status: spotify.status });
    }
    const canSave = spotify.track !== null;
    const { title: trackName, artist: artistName } = track;

    // 3. Execute 4-step lookup chain (a, b, c, d)
    const { result, matchedStep, hasUpstreamError, upstreamError, lrclibRecordId } = await lookupLyrics({
      trackId,
      ...track,
    });

    // 4. Cache results in Neon
    if (result) {
      upstreamErrorCooldown.delete(trackId);
      console.log(`[Lyrics Lookup] Track "${trackName}" (${trackId}) by "${artistName}": matched step ${matchedStep} (LRCLIB record id: ${lrclibRecordId ?? 'none'})`);
      // Words without timing are not saved when the search for the timing failed: the next listener tries again.
      const offsetMs = canSave && !hasUpstreamError
        ? await saveLookup(trackId, {
            source: 'lrclib',
            synced: result.syncedLyrics,
            plain: result.plainLyrics,
            instrumental: result.instrumental,
          })
        : 0;

      return NextResponse.json({
        status: result.instrumental ? 'instrumental' : 'found',
        synced: result.syncedLyrics ? parseLrc(result.syncedLyrics) : null,
        plain: result.plainLyrics,
        instrumental: result.instrumental,
        source: 'lrclib',
        notFound: false,
        step: matchedStep,
        offsetMs,
      });
    }

    // If an upstream error occurred (timeout, 429, 5xx), NEVER cache as not_found!
    if (hasUpstreamError) {
      console.warn(`[Lyrics Lookup] Track "${trackName}" (${trackId}): upstream error (${upstreamError}). NOT caching as not_found.`);
      upstreamErrorCooldown.set(trackId, {
        timestamp: Date.now(),
        error: upstreamError || 'upstream_error',
      });
      if (mistimed) return answerUntimed(mistimed);
      const statusCode = upstreamError === 'rate_limited' ? 429 : 503;
      return NextResponse.json({
        status: 'upstream_error',
        synced: null,
        plain: null,
        instrumental: false,
        source: null,
        notFound: false,
        step: 'none',
        error: `LRCLIB upstream failure: ${upstreamError}`,
      }, { status: statusCode });
    }

    upstreamErrorCooldown.delete(trackId);

    // Clean "no results" response: safe to negative cache for 7 days
    console.log(`[Lyrics Lookup] Track "${trackName}" (${trackId}) by "${artistName}": matched step none (clean not found, LRCLIB record id: none)${canSave ? ' -> caching as not_found' : ''}`);
    const offsetMs = canSave
      ? await saveLookup(trackId, { source: 'not_found', synced: null, plain: null, instrumental: false })
      : 0;

    return NextResponse.json({
      status: 'not_found',
      synced: null,
      plain: null,
      instrumental: false,
      source: 'not_found',
      notFound: true,
      step: 'none',
      offsetMs,
    });
  } catch (error) {
    console.error('Error fetching lyrics:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}


export async function POST(req: NextRequest) {
  try {
    const adminSecret = process.env.SCRAPBOOK_ADMIN_SECRET;

    if (!adminSecret) {
      return NextResponse.json({ error: 'Server misconfiguration: SCRAPBOOK_ADMIN_SECRET is unset' }, { status: 500 });
    }

    const secret = req.headers.get('x-scrapbook-secret');
    if (secret !== adminSecret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { trackId, lyrics, durationMs, forcePlain } = body;

    if (!trackId || typeof lyrics !== 'string') {
      return NextResponse.json({ error: 'Invalid payload: trackId and lyrics string are required' }, { status: 400 });
    }

    const trimmedLyrics = lyrics.trim();
    if (!trimmedLyrics) {
      return NextResponse.json({ error: 'Lyrics cannot be empty' }, { status: 400 });
    }

    let synced: string | null = null;
    let plain: string = trimmedLyrics;
    let warning: string | undefined = undefined;

    if (forcePlain) {
      plain = stripTimestamps(trimmedLyrics);
      synced = null;
    } else {
      const effectiveDurationMs = typeof durationMs === 'number' && !isNaN(durationMs) ? durationMs : undefined;
      const detection = detectLyrics(trimmedLyrics, effectiveDurationMs);

      if (detection.type === 'plain') {
        synced = null;
        plain = detection.plainText;
      } else if (detection.isValid) {
        synced = detection.lrcText;
        plain = detection.plainText;
      } else {
        // Validation failed: save as plain text with timestamps stripped, and report warning
        synced = null;
        plain = detection.plainText || stripTimestamps(trimmedLyrics);
        warning = detection.validationError || 'Timestamps failed validation and were saved as plain text';
      }
    }

    const [savedRow] = await db
      .insert(lyricsCache)
      .values({
        spotifyId: trackId,
        source: 'manual',
        synced,
        plain,
        instrumental: false,
        fetchedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: lyricsCache.spotifyId,
        set: {
          source: 'manual',
          synced,
          plain,
          instrumental: false,
          fetchedAt: new Date(),
        },
      })
      .returning({ offsetMs: lyricsCache.offsetMs });

    console.log(`[Lyrics Manual] Saved manual lyrics for track ${trackId} (synced: ${Boolean(synced)}, warning: ${warning || 'none'})`);
    upstreamErrorCooldown.delete(trackId);

    return NextResponse.json({
      success: true,
      source: 'manual',
      synced: synced ? parseLrc(synced) : null,
      plain,
      instrumental: false,
      notFound: false,
      offsetMs: savedRow?.offsetMs ?? 0,
      ...(warning ? { warning } : {}),
    });
  } catch (error) {
    console.error('Error saving manual lyrics:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const adminSecret = process.env.SCRAPBOOK_ADMIN_SECRET;

    if (!adminSecret) {
      return NextResponse.json({ error: 'Server misconfiguration: SCRAPBOOK_ADMIN_SECRET is unset' }, { status: 500 });
    }

    const secret = req.headers.get('x-scrapbook-secret');
    if (secret !== adminSecret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { trackId, offsetMs } = body;

    if (!trackId || typeof trackId !== 'string' || typeof offsetMs !== 'number' || isNaN(offsetMs)) {
      return NextResponse.json({ error: 'Invalid payload: trackId string and offsetMs number are required' }, { status: 400 });
    }

    const clampedOffset = Math.max(-5000, Math.min(5000, Math.round(offsetMs)));

    await db
      .insert(lyricsCache)
      .values({
        spotifyId: trackId,
        source: 'manual',
        offsetMs: clampedOffset,
        fetchedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: lyricsCache.spotifyId,
        set: {
          offsetMs: clampedOffset,
        },
      });

    console.log(`[Lyrics Offset] Updated offset for track "${trackId}" to ${clampedOffset}ms`);

    return NextResponse.json({
      success: true,
      trackId,
      offsetMs: clampedOffset,
    });
  } catch (error) {
    console.error('Error updating lyrics offset:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
