import { proxyFetch } from '@/lib/spotifyClient';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { playQueueItemGlobal, playTrackGlobal } from '../playback/globalPlaybackActions';
import { isRepairWaiting } from '../playback/keepPlaying';
import { lookAtSpotify, useOtherDevice } from '../playback/otherDevice';
import { isSameSong } from '../playback/queueOrder';
import { unlockNewYearSounds } from './newYearSounds';

/** The song of the dance: "Disturbia" by Rihanna, 125 beats a minute. The dance in the film has the same beat. */
const SONG_ID = process.env.NEXT_PUBLIC_NEW_YEAR_SONG || '2VOomzT6VavJOGBeySqaMc';
/** Where in the song the dance begins: 0:46.5, picked by ear (Vipin, 29 Dec 2026). `?from=47` tries another second. */
const SONG_FROM_MS = 46_500;
/** How long after that place the first beat comes: at once, by the same ear. The dance starts on it. `?beat=` tries another number of ms. */
const FIRST_BEAT_MS = 0;
/** The longest wait for the first sound. After it the dance goes without the song. */
const WAIT_MS = 2000;
/** A place later than this is not the new start: the same song played before, and the answer is an old one. */
const FRESH_MS = 5000;
/** A start that has not sounded after this time is taken back: its request ends, so that it does not arrive much later. */
const GIVE_UP_MS = 5000;
/** The player answers at once. One that does not answer in this time counts as silent, so nothing waits on it for ever. */
const HEAR_MS = 400;
/** The longest wait for a fresh look at another device. */
const LOOK_MS = 1_200;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const tried = (name: string): number | null => {
  const value = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get(name);
  return value !== null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
};
export const firstBeatMs = (): number => tried('beat') ?? FIRST_BEAT_MS;
/** The place in the song, in ms, where the song starts for the dance. */
export function songFromMs(): number {
  const seconds = tried('from');
  return seconds !== null && seconds >= 0 ? Math.round(seconds * 1000) : SONG_FROM_MS;
}

let song: Promise<Song | null> | null = null;
/** Asks Spotify for the song once, long before midnight. Nothing when Spotify does not know it here. */
export function loadNewYearSong(): Promise<Song | null> {
  song ??= Promise.resolve()
    .then(() => proxyFetch(`/tracks/${SONG_ID}`))
    .then((track) => (track && typeof track.uri === 'string' ? track : null))
    .catch(() => null)
    .then((track) => {
      if (!track) song = null; // the next call asks again
      return track;
    });
  return song;
}
export function _forgetNewYearSongForTesting() {
  song = null;
}

let isWaitingForTap = false;
let isSoundReady = false;
/**
 * A tap is here, now: it makes Spotify's player and the sounds of the night ready, without a sound.
 * Call it inside the tap. A phone lets a page make sound only after one.
 */
export function readySoundNow(): void {
  unlockNewYearSounds();
  const { player } = useSpotifyPlayerStore.getState();
  // No player yet: a later tap tries again.
  if (typeof player?.activateElement !== 'function') return;
  void Promise.resolve(player.activateElement()).catch(() => {});
  isSoundReady = true;
}
/**
 * From now on each tap makes Spotify's player ready for sound, until one tap has done it. So the song can
 * start at midnight, also when her last tap was long before. The answer ends the wait for taps.
 */
export function readySoundOnTap(): () => void {
  if (isWaitingForTap || isSoundReady || typeof document === 'undefined') return () => {};
  isWaitingForTap = true;
  const end = () => {
    isWaitingForTap = false;
    for (const name of TAPS) document.removeEventListener(name, ready, true);
  };
  const ready = () => {
    readySoundNow();
    if (isSoundReady) end();
  };
  for (const name of TAPS) document.addEventListener(name, ready, { capture: true, passive: true });
  return end;
}
/** A finger counts when it leaves the screen, a mouse when it clicks. */
const TAPS = ['touchend', 'click'] as const;
export function _forgetSoundForTesting() {
  isSoundReady = false;
  hasAsked = false;
  settle();
}

/**
 * May this page start the song? Only when the music plays here already, or a tap has made the player ready
 * (her tap on the button of the greeting does that): a phone lets a page make sound only then.
 * Music on another device stays there, untouched.
 */
function canPlayHere(): boolean {
  const { accountTier, player, deviceId, isPaused, currentTrack } = useSpotifyPlayerStore.getState();
  if (accountTier !== 'premium' || !player || !deviceId) return false;
  // Music that plays on another device now stays there. A device that is only paused does not hold her tap back:
  // the sound then starts here, as it does for a tap on a song.
  if (useOtherDevice.getState().device && !isPaused) return false;
  // A weak network has just stopped her music, and the app waits to bring it back. A new start would end that.
  if (isRepairWaiting()) return false;
  const isListening = Boolean(currentTrack) && !isPaused;
  return isListening || isSoundReady;
}

/**
 * How far the song is into its part for the dance, in ms: 0 is the place where it started for the dance.
 * It goes on by itself from the last time the player was asked.
 */
export type SongClock = () => number;

type Song = { id: string; uri: string; name?: string };

