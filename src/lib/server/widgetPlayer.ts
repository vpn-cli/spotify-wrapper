import { spotifyPicture } from '@/app/api/widget/pictures';
import { inTime, readWidgetSong, type WidgetSong } from '@/app/api/widget/store';
import { isSpotifyMockMode } from '@/mocks/spotify/config';
import { pressMockWidgetPlayer } from '@/mocks/spotify/widgetPlayer';
import { getSpotifyApiLock, setSpotifyApiLock } from './redis';
import { accessTokenFor, forgetWidgetAccessToken, hasWidgetLogin } from './widgetLogin';

export type WidgetAction = 'pause' | 'play' | 'next' | 'back';
export type PlayerNeeds = 'login' | 'player' | 'premium';

export interface WidgetPlayerReading {
  song: WidgetSong;
  id: string;
  progressMs: number;
  durationMs: number;
}

export type ReadPlayerResult =
  | { ok: true; player: WidgetPlayerReading | null }
  | { ok: false; needs: 'login' }
  | { ok: false; waitSec: number }
  | { ok: false; reason: 'upstream' };

export type PressResult =
  /** `unsure`: Spotify took the press, but the song that plays now is not known yet. */
  | { ok: true; song: WidgetSong | null; unsure?: true }
  | { ok: false; needs: PlayerNeeds }
  | { ok: false; waitSec: number }
  | { ok: false; reason: 'upstream' };

const CALL_TIMEOUT_MS = 4_000;
const MAX_SONG_MS = 12 * 60 * 60 * 1000;
const MIN_COVER_WIDTH = 150;
const POLL_ATTEMPTS = 4;
const POLL_STEP_MS = 350;
/**
 * The phone waits 15 seconds for a tap, and the network needs a part of them. Both times count from the start of the call.
 * A press after the first time is not sent, because the phone soon says "try again".
 * After the second time nobody looks at Spotify again: the answer goes out with what is known.
 */
const SEND_WITHIN_MS = 6_000;
const LOOK_WITHIN_MS = 9_000;
const LOCK_CHECK_MS = 1_000;
const NEAR_START_MS = 5_000;

