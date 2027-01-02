import { proxyFetch } from '@/lib/spotifyClient';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { playQueueItemGlobal, playTrackGlobal } from '../playback/globalPlaybackActions';
import { isRepairWaiting } from '../playback/keepPlaying';
import { lookAtSpotify, useOtherDevice } from '../playback/otherDevice';
import { getNewestTicket, isNewestPlay, isSameSong } from '../playback/queueOrder';
import { unlockNewYearSounds } from './newYearSounds';

/** The song of the dance: "Disturbia" by Rihanna, 125 beats a minute. The dance in the film has the same beat. */
const SONG_ID = process.env.NEXT_PUBLIC_NEW_YEAR_SONG || '2VOomzT6VavJOGBeySqaMc';
/** Where in the song the dance begins: 0:46.5, picked by ear (Vipin, 29 Dec 2026). `?from=47` tries another second. */
const SONG_FROM_MS = 46_500;
/** How long after that place the first beat comes: at once, by the same ear. The dance starts on it. `?beat=` tries another number of ms. */
const FIRST_BEAT_MS = 0;
/** The longest wait for the first sound. After it the dance goes without the song. */
const WAIT_MS = 2000;
/**
 * A song that the player has chosen, and that still loads, gets this much more time: as long as its start lives
 * (see `GIVE_UP_MS`). A film that began without the song must jump back to its place when the song comes, and
 * the eye sees that. Measured on 30 Dec 2026: starts that took 2.4 s and 3.7 s from the tap to the sound.
 */
const LOADING_WAIT_MS = 3_000;
/** A place later than this is not the new start: the same song played before, and the answer is an old one. */
const FRESH_MS = 5000;
/** A start that has not sounded after this time is taken back: its request ends, so that it does not arrive much later. */
const GIVE_UP_MS = 5000;
/** The player answers at once. One that does not answer in this time counts as silent, so nothing waits on it for ever. */
const HEAR_MS = 400;
/** The longest wait for a fresh look at another device. */
const LOOK_MS = 1_200;
/**
 * The player says "the song runs" a moment before the sound comes.
 * Measured on 30 Dec 2026 (Chrome, six starts, against the sound that left the PC): 140 to 330 ms. This guess
 * stands until the player's first true report, about a second later. What it leaves, the film takes away in a glide.
 */
export const SOUND_AFTER_MS = 240;
/** An answer that is this far into the song was not taken at the very start: the guess above does not fit it. */
const AT_THE_START_MS = 250;
/** Two reports with places nearer than this are one report, sent twice. */
const SAME_PLACE_MS = 3;
/** A start that is this much later than the one before is no late report: the song stood still, and goes on. */
const STOOD_STILL_MS = 300;
/** A start of the song that is further than this from the answer of the player belongs to another start. */
const NEAR_MS = 1_000;
/**
 * The answer at a start is early: the player says "the song runs" before the sound comes, by up to 0.9 s on a PC
 * (see `trueNewYearSong`), and nobody has measured a slow phone. So the clock of a start takes a true report for
 * its own when the report puts the start up to this much later. With `NEAR_MS` there, a sound that came 1 s late
 * left the clock on its guess: the film began 0.8 s ahead of the song, and jumped back a second later (found in
 * review, 31 Dec 2026).
 */
const SOUND_LATEST_MS = 3_000;
/** A song that runs this far from the place that its start allows was moved. A weak network only holds a song back. */
const MOVED_MS = 2_000;
/** Spotify moves the song at its start, if it does. A move later than this is hers: she pulled the bar of the song. */
const PUT_BACK_FOR_MS = 5_000;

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
  guessedAt = null;
  endReports?.();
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
/** What the player says about the song: the parts that the dance reads. */
type Heard = {
  paused?: boolean;
  loading?: boolean;
  position?: number;
  track_window?: { current_track?: { id?: string; uri?: string; name?: string; linked_from?: { id?: string; uri?: string } | null } | null };
} | null;