/**
 * Asks the player once where the song is. Null when the song does not sound: another song, a pause, a song that
 * still loads, or no player. `freshOnly` also refuses a place far into the song (an old answer of the player).
 */
async function hear(track: Song, freshOnly: boolean): Promise<SongClock | null> {
  const { player } = useSpotifyPlayerStore.getState();
  const state = await Promise.race([Promise.resolve(player?.getCurrentState?.()).catch(() => null), wait(HEAR_MS).then(() => null)]);
  const now = state?.track_window?.current_track;
  // Spotify may give the same song under another number in another country.
  const isTheSong = now && (now.id === track.id || now.uri === track.uri || now.linked_from?.id === track.id || (track.name && now.name === track.name));
  const into = (Number(state?.position) || 0) - songFromMs();
  // The place of the start says only that the song is chosen. It sounds when the place has moved.
  if (!state || state.paused || state.loading || !isTheSong || into <= 0) return null;
  if (freshOnly && into > FRESH_MS) return null;
  const at = performance.now();
  return () => into + performance.now() - at;
}

let hasAsked = false;
/** Counts the starts and the take-backs. A start that finds a newer number was overtaken, and does nothing more. */
let run = 0;
/** Takes back a start that has not sounded yet. */
let takeBack: (() => void) | null = null;
let giveUp: ReturnType<typeof setTimeout> | undefined;
/** The song sounds, or its start was taken back: nothing can take it back any more. */
function settle(): void {
  takeBack = null;
  clearTimeout(giveUp);
}

/**
 * Where the song of the dance is now: asked again from the player, to keep the film on the beat.
 * Null when this page did not start the song.
 */
export async function hearNewYearSong(): Promise<SongClock | null> {
  if (!hasAsked) return null;
  const track = await loadNewYearSong();
  const clock = track ? await hear(track, false) : null;
  if (clock) settle();
  return clock;
}

/**
 * The show was closed, or the song took too long: a start that has not sounded yet is taken back. Its request
 * ends, and a start that still gets ready is not sent. A song that sounds already goes on. With a list of her
 * own the song stays her next song (see `putNext`).
 */
export function cancelNewYearSong(): void {
  run += 1;
  takeBack?.();
}

/**
 * Puts the song into her list, right after the song that sounds now. So her list goes on after it, and the
 * app does not take the song for a wish from another device. Null when the app has no list of its own.
 *
 * The song stays there, also when its start fails. That is a choice: on a weak network Spotify can take a
 * start whose answer never comes, and nobody can tell that from a start that was lost. A song that is in her
 * list is right in both cases: it plays now, or it plays after her song. Taking it out again by a guess can
 * cut her own song in the middle when the guess is wrong (found in review, 29 Dec 2026).
 */
function putNext(track: Song): number | null {
  const { queue, queueIndex, editQueue } = useSpotifyPlayerStore.getState();
  if (queue.length === 0 || queueIndex < 0 || queueIndex >= queue.length) return null;
  // The show ran before (the Fireworks button), or a start before this one failed: the song is there already.
  for (const index of [queueIndex, queueIndex + 1]) if (isSameSong(queue[index]?.track, track)) return index;
  editQueue([...queue.slice(0, queueIndex + 1), { track }, ...queue.slice(queueIndex + 1)]);
  return queueIndex + 1;
}

/**
 * Starts the song of the dance, as a tap on that song does. Gives the place in the song as soon as it really
 * sounds. Gives null when it cannot or does not sound in time: then the dance goes without it.
 * It never throws. With a list of her own, the song comes into it as the next song, and the list goes on after it.
 *
 * A start that does not sound within 5 s, or when the show closes, is taken back: its request ends, and it is
 * never sent again. The song then stays her next song (see `putNext`).
 */
export async function startNewYearSong(): Promise<SongClock | null> {
  run += 1;
  const mine = run;
  /** The show was closed, or a newer start came, while this one got ready. */
  const isOvertaken = () => mine !== run;
  try {
    // While nothing plays, the page asks Spotify seldom, so "paused" on another device can be old. One fresh
    // look: music that plays there now stays there.
    if (useOtherDevice.getState().device) await Promise.race([lookAtSpotify().catch(() => {}), wait(LOOK_MS)]);
    if (isOvertaken() || !canPlayHere()) return null;
    const track = await Promise.race([loadNewYearSong(), wait(800).then(() => null)]);
    if (!track || isOvertaken() || !canPlayHere()) return null;
    takeBack?.();
    const start = new AbortController();
    const index = putNext(track);
    takeBack = () => {
      settle();
      start.abort();
    };
    giveUp = setTimeout(() => takeBack?.(), GIVE_UP_MS);
    hasAsked = true;
    const automatic = { positionMs: songFromMs(), signal: start.signal };
    void (index === null ? playTrackGlobal(track.uri, undefined, track, automatic) : playQueueItemGlobal(index, automatic)).catch(() => {});
    const until = Date.now() + WAIT_MS;
    while (Date.now() < until && !start.signal.aborted) {
      await wait(80);
      const clock = await hear(track, true);
      if (clock) {
        settle();
        return clock;
      }
    }
  } catch {
    // Without the song the dance still runs.
  }
  return null;
}