const ACTION_CALL: Record<WidgetAction, { method: 'PUT' | 'POST'; path: string }> = {
  pause: { method: 'PUT', path: 'me/player/pause' },
  play: { method: 'PUT', path: 'me/player/play' },
  next: { method: 'POST', path: 'me/player/next' },
  back: { method: 'POST', path: 'me/player/previous' },
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function retryAfterSec(res: Response): number {
  const parsed = Number.parseInt(res.headers?.get ? res.headers.get('Retry-After') ?? '' : '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 60;
}

function pickCover(images: unknown): string | null {
  if (!Array.isArray(images)) return null;
  const usable: { url: string; width: number }[] = [];
  for (const image of images) {
    if (!image || typeof image !== 'object') continue;
    const { url, width } = image as Record<string, unknown>;
    const safeUrl = spotifyPicture(url);
    if (safeUrl && typeof width === 'number' && Number.isFinite(width) && width >= MIN_COVER_WIDTH) {
      usable.push({ url: safeUrl, width });
    }
  }
  usable.sort((a, b) => a.width - b.width);
  return usable[0]?.url ?? null;
}

function parsePlayer(data: unknown, kept: WidgetSong | null, now: number): WidgetPlayerReading | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  if (record.currently_playing_type === 'ad' || record.currently_playing_type === 'episode') return null;
  const item = record.item;
  if (!item || typeof item !== 'object') return null;
  const track = item as Record<string, unknown>;
  if (track.type !== undefined && track.type !== 'track') return null;

  const id = typeof track.id === 'string' && /^\w{1,64}$/.test(track.id) ? track.id : null;
  const title = typeof track.name === 'string' && track.name.trim() ? track.name.trim().slice(0, 200) : null;
  const durationMs =
    typeof track.duration_ms === 'number' && Number.isFinite(track.duration_ms) && track.duration_ms > 0
      ? Math.min(track.duration_ms, MAX_SONG_MS)
      : null;
  if (!id || !title || !durationMs) return null;

  const rawProgress = typeof record.progress_ms === 'number' && Number.isFinite(record.progress_ms) ? record.progress_ms : 0;
  const progressMs = Math.min(Math.max(0, rawProgress), durationMs);
  const artist = Array.isArray(track.artists)
    ? track.artists
        .map((entry) => (entry && typeof entry === 'object' && typeof (entry as Record<string, unknown>).name === 'string'
          ? ((entry as Record<string, unknown>).name as string).trim()
          : ''))
        .filter(Boolean)
        .join(', ')
        .slice(0, 200)
    : '';
  const album = track.album && typeof track.album === 'object' ? (track.album as Record<string, unknown>) : null;
  const url = `https://open.spotify.com/track/${id}`;
  const startedAt = now - progressMs;

  return {
    id,
    progressMs,
    durationMs,
    song: {
      title,
      artist,
      cover: pickCover(album?.images),
      url,
      colour: kept?.url === url ? kept.colour : null,
      isPlaying: record.is_playing === true,
      startedAt: new Date(startedAt).toISOString(),
      endsAt: new Date(startedAt + durationMs).toISOString(),
      // A song that rests was not heard just now.
      heardAt: record.is_playing !== true && kept?.url === url ? kept.heardAt : new Date(now).toISOString(),
    },
  };
}

type FetchResult =
  | { ok: true; response: Response }
  | { ok: false; needs: 'login' }
  | { ok: false; waitSec: number }
  /** `lost`: the call went out, and no answer came. Spotify may have done what it says. */
  | { ok: false; reason: 'upstream' | 'lost' };

async function spotifyFetch(
  userId: string,
  path: string,
  method: 'GET' | 'PUT' | 'POST',
  timeoutMs = CALL_TIMEOUT_MS,
  sendBefore = Infinity,
): Promise<FetchResult> {
  const lock = await inTime(getSpotifyApiLock(), LOCK_CHECK_MS).catch(() => null);
  if (lock) return { ok: false, waitSec: lock.retryAfter };

  let isWaiting = false; // for the answer to a call that went out
  const callWith = async (token: string) => {
    isWaiting = true;
    const res = await fetch(`https://api.spotify.com/v1/${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    isWaiting = false;
    return res;
  };

  try {
    const token = await accessTokenFor(userId);
    if (!token) return { ok: false, needs: 'login' };

    if (Date.now() > sendBefore) return { ok: false, reason: 'upstream' };

    let res = await callWith(token);
    if (res.status === 401) {
      await forgetWidgetAccessToken(userId, token);
      const fresh = await accessTokenFor(userId);
      if (!fresh) return { ok: false, needs: 'login' };
      if (Date.now() > sendBefore) return { ok: false, reason: 'upstream' };
      res = await callWith(fresh);
      if (res.status === 401) return { ok: false, reason: 'upstream' };
    }

    if (res.status === 429) {
      const waitSec = retryAfterSec(res);
      await setSpotifyApiLock(waitSec);
      return { ok: false, waitSec };
    }

    return { ok: true, response: res };
  } catch (error) {
    console.warn('[Widget] Spotify call failed:', error instanceof Error ? error.message : 'error');
    return { ok: false, reason: isWaiting ? 'lost' : 'upstream' };
  }
}

async function isPremiumRequired(res: Response): Promise<boolean> {
  try {
    const body: unknown = await res.json();
    if (!body || typeof body !== 'object') return false;
    const error = (body as Record<string, unknown>).error;
    return Boolean(error && typeof error === 'object' && (error as Record<string, unknown>).reason === 'PREMIUM_REQUIRED');
  } catch {
    return false;
  }
}

/** Reads what Spotify plays for one person. `player` is null on 204, ads, episodes, or items without an id. */
export async function readPlayer(
  userId: string,
  kept: WidgetSong | null = null,
  timeoutMs = CALL_TIMEOUT_MS,
): Promise<ReadPlayerResult> {
  if (isSpotifyMockMode()) {
    if (!(await hasWidgetLogin(userId))) return { ok: false, needs: 'login' };
    if (!kept) return { ok: true, player: null };
    const started = Date.parse(kept.startedAt);
    const ends = Date.parse(kept.endsAt);
    const durationMs = Math.max(1, Number.isFinite(ends - started) ? ends - started : 1);
    const progressMs = Math.min(Math.max(0, Date.now() - started), durationMs);
    const id = kept.url.split('/').pop() ?? 'mock01';
    return { ok: true, player: { song: kept, id, progressMs, durationMs } };
  }

  const fetched = await spotifyFetch(userId, 'me/player', 'GET', timeoutMs);
  if (!fetched.ok) return 'reason' in fetched ? { ok: false, reason: 'upstream' } : fetched;
  if (fetched.response.status === 204) return { ok: true, player: null };
  if (!fetched.response.ok) return { ok: false, reason: 'upstream' };

  try {
    const data: unknown = await fetched.response.json();
    return { ok: true, player: parsePlayer(data, kept, Date.now()) };
  } catch {
    return { ok: false, reason: 'upstream' };
  }
}

function trackChanged(
  what: 'next' | 'back',
  before: WidgetPlayerReading | null,
  after: WidgetPlayerReading,
): boolean {
  if (after.id !== before?.id) return true;
  if (what === 'back') {
    return after.progressMs <= NEAR_START_MS && (before === null || after.progressMs <= before.progressMs);
  }
  return before !== null && after.progressMs < before.progressMs && after.progressMs <= NEAR_START_MS;
}

/** Sends pause, play, next, or back to Spotify and returns the song that should be shown afterwards. */
export async function press(userId: string, what: WidgetAction, startedAt = Date.now()): Promise<PressResult> {
  if (isSpotifyMockMode()) {
    if (!(await hasWidgetLogin(userId))) return { ok: false, needs: 'login' };
    return { ok: true, song: await pressMockWidgetPlayer(userId, what) };
  }

  const timeToLook = () => Math.min(CALL_TIMEOUT_MS, startedAt + LOOK_WITHIN_MS - Date.now());
  const kept = await readWidgetSong(userId);
  const before = await readPlayer(userId, kept);
  if (!before.ok) return before;

  const { method, path } = ACTION_CALL[what];
  const sent = await spotifyFetch(userId, path, method, CALL_TIMEOUT_MS, startedAt + SEND_WITHIN_MS);
  const isSkip = what === 'next' || what === 'back';
  const known = before.player?.song ?? null;

  const isLost = !sent.ok && 'reason' in sent && sent.reason === 'lost';
  if (isSkip && (isLost || (sent.ok && sent.response.status >= 500))) {
    // Perhaps Spotify did it. Then a second tap would skip one more song, so look what plays.
    const now = timeToLook() > 0 ? await readPlayer(userId, kept, timeToLook()) : null;
    if (now?.ok && now.player && before.player && trackChanged(what, before.player, now.player)) return { ok: true, song: now.player.song };
    if (isLost && !now?.ok) return { ok: true, song: known, unsure: true };
    return { ok: false, reason: 'upstream' };
  }
  if (!sent.ok) return 'reason' in sent ? { ok: false, reason: 'upstream' } : sent;

  if (sent.response.status === 404) return { ok: false, needs: 'player' };
  if (sent.response.status === 403) {
    if (await isPremiumRequired(sent.response)) return { ok: false, needs: 'premium' };
    // Spotify does not allow it here, for example "back" at the first song: the song stays.
    if (isSkip) return { ok: true, song: known };
    // For pause and play it means that playback is already in that state.
  } else if (!sent.response.ok) {
    return { ok: false, reason: 'upstream' };
  }

  if (what === 'pause' || what === 'play') {
    const now = Date.now();
    const isPlaying = what === 'play';
    if (before.player) {
      const songStartedAt = now - before.player.progressMs;
      return {
        ok: true,
        song: {
          ...before.player.song,
          isPlaying,
          ...(isPlaying
            ? {
                startedAt: new Date(songStartedAt).toISOString(),
                endsAt: new Date(songStartedAt + before.player.durationMs).toISOString(),
              }
            : {}),
          heardAt: new Date(now).toISOString(),
        },
      };
    }
    return { ok: true, song: kept ? { ...kept, isPlaying, heardAt: new Date(now).toISOString() } : null };
  }

  // Spotify took the press. From here on nothing is an error: the person would tap again and skip one more song.
  let isEmpty = false; // Spotify shows no song for a moment while it changes, or for longer at the end of a list
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt++) {
    if (attempt > 0) await sleep(POLL_STEP_MS);
    const reading = timeToLook() > 0 ? await readPlayer(userId, kept, timeToLook()) : null;
    if (!reading?.ok) return { ok: true, song: known, unsure: true };
    if (reading.player && trackChanged(what, before.player, reading.player)) return { ok: true, song: reading.player.song };
    isEmpty = !reading.player;
  }

  return isEmpty ? { ok: true, song: null } : { ok: true, song: known, unsure: true };
}