/** Is this the song of the dance? Spotify may give the same song under another number in another country. */
function isTheSong(state: Heard, track: Song): boolean {
  const now = state?.track_window?.current_track;
  return Boolean(now && (now.id === track.id || now.uri === track.uri || now.linked_from?.id === track.id || (track.name && now.name === track.name)));
}

/** When the song was at its start for the dance, on the clock of the page, by the reports of the player. */
let reportedAt: number | null = null;
/** The same, by the guess at the first answer after a start (see `SOUND_AFTER_MS`). */
let guessedAt: number | null = null;
let endReports: (() => void) | null = null;
/** The last answer of the player: the song of the dance is chosen and runs, but it does not sound yet. */
let isOnItsWay = false;

/**
 * Listens to the reports of the player, until the stage closes.
 *
 * `getCurrentState` counts on from the last report, whatever that report was. Measured on 30 Dec 2026: one second
 * after the start the player reports the true place of the song, and 0.23 s later it sends the same place again
 * as if it were new. From then on `getCurrentState` is 0.23 s behind the sound. The film followed it with two
 * jumps in its first three seconds, and it ended 0.27 s away from a run in which the film had not asked again.
 *
 * The late copy has the place of the report before it, and a song that plays is never at the same place twice: so
 * a report with the same place does not count. The time between the reports is no sign: in the evening of that day
 * the player sent a first report 0.2 s into the song, the true one a second later and its copy 0.2 s after that,
 * and a clock that counted "one second after the first report" as a new moment took the copy.
 *
 * A report can come late, but not early. So the earliest start counts, until the song stops or stands still.
 *
 * One kind of report is early: the one at the very start of the song. Measured on 31 Dec 2026, in two of nine
 * starts: the player reported the song 1 ms into its part, and the reports from one second on (which agree with
 * the report at the end of the dance to 1 ms) put the start 49 and 52 ms later. The clock kept the early start, and
 * by the sound that left the PC her poses came 40 ms sooner against the drums than in the starts beside it. So
 * the first report that is well into the song takes the place of a report from its very start.
 */
