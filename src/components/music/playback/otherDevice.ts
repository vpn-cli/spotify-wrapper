/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { create } from 'zustand';
import { askWithLogin } from '@/lib/askWithLogin';
import { isSpotifyLocked, setClientSpotifyLock } from '@/store/spotifyLockStore';
import { useSpotifyPlayerStore, type RepeatMode } from '@/store/spotifyStore';
import { getLiveQueue } from './liveQueue';
import { getSharedPositionMs, isSharedClockPaused, updateSharedPlaybackState } from './playbackClock';
import { shouldIgnoreIncomingTrack, showTappedSong } from './playbackHelpers';
import { getNewestTicket, isPlayRequestRunning, isSameSong, lastPlayRequestEnd, locateInQueue } from './queueOrder';

/**
 * Spotify plays on one device at a time. When that is not this page (the Spotify app, a speaker, punkrose on
 * another phone), Spotify's web player is silent about it: it says "nothing" once, or no word at all. So the
 * page asks Spotify itself what plays, shows that song, and sends Pause, Next and a seek to that device.
 *
 * It asks when the page opens or comes back, when the web player says that it lost the song, and from time to
 * time while the page is on screen. It never asks while the sound comes from this page.
 */

export interface OtherDevice {
  id: string | null;
  name: string;
  /** It played while this page was open, so Play goes back to it. Without that, Play starts the sound here. */
  hasPlayed: boolean;
}

/** The device that has the song when it is not this page. */
export const useOtherDevice = create<{ device: OtherDevice | null }>(() => ({ device: null }));

export interface FollowedSong {
  track: any;
  positionMs: number;
  durationMs: number;
  isPaused: boolean;
  isNewSong: boolean;
}

/** While a song plays there. Its end has its own look, so this only has to find skips and pauses. */
const PLAYING_MS = 10_000;
/** While nothing plays anywhere. The last wait repeats: a page that stays open all day must not ask all day. */
const IDLE_MS = [30_000, 60_000, 120_000, 300_000];
const AFTER_END_MS = 700;
const TIMEOUT_MS = 10_000;
/** After a press Spotify still tells the old state for a moment. */
const SETTLE_MS = 900;
const AFTER_PRESS_MS = [1_000, 1_500, 2_500];
/** The web player tells about its sound twice a second. */
const SOUND_FRESH_MS = 1_500;
/** After a reload Spotify still names the page from before it, for some seconds. */
const OLD_PAGE_MS = 20_000;
const OWN_DEVICE_KEY = 'kawaii_own_device';
/**
 * For this long after a song was started here, Spotify can still say "nothing plays anywhere": its answer is older
 * than the song. The player's own report about the song comes about a second after the start.
 */
const AFTER_START_MS = 3_000;
/** A smaller difference is the network, not a seek. A correction would only make the bar jump. */
const DRIFT_MS = 1_500;

