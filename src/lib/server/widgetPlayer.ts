import { spotifyPicture } from '@/app/api/widget/pictures';
import { claimTap, dropTap, inTime, readTap, readWidgetSong, saveTap, type WidgetSong, type WidgetTap } from '@/app/api/widget/store';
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
  /** `playsOther`: no song, but Spotify plays, for example an ad or a podcast. */
  | { ok: true; player: WidgetPlayerReading | null; playsOther?: boolean }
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
 * The phone waits 15 seconds for a tap, and 6 for the repeat of it. The network needs a part of them.
 * All parts count from the start of the call. A press after `send` is not sent, because the phone soon says "try again".
 * After `look` nobody looks at Spotify again: the answer goes out with what is known. No press lasts longer than `end`.
 */
export const PHONE_WAITS_MS = 15_000;
const PART = { send: 0.4, look: 0.6, end: 0.7 };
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
  const isPlaying = record.is_playing === true;
  // A song that rests was not heard just now.
  const heardAt = !isPlaying && kept?.url === url ? kept.heardAt : new Date(now).toISOString();
  // For a song that rests, the time from `startedAt` to `heardAt` is its place in the song (see `changeKept`).
  const startedAt = Date.parse(heardAt) - progressMs;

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
      isPlaying,
      startedAt: new Date(startedAt).toISOString(),
      endsAt: new Date(startedAt + durationMs).toISOString(),
      heardAt,
    },
  };
}

/** The kept song after pause or play, when Spotify does not show its place. A song that rested is still where it stopped. */
function changeKept(song: WidgetSong, isPlaying: boolean, pressedAt: number): WidgetSong {
  const heardAt = Date.parse(song.heardAt), at = Math.max(pressedAt, heardAt); // the kept song can be newer than the tap
  const rested = song.isPlaying ? 0 : at - heardAt;
  const later = (time: string) => new Date(Date.parse(time) + rested).toISOString();
  return { ...song, isPlaying, wasLeft: false, startedAt: later(song.startedAt), endsAt: later(song.endsAt), heardAt: new Date(at).toISOString() };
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
  /** Points in time. A slow login or store before the call does not move them. */
  { sendBefore = Infinity, endBefore = Infinity } = {},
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
      signal: AbortSignal.timeout(Math.max(1, Math.min(timeoutMs, endBefore - Date.now()))),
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
      await inTime(setSpotifyApiLock(waitSec), LOCK_CHECK_MS).catch(() => undefined);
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
    const player = parsePlayer(data, kept, Date.now());
    return { ok: true, player, playsOther: !player && (data as { is_playing?: unknown } | null)?.is_playing === true };
  } catch {
    return { ok: false, reason: 'upstream' };
  }
}

function trackChanged(
  what: 'next' | 'back',
  before: WidgetTap['before'],
  after: WidgetPlayerReading,
  playsForMs: number,
): boolean {
  const nearStartMs = NEAR_START_MS + (after.song.isPlaying ? playsForMs : 0); // a paused song stands still
  if (after.id !== before?.id) return true;
  if (what === 'back') {
    return after.progressMs <= nearStartMs && (before === null || after.progressMs <= before.progressMs);
  }
  return before !== null && after.progressMs < before.progressMs && after.progressMs <= nearStartMs;
}

type Look = { sees: 'change'; song: WidgetSong } | { sees: 'old song' | 'no song' | 'nothing' };

/** Looks what plays after a skip, until the song has changed or the time is over. `playsForMs`: how long the new song can play already. */
async function lookForChange(
  userId: string,
  what: 'next' | 'back',
  before: WidgetTap['before'],
  kept: WidgetSong | null,
  timeToLook: () => number,
  playsForMs = 0,
): Promise<Look> {
  let sees: 'old song' | 'no song' = 'old song'; // Spotify shows no song for a moment while it changes, or for longer at the end of a list
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt++) {
    if (attempt > 0) await sleep(POLL_STEP_MS);
    const time = timeToLook();
    const reading = time > 0 ? await inTime(readPlayer(userId, kept, time), time).catch(() => null) : null;
    if (!reading?.ok) return { sees: 'nothing' };
    if (reading.player && trackChanged(what, before, reading.player, playsForMs)) return { sees: 'change', song: reading.player.song };
    sees = reading.player ? 'old song' : 'no song';
  }
  return { sees };
}

/**
 * Sends pause, play, next, or back to Spotify and returns the song that should be shown afterwards.
 * `tapId` is the number of the tap: when the phone lost the answer it asks again with it, and the tap is not sent twice.
 */