function listenToPlayer(track: Song, { songBefore, isOurs, startAgain }: {
  /** The song that the app showed before the dance. */
  songBefore: Parameters<typeof isSameSong>[1];
  /** False as soon as a press has started another song, or the show has closed. */
  isOurs: () => boolean;
  startAgain: (placeMs: number) => void;
}): void {
  endReports?.();
  reportedAt = null;
  const { player } = useSpotifyPlayerStore.getState();
  if (typeof player?.addListener !== 'function') return;
  /** The place of the last report that counted. */
  let lastPlace = NaN;
  /** The song of this show cannot have begun before the page asked for it. */
  const listensFrom = performance.now();
  /** The start has arrived at the player: when it first told the song at its place, on the clock of the page. */
  let arrivedAt: number | null = null;
  /** The place that the page gave the song after Spotify had moved it. Like the place of the start, it says only "chosen". */
  let putBackTo = NaN;
  /** A report from before that can still arrive late. It says nothing about the new start. */
  let isBack = true;
  /** She has stopped the song herself. Later reports say the same place, while the clock of the page goes on. */
  let hasStopped = false;
  /** The last start of the song that the clock knew. A stop wipes the clock, and the new start needs the place. */
  let knownStart: number | null = null;
  /** The report that the clock follows told a place at the very start of the song: it may be early. */
  let isFromTheStart = false;
  /**
   * Spotify moved the song away just after its start: the page puts it back to the place where the dance is. Once.
   *
   * Measured on 30 Dec 2026: the page had made itself Spotify's device at her tap, so the song that she heard the
   * last time came to this page, stopped at its old place. The start of the dance arrived ("runs", at the place of
   * the start), and 0.3 s later the song ran from that old place: the end of Spotify's move came after the start.
   * The dance had the wrong part of the song, and no beat to follow. With another old song the place would be
   * that song's place.
   *
   * The move can also end with a stop. Measured on 31 Dec 2026: the app came to the front, and it asked Spotify what
   * plays. She tapped, and the song began. Then the answer came, "nothing plays anywhere", and with it the page made
   * itself Spotify's device: 1 s into the song Spotify stopped the song at its old place, and her dance ran without
   * its song. The look at Spotify no longer does that (`lookAtSpotify`). For a stop that still comes, or for the
   * song from before that comes back in place of this one, the song starts again at the place of the dance: a seek
   * cannot bring back a song that stands still or is gone.
   */
  const putBack = (into: number, isGone = false) => {
    putBackTo = Math.round(songFromMs() + into);
    isBack = false;
    // The reports after it tell the place anew. Until then the start stays where it was.
    guessedAt = performance.now() - into;
    reportedAt = null;
    lastPlace = NaN;
    try {
      if (isGone) startAgain(putBackTo);
      else void Promise.resolve(player.seek?.(putBackTo)).catch(() => {});
    } catch {}
  };
  const onReport = (state: Heard) => {
    const at = performance.now();
    const isHere = Boolean(state) && !state!.paused && isTheSong(state, track);
    const place = Number(state?.position);
    const into = place - songFromMs();
    knownStart = reportedAt ?? guessedAt ?? knownStart;
    if (isHere && arrivedAt === null && into >= 0 && into < FRESH_MS && at - into >= listensFrom - 100) arrivedAt = at - into;
    // She stopped the song herself: it stands at the place where it was. Spotify's move leaves it at an old place.
    if (isHere) hasStopped = false;
    else if (isTheSong(state, track) && arrivedAt !== null && Math.abs(into - (at - (knownStart ?? arrivedAt))) < MOVED_MS) hasStopped = true;
    // The song stands still, or the song from before is here, just after the start had arrived: Spotify's move ended
    // late. Another song that plays is her own choice (Next on her headphones): it stays.
    const now = state?.track_window?.current_track;
    const isGone = Boolean(state) && !state!.loading && !hasStopped && (Boolean(state!.paused) || (!isTheSong(state, track) && isSameSong(now, songBefore)));
    if (isGone && isOurs() && arrivedAt !== null && Number.isNaN(putBackTo) && at - arrivedAt < PUT_BACK_FOR_MS) {
      return putBack(at - (knownStart ?? arrivedAt), true);
    }
    // Another song, a pause, or a wait for the network: the next report tells the new place, and the guess of
    // the start no longer holds.
    if (!isHere || state!.loading) {
      reportedAt = null;
      guessedAt = null;
      lastPlace = NaN;
      return;
    }
    if (arrivedAt !== null && Number.isNaN(putBackTo) && at - arrivedAt < PUT_BACK_FOR_MS) {
      const should = at - (reportedAt ?? guessedAt ?? arrivedAt);
      if (into - should > MOVED_MS || into < -MOVED_MS) return putBack(should);
    }
    // The place of the start says only that the song is chosen. So does the place that the page gave it.
    if (!(into > 0) || Math.abs(place - putBackTo) < SAME_PLACE_MS) return;
    // The same place again: the late copy.
    if (Math.abs(place - lastPlace) < SAME_PLACE_MS) return;
    const start = at - into;
    // A place far into the song: the player still tells about an older start of this very song.
    if (start < listensFrom - 100) return;
    if (!isBack && place < putBackTo) return;
    isBack = true;
    lastPlace = place;
    // It sounds: nothing takes this start back any more.
    settle();
    const isAtTheStart = into < AT_THE_START_MS;
    // Earlier is truer. Much later is no late report: the song stood still for a moment, and its place is new.
    // A report from the very start of the song may be early: the first one that is well into the song replaces it.
    if (reportedAt === null || start < reportedAt || start - reportedAt > STOOD_STILL_MS || (isFromTheStart && !isAtTheStart)) {
      reportedAt = start;
      isFromTheStart = isAtTheStart;
    }
  };
  try {
    player.addListener('player_state_changed', onReport);
  } catch {
    return;
  }
  endReports = () => {
    endReports = null;
    reportedAt = null;
    try {
      player.removeListener?.('player_state_changed', onReport);
    } catch {}
  };
}