let isFollowing = false;
let isOwnActive = false;
let isOwnLost = false;
let ownPlayingAt = -Infinity;
let ownSoundAt = -Infinity;
let oldOwnDevice: string | null = null;
let startedAt = 0;
let newestLook = 0;
let settledAt = 0;
let idleRound = 0;
let looksAfterPress: number[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let whenNothingPlays: (() => void) | undefined;
const listeners = new Set<(song: FollowedSong) => void>();

export function subscribeToFollowedSong(listener: (song: FollowedSong) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** `null`: nothing plays anywhere. `undefined`: no answer. */
async function askSpotify(): Promise<any | null | undefined> {
  if (isSpotifyLocked()) return undefined;
  try {
    const answer = await askWithLogin(() =>
      fetch('/api/spotify/proxy/me/player?additional_types=track,episode', {
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    );
    if (answer.status === 204) return null;
    if (answer.ok) return await answer.json();
    if (answer.status === 429) {
      const { source, retryAfter } = await answer.json();
      if (source !== 'local-limiter') setClientSpotifyLock(Number(retryAfter) || 60);
    }
  } catch {
    // No network, or no answer in time.
  }
  return undefined;
}

/** An episode has a show in place of artists and an album. */
function asTrack(item: any): any | null {
  if (!item?.uri || !item.name) return null;
  if (!item.show) return item;
  return { ...item, artists: [{ name: item.show.name }], album: { name: item.show.name, images: item.images ?? item.show.images } };
}

const isComplete = (track: any) => Boolean(track?.name && track.artists?.length && track.album?.images?.length);

function show(playback: any, askedAt: number): void {
  const track = asTrack(playback.item);
  // An advert has no song. A tapped song that is still on its way stays on screen.
  if (!track || shouldIgnoreIncomingTrack(track)) return;

  const { id = null, name = '' } = playback.device ?? {};
  const isPaused = !playback.is_playing;
  const before = useOtherDevice.getState().device;
  const hasPlayed = !isPaused || Boolean(before?.hasPlayed && before.id === id);
  if (!before || before.id !== id || before.name !== name || before.hasPlayed !== hasPlayed) {
    useOtherDevice.setState({ device: { id, name, hasPlayed } });
  }

  const store = useSpotifyPlayerStore.getState();
  const durationMs = track.duration_ms ?? 0;
  const isNewSong = store.currentTrack?.uri !== track.uri;
  // The answer took this long, and half of that was the way back.
  const positionMs = (playback.progress_ms ?? 0) + (isPaused ? 0 : (Date.now() - askedAt) / 2);

  const changes: Partial<typeof store> = { isPaused, duration: durationMs };
  if (isNewSong || !isComplete(store.currentTrack)) changes.currentTrack = track;
  if (typeof playback.shuffle_state === 'boolean') changes.isShuffle = playback.shuffle_state;
  if (['off', 'context', 'track'].includes(playback.repeat_state)) changes.repeatMode = playback.repeat_state as RepeatMode;
  if (store.queue.length > 0) {
    const index = locateInQueue(store.queue, track, store.queueIndex);
    if (index === -1) store.clearQueue(); // Spotify's own list comes next there, not the list of this page.
    else changes.queueIndex = index;
  }
  const isJump =
    isNewSong || !before || isSharedClockPaused() !== isPaused || Math.abs(getSharedPositionMs() - positionMs) > DRIFT_MS;
  if (isJump) updateSharedPlaybackState(positionMs, isPaused, durationMs);
  const isNews = (Object.keys(changes) as (keyof typeof changes)[]).some((key) => changes[key] !== store[key]);
  if (isNews) useSpotifyPlayerStore.setState(changes);
  if (isNews || isJump || !before) {
    listeners.forEach((listener) => listener({ track, positionMs, durationMs, isPaused, isNewSong }));
  }
}

function showPaused(): void {
  updateSharedPlaybackState(getSharedPositionMs(), true);
  if (!useSpotifyPlayerStore.getState().isPaused) useSpotifyPlayerStore.setState({ isPaused: true });
}

/** True for the page itself, and for the page from before a reload. */
function isThisPage(deviceId: string | null | undefined): boolean {
  if (!deviceId) return false;
  if (deviceId === useSpotifyPlayerStore.getState().deviceId) return true;
  return deviceId === oldOwnDevice && Date.now() - startedAt < OLD_PAGE_MS;
}

function planNextLook(): void {
  clearTimeout(timer);
  if (!isFollowing || document.hidden) return; // The return to the page looks again.
  let wait = looksAfterPress.shift();
  if (wait === undefined && useOtherDevice.getState().device && !useSpotifyPlayerStore.getState().isPaused) {
    const { duration } = useSpotifyPlayerStore.getState();
    const left = duration > 0 ? duration - getSharedPositionMs() + AFTER_END_MS : PLAYING_MS;
    wait = Math.max(AFTER_END_MS, Math.min(PLAYING_MS, left));
    idleRound = 0;
  }
  if (wait === undefined) {
    if (isOwnActive && !useOtherDevice.getState().device) return; // The web player reports each change.
    wait = IDLE_MS[Math.min(idleRound++, IDLE_MS.length - 1)];
  }
  timer = setTimeout(() => {
    if (!document.hidden) void lookAtSpotify();
  }, wait);
}

/** Asks Spotify what plays, and shows it when it plays somewhere else. */
export async function lookAtSpotify(): Promise<void> {
  if (!isFollowing) return;
  clearTimeout(timer);
  newestLook += 1;
  const look = newestLook;
  const askedAt = Date.now();
  const pressAtAsk = getNewestTicket();
  const playback = await askSpotify();
  if (look !== newestLook || !isFollowing) return;

  // A song was started here while the answer was on its way, or just before it: the answer does not know that
  // song. "Nothing plays anywhere" would then make this page Spotify's device once more, and that move stops the
  // song a second after its start (measured on 31 Dec 2026: the page came to the front, she tapped, the song of
  // her dance began and stood still 1 s later, and the dance ran without its song).
  // In the first seconds after a start only "nothing" is in doubt. An answer that names another device is news: the
  // music has moved there.
  const isOlderThanPress = getNewestTicket() !== pressAtAsk;
  const isInDoubt = isOlderThanPress || (playback === null && Date.now() - lastPlayRequestEnd() < AFTER_START_MS);
  // The start may have failed: one more look when its first seconds are over. A report of the own player ends that wait.
  if (isInDoubt && !isOwnActive && looksAfterPress.length === 0) looksAfterPress = [AFTER_START_MS];
  const isOutdated =
    askedAt < settledAt || ownPlayingAt >= askedAt || Date.now() - ownSoundAt < SOUND_FRESH_MS || isPlayRequestRunning() || isInDoubt;
  if (!isOutdated && playback !== undefined) {
    if (playback?.item && !isThisPage(playback.device?.id)) {
      show(playback, askedAt);
    } else if (!playback) {
      useOtherDevice.setState({ device: null });
      if (!useSpotifyPlayerStore.getState().isPaused) showPaused();
      whenNothingPlays?.();
    } else if (isThisPage(playback.device?.id)) {
      useOtherDevice.setState({ device: null });
    }
  }
  planNextLook();
}

/** The page is on screen again, or the network is back: a new song can play since. */
export function lookAgain(): void {
  idleRound = 0;
  void lookAtSpotify();
}

/** The web player reports a song, so this page is the device that plays. */
export function noteOwnReport(isPaused: boolean): void {
  isOwnActive = true;
  isOwnLost = false;
  if (!isPaused) ownPlayingAt = Date.now();
  looksAfterPress = [];
  clearTimeout(timer);
  if (useOtherDevice.getState().device) useOtherDevice.setState({ device: null });
}

export function noteOwnSound(): void {
  ownSoundAt = Date.now();
}

/** The web player has no song any more: another device took it, or everything stopped. */
export function noteOwnPlayerLost(): void {
  isOwnActive = false;
  isOwnLost = true;
  ownPlayingAt = -Infinity;
  ownSoundAt = -Infinity;
  lookAgain();
}

/** True after the web player lost its song. This page must then not start the next one by itself. */
export function hasOwnPlayerLostSong(): boolean {
  return isOwnLost;
}

export function rememberOwnDevice(deviceId: string): void {
  try {
    localStorage.setItem(OWN_DEVICE_KEY, deviceId);
  } catch {
    // Private mode: a reload can then show the page from before it, for a moment.
  }
}

/** `onNothingPlays` runs when Spotify says that no device has a song, so this page can get ready without a harm. */
export function startFollowing(onNothingPlays?: () => void): () => void {
  isFollowing = true;
  whenNothingPlays = onNothingPlays;
  startedAt = Date.now();
  try {
    oldOwnDevice = localStorage.getItem(OWN_DEVICE_KEY);
  } catch {
    oldOwnDevice = null;
  }
  lookAgain();
  return () => {
    isFollowing = false;
    whenNothingPlays = undefined;
    isOwnActive = false;
    isOwnLost = false;
    ownPlayingAt = -Infinity;
    ownSoundAt = -Infinity;
    settledAt = 0;
    looksAfterPress = [];
    clearTimeout(timer);
    useOtherDevice.setState({ device: null });
  };
}

/** Sends a press to the device that plays. False when that device did not take it. */
async function press(method: 'PUT' | 'POST', path: string, params: Record<string, string> = {}): Promise<boolean> {
  const { device } = useOtherDevice.getState();
  const query = new URLSearchParams({ ...params, ...(device?.id ? { device_id: device.id } : {}) }).toString();
  newestLook += 1; // An answer that is on its way knows nothing of this press.
  clearTimeout(timer);
  let isTaken = false;
  try {
    const answer = await askWithLogin(() =>
      fetch(`/api/spotify/proxy/me/player/${path}${query ? `?${query}` : ''}`, {
        method,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    );
    isTaken = answer.ok;
  } catch {
    // No network, or no answer in time.
  }
  settledAt = isTaken ? Date.now() + SETTLE_MS : 0;
  looksAfterPress = isTaken ? [...AFTER_PRESS_MS] : [0];
  planNextLook();
  return isTaken;
}

/** Pause and Play, shown at once. A press that is not taken shows the truth again with the next look. */
export async function setOtherPaused(isPaused: boolean): Promise<boolean> {
  updateSharedPlaybackState(getSharedPositionMs(), isPaused);
  useSpotifyPlayerStore.setState({ isPaused });
  const isTaken = await press('PUT', isPaused ? 'pause' : 'play');
  if (!isTaken) {
    updateSharedPlaybackState(getSharedPositionMs(), !isPaused);
    useSpotifyPlayerStore.setState({ isPaused: !isPaused });
  }
  return isTaken;
}

export async function skipOnOther(direction: 'next' | 'previous'): Promise<boolean> {
  const { currentTrack } = useSpotifyPlayerStore.getState();
  const next = direction === 'next' ? getLiveQueue()[0] : null;
  const goBack = next?.name && !isSameSong(next, currentTrack) ? showTappedSong(next) : null;
  const isTaken = await press('POST', direction);
  if (!isTaken) goBack?.();
  return isTaken;
}

export async function seekOnOther(positionMs: number): Promise<boolean> {
  return press('PUT', 'seek', { position_ms: String(Math.max(0, Math.round(positionMs))) });
}