export async function press(
  userId: string,
  what: WidgetAction,
  startedAt = Date.now(),
  { tapId = null, phoneWaitsMs = PHONE_WAITS_MS }: { tapId?: string | null; phoneWaitsMs?: number } = {},
): Promise<PressResult> {
  const isSkip = what === 'next' || what === 'back';
  if (isSpotifyMockMode()) {
    if (!(await hasWidgetLogin(userId))) return { ok: false, needs: 'login' };
    if (tapId && !(await claimTap(userId, tapId, { at: startedAt, before: null }))) return { ok: true, song: await readWidgetSong(userId) };
    return { ok: true, song: await pressMockWidgetPlayer(userId, what) };
  }

  const timeUntil = (part: number) => Math.min(CALL_TIMEOUT_MS, startedAt + phoneWaitsMs * part - Date.now());
  const timeToLook = () => timeUntil(PART.look);
  const kept = await readWidgetSong(userId);

  /** This tap came before. It is never sent again: only the song of now is new. */
  const answerAgain = async (tap: WidgetTap): Promise<PressResult> => {
    const look = await lookForChange(userId, what as 'next' | 'back', tap.before, kept, timeToLook, Date.now() - tap.at);
    if (look.sees === 'change') return { ok: true, song: look.song };
    if (look.sees === 'no song') return { ok: true, song: null };
    if (tap.outcome === 'fault') return { ok: false, reason: 'upstream' };
    const isUnderWay = Date.now() - tap.at < PHONE_WAITS_MS * PART.end;
    return tap.outcome || isUnderWay || look.sees === 'nothing' ? { ok: true, song: kept, unsure: true } : { ok: false, reason: 'upstream' };
  };
  const earlier = tapId ? await readTap(userId, tapId) : null;
  if (earlier && isSkip) return answerAgain(earlier);
  if (earlier?.outcome === 'taken') {
    // Pause or play worked. Perhaps the person changed it since then, so it is not done again.
    const now = await readPlayer(userId, kept, Math.max(1, timeToLook()));
    if (now.ok) return { ok: true, song: now.player?.song ?? null };
    return { ok: true, song: kept && changeKept(kept, what === 'play', earlier.at) };
  }

  const before = await readPlayer(userId, kept, Math.max(1, timeUntil(PART.send)));
  if (!before.ok) return before;
  const known = before.player?.song ?? null;
  const tap: WidgetTap = { at: startedAt, before: before.player && { id: before.player.id, progressMs: before.player.progressMs } };
  const note = async (outcome: WidgetTap['outcome']) => {
    if (tapId) await inTime(saveTap(userId, tapId, { ...tap, outcome }), LOCK_CHECK_MS).catch(() => undefined);
  };

  /** Spotify did not do it, so the same tap may be sent again. */
  const refused = async (result: PressResult): Promise<PressResult> => {
    if (tapId) await inTime(dropTap(userId, tapId), LOCK_CHECK_MS).catch(() => undefined);
    return result;
  };
  if (tapId && isSkip) {
    const isMine = await claimTap(userId, tapId, tap).catch(() => null);
    if (isMine === null) return refused({ ok: false, reason: 'upstream' }); // a slow store: nothing goes out
    if (!isMine) return answerAgain((await readTap(userId, tapId)) ?? tap);
  }

  const { method, path } = ACTION_CALL[what];
  const sent = await spotifyFetch(userId, path, method, CALL_TIMEOUT_MS, {
    sendBefore: startedAt + phoneWaitsMs * PART.send,
    endBefore: startedAt + phoneWaitsMs * PART.end,
  });

  const isLost = !sent.ok && 'reason' in sent && sent.reason === 'lost';
  if (isSkip && (isLost || (sent.ok && sent.response.status >= 500))) {
    // Perhaps Spotify did it. Then one more tap would skip one more song, so look what plays.
    const look = await lookForChange(userId, what, tap.before, kept, timeToLook);
    if (look.sees === 'change') return { ok: true, song: look.song };
    const isFault = look.sees === 'old song' || (look.sees === 'nothing' && !isLost);
    if (!isFault) return { ok: true, song: known, unsure: true };
    if (look.sees === 'old song') await note('fault'); // when nobody could look, the second call looks
    return { ok: false, reason: 'upstream' };
  }
  if (!sent.ok) return refused('reason' in sent ? { ok: false, reason: 'upstream' } : sent);

  if (sent.response.status === 404) return refused({ ok: false, needs: 'player' });
  if (sent.response.status === 403) {
    if (await isPremiumRequired(sent.response)) return refused({ ok: false, needs: 'premium' });
    // Spotify does not allow it here, for example "back" at the first song: the song stays.
    if (isSkip) return refused({ ok: true, song: known });
    // For pause and play it means that playback is already in that state.
  } else if (!sent.response.ok) {
    return refused({ ok: false, reason: 'upstream' });
  }

  if (!isSkip) {
    await note('taken');
    const now = Date.now();
    const isPlaying = what === 'play';
    if (before.player) {
      const songStartedAt = now - before.player.progressMs;
      return {
        ok: true,
        song: {
          ...before.player.song,
          isPlaying,
          startedAt: new Date(songStartedAt).toISOString(),
          endsAt: new Date(songStartedAt + before.player.durationMs).toISOString(),
          heardAt: new Date(now).toISOString(),
        },
      };
    }
    return { ok: true, song: kept && changeKept(kept, isPlaying, now) };
  }

  // Spotify took the press. From here on nothing is an error: the person would tap again and skip one more song.
  const [look] = await Promise.all([
    lookForChange(userId, what, tap.before, kept, timeToLook),
    note('taken'),
  ]);
  if (look.sees === 'change') return { ok: true, song: look.song };
  if (look.sees !== 'no song') return { ok: true, song: known, unsure: true };
  // Perhaps the open page has told the new song in the meantime. The old one keeps the time from before the tap, so it is older.
  const told = await inTime(readWidgetSong(userId), LOCK_CHECK_MS).catch(() => null);
  if (told && known && told.heardAt > known.heardAt) return { ok: true, song: told };
  return { ok: true, song: known && { ...known, isPlaying: false, wasLeft: true } };
}