/**
 * Asks the player once where the song is. Null when the song does not sound: another song, a pause, a song that
 * still loads, or no player. `freshOnly` also refuses a place far into the song (an old answer of the player).
 *
 * The clock that it gives follows the reports of the player while they tell about the same start of the song
 * (see `listenToPlayer`). Without a report it keeps the guess of the first answer, then the last start that it
 * followed, and without all of that this answer.
 */
async function hear(track: Song, freshOnly: boolean): Promise<SongClock | null> {
  const { player } = useSpotifyPlayerStore.getState();
  const state = await Promise.race([Promise.resolve(player?.getCurrentState?.()).catch(() => null), wait(HEAR_MS).then(() => null)]);
  const into = (Number(state?.position) || 0) - songFromMs();
  const isChosen = Boolean(state) && !state.paused && isTheSong(state, track);
  // The place of the start says only that the song is chosen. It sounds when the place has moved.
  isOnItsWay = isChosen && (Boolean(state.loading) || into <= 0);
  if (!isChosen || isOnItsWay) return null;
  if (freshOnly && into > FRESH_MS) return null;
  const asked = performance.now() - into;
  // The first answer after a start: the sound comes a moment later than the player says.
  if (freshOnly && guessedAt === null && into < AT_THE_START_MS) guessedAt = asked + SOUND_AFTER_MS;
  const latest = freshOnly ? SOUND_LATEST_MS : NEAR_MS;
  const near = (start: number | null) => (start !== null && start - asked > -NEAR_MS && start - asked < latest ? start : null);
  // The song waits for the network, or she stops it: the reports are forgotten until a new one comes. This clock
  // then goes on from the last start that it followed. Its own answer is no place to go back to: at a start it is
  // early by up to a second, and the film jumped ahead by that much, and back with the next report (found in
  // review, 31 Dec 2026).
  let followed: number | null = null;
  return () => {
    followed = near(reportedAt) ?? near(guessedAt) ?? followed;
    return performance.now() - (followed ?? asked);
  };
}

/**
 * Waits for the player's first true report about this start of the song, at most this long. False: none came.
 *
 * The player says "the song runs" before the sound comes: 0.3 to 0.9 s before, in five starts on the evening of
 * 30 Dec 2026 (0.14 to 0.33 s the night before). So the clock of `startNewYearSong` begins as a guess. A film that
 * started on it was up to 0.7 s ahead of the song, and had to glide or jump in its first seconds. The first true
 * report comes about a second into the song. From then on the clock is right.
 */
export async function trueNewYearSong(longestMs: number): Promise<boolean> {
  const until = Date.now() + longestMs;
  while (reportedAt === null && endReports && Date.now() < until) await wait(40);
  return reportedAt !== null;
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
  endReports?.();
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
    hasAsked = true;
    guessedAt = null;
    // Each start can be taken back until it sounds, also the second one: her show may close while it is on its way.
    // And each one looks for the song in her list anew: when Spotify brings back the song from before, the app can
    // move her place in the list, or drop the list (found in review, 2 Jan 2027).
    let start = new AbortController();
    let ticket = 0;
    const songBefore = useSpotifyPlayerStore.getState().currentTrack;
    const send = (positionMs: number) => {
      settle();
      const request = new AbortController();
      start = request;
      takeBack = () => {
        settle();
        request.abort();
      };
      giveUp = setTimeout(() => takeBack?.(), GIVE_UP_MS);
      const index = putNext(track);
      const automatic = { positionMs, signal: request.signal };
      void (index === null ? playTrackGlobal(track.uri, undefined, track, automatic) : playQueueItemGlobal(index, automatic)).catch(() => {});
      ticket = getNewestTicket();
    };
    // Not for a show that was closed meanwhile, for a newer start, or after a press that started another song.
    listenToPlayer(track, { songBefore, isOurs: () => !isOvertaken() && isNewestPlay(ticket), startAgain: send });
    send(songFromMs());
    const until = Date.now() + WAIT_MS;
    isOnItsWay = false;
    while ((Date.now() < until || (isOnItsWay && Date.now() < until + LOADING_WAIT_MS)) && !start.signal.aborted) {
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
