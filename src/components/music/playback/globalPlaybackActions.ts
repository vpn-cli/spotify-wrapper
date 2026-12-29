"use client";

import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { useToastStore } from "@/store/toastStore";
import { haptic } from "@/lib/haptics";
import { proxyFetch } from "@/lib/spotifyClient";
import {
  recoverPlaybackDevice,
  getNeedsRecovery,
  clearNeedsRecovery,
  markNeedsRecovery,
} from "@/lib/spotifyRecovery";
import {
  computeNextQueueIndex,
  computePrevQueueIndex,
  isValidContextUri,
  openInSpotify,
  pausedByPerson,
  sfx,
  showTappedSong,
  PLAYBACK_DEBUG,
} from "./playbackHelpers";
import {
  buildUriRequest,
  getSpotifyShuffle,
  isNewestPlay,
  noteSentPart,
  noteSpotifyShuffle,
  runPlayRequest,
  takePlayTicket,
} from "./queueOrder";
import { noteFault, noteOwnStartLost } from "./keepPlaying";
import { seekSharedClock, updateSharedPlaybackState } from "./playbackClock";
import { seekOnOther, setOtherPaused, skipOnOther, useOtherDevice } from "./otherDevice";

/** The other device did not take the press. The next look at Spotify shows what plays there. */
function sayNotTaken(message: string): void {
  haptic("warning");
  useToastStore.getState().showToast({ message });
}

export async function ensurePlaybackDevice(fallbackUri?: string): Promise<string | null> {
  const store = useSpotifyPlayerStore.getState();
  const activePlayer = store.player;
  if (activePlayer && typeof activePlayer.activateElement === "function") {
    activePlayer.activateElement().catch(() => {});
  }

  if (store.accountTier === "free") {
    openInSpotify(fallbackUri);
    return null;
  }

  if (store.accountTier !== "premium") {
    return null;
  }

  let targetDevice = store.deviceId;

  if (getNeedsRecovery() || !targetDevice) {
    try {
      const reason = getNeedsRecovery()
        ? "ensurePlaybackDevice: needsRecovery"
        : "ensurePlaybackDevice: no device";
      const recoveredId = await recoverPlaybackDevice(reason);
      clearNeedsRecovery();
      targetDevice = recoveredId;
    } catch (err: any) {
      console.warn("[ensurePlaybackDevice] Device recovery error:", err);
      return null;
    }
  }

  return targetDevice || "";
}

/** A start without a person, after a fault: from this place in the song, without a sound and without a message. */
export interface AutomaticStart {
  positionMs: number;
  /** Takes the start back: it is not sent then, or its request ends. A start that was taken back is not a fault. */
  signal?: AbortSignal;
}

const isTakenBack = (automatic?: AutomaticStart): boolean => Boolean(automatic?.signal?.aborted);

/** The song is on screen already, so only its time changes. A new song shows from its start. */
function showStart(track: any, automatic?: AutomaticStart): (() => boolean) | null {
  if (!track) return null;
  if (!automatic || useSpotifyPlayerStore.getState().currentTrack?.uri !== track.uri) return showTappedSong(track);
  updateSharedPlaybackState(automatic.positionMs, true, track.duration_ms);
  return () => true;
}

function sayNotPlayed(automatic?: AutomaticStart): void {
  if (automatic) return;
  haptic("warning");
  useToastStore.getState().showToast({ message: "Couldn't play that song" });
}

export async function playTrackGlobal(
  uri: string,
  contextUri?: string,
  trackObj?: any,
  automatic?: AutomaticStart
): Promise<void> {
  if (!automatic) sfx.select();
  const ticket = takePlayTicket();
  const targetDevice = await ensurePlaybackDevice(uri);
  if (targetDevice === null || !isNewestPlay(ticket) || isTakenBack(automatic)) {
    if (automatic) noteOwnStartLost(ticket);
    return;
  }

  const goBack = showStart(trackObj, automatic);
  try {
    let url = "/me/player/play";
    if (targetDevice) url += `?device_id=${targetDevice}`;
    const body: Record<string, unknown> = {};
    if (contextUri && isValidContextUri(contextUri)) {
      body.context_uri = contextUri;
      body.offset = { uri };
    } else {
      body.uris = [uri];
      body.offset = { position: 0 };
    }
    if (automatic) body.position_ms = Math.round(automatic.positionMs);
    if (PLAYBACK_DEBUG) {
      console.debug("[PLAYBACK_DEBUG] playTrackGlobal request:", {
        clickedUri: uri,
        requestBody: body,
        targetDevice,
      });
    }
    await runPlayRequest(() =>
      proxyFetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: automatic?.signal,
      }),
      ticket
    );
  } catch (e: any) {
    if (!isNewestPlay(ticket)) return;
    if (automatic) noteOwnStartLost(ticket);
    if (!isTakenBack(automatic)) console.error("[playTrackGlobal] Error playing track:", e);
    if (goBack && !goBack()) return;
    if (isTakenBack(automatic)) return;
    noteFault();
    sayNotPlayed(automatic);
  }
}

let shuffleRequest: boolean | null = null;

/** Sets Spotify's own shuffle. The app shuffles its lists itself, so this is off while a list of the app plays. */
export async function setSpotifyShuffle(on: boolean): Promise<void> {
  const { deviceId } = useSpotifyPlayerStore.getState();
  const device = deviceId ? `&device_id=${encodeURIComponent(deviceId)}` : "";
  const before = getSpotifyShuffle();
  if (shuffleRequest === on) return;
  shuffleRequest = on;
  noteSpotifyShuffle(on);
  try {
    await proxyFetch(`/me/player/shuffle?state=${on}${device}`, { method: "PUT" });
  } catch (e) {
    // Still wrong at Spotify: the app then starts each next song itself (see spotifyWouldStray).
    noteSpotifyShuffle(before);
    console.warn("[setSpotifyShuffle] Could not change shuffle at Spotify:", e);
  } finally {
    shuffleRequest = null;
  }
}

export async function playQueueItemGlobal(index: number, automatic?: AutomaticStart): Promise<void> {
  const store = useSpotifyPlayerStore.getState();
  const queue = store.queue;
  if (index < 0 || index >= queue.length) return;
  const item = queue[index];
  if (!item) return;

  if (!automatic) sfx.select();
  const ticket = takePlayTicket();
  const targetDevice = await ensurePlaybackDevice(item.track?.uri);
  if (targetDevice === null || !isNewestPlay(ticket) || isTakenBack(automatic)) {
    if (automatic) noteOwnStartLost(ticket);
    return;
  }

  const before = { queueIndex: store.queueIndex, orderChanged: store.orderChanged };
  store.setQueueIndex(index);
  const goBack = showStart(item.track, automatic);

  // A playlist or album that plays in its own order goes to Spotify by name: it then has no length limit.
  // Every other list goes as songs, in the order that the app shows.
  const contextUri = store.queueContextUri;
  const useContext = isValidContextUri(contextUri) && item.contextUri === contextUri && !store.orderChanged;
  const list = buildUriRequest(queue, index);
  const body = {
    ...(useContext ? { context_uri: contextUri, offset: { uri: item.track?.uri } } : list),
    ...(automatic ? { position_ms: Math.round(automatic.positionMs) } : {}),
  };
  if (!useContext && list.uris.length === 0) return;

  let url = "/me/player/play";
  if (targetDevice) url += `?device_id=${targetDevice}`;
  if (PLAYBACK_DEBUG) {
    console.debug("[PLAYBACK_DEBUG] playQueueItemGlobal request:", body);
  }

  store.setOrderChanged(false);
  try {
    await runPlayRequest(() =>
      proxyFetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: automatic?.signal,
      }),
      ticket
    );
    if (isNewestPlay(ticket)) noteSentPart(useContext ? [] : queue, index);
  } catch (e: any) {
    if (!isTakenBack(automatic)) console.error("[playQueueItemGlobal] Error playing track:", e);
    if (!isNewestPlay(ticket)) return;
    if (automatic) noteOwnStartLost(ticket);
    if (goBack && !goBack()) {
      noteSentPart(useContext ? [] : queue, index);
      return;
    }
    // The old song goes on, and it is on screen again.
    const now = useSpotifyPlayerStore.getState();
    if (now.queue === queue && now.queueIndex === index) now.setQueueIndex(before.queueIndex);
    if (before.orderChanged) now.setOrderChanged(true);
    if (isTakenBack(automatic)) return;
    noteFault();
    sayNotPlayed(automatic);
  }
}

async function hasSdkLoadedTrack(activePlayer: any): Promise<boolean> {
  if (!activePlayer) return false;
  if (typeof activePlayer.getCurrentState !== "function") return true;
  try {
    const state = await activePlayer.getCurrentState();
    return Boolean(state?.track_window?.current_track);
  } catch {
    return false;
  }
}

/** Starts the current song when Spotify holds nothing, for example after a refresh. The queue goes along. */
async function startCurrentTrack(): Promise<void> {
  const { currentTrack, queue, queueIndex } = useSpotifyPlayerStore.getState();
  if (!currentTrack?.uri) return;
  if (queue[queueIndex]?.track?.uri === currentTrack.uri) {
    await playQueueItemGlobal(queueIndex);
  } else {
    await playTrackGlobal(currentTrack.uri, undefined, currentTrack);
  }
}

export async function togglePlayGlobal(): Promise<void> {
  sfx.select();
  const store = useSpotifyPlayerStore.getState();
  const currentTrack = store.currentTrack;
  const { device: other } = useOtherDevice.getState();
  if (other && !store.isPaused) {
    if (!(await setOtherPaused(true))) sayNotTaken("Couldn't pause the song");
    return;
  }
  if (other) {
    // Now, inside the tap: a phone lets this page make sound later only then.
    void store.player?.activateElement?.()?.catch?.(() => {});
    if (other.hasPlayed && (await setOtherPaused(false))) return;
    markNeedsRecovery(); // Brings the song here first, at the same place. Then the player below has it.
  }
  const targetDevice = await ensurePlaybackDevice(currentTrack?.uri);
  if (targetDevice === null) return;

  const activePlayer = store.player;
  if (!activePlayer) {
    await startCurrentTrack();
    return;
  }

  try {
    const state = await activePlayer.getCurrentState?.();
    if (!state || !state.track_window?.current_track) {
      await startCurrentTrack();
    } else {
      pausedByPerson.current = !state.paused;
      await activePlayer.togglePlay();
    }
  } catch (e: any) {
    console.warn("[togglePlayGlobal] State exception:", e);
    await startCurrentTrack();
  }
}

/** Pauses the music without a sound, for the sleep timer. */
export async function pauseGlobal(): Promise<void> {
  if (useOtherDevice.getState().device) {
    await setOtherPaused(true);
    return;
  }
  pausedByPerson.current = true;
  await useSpotifyPlayerStore.getState().player?.pause?.();
}

async function skipThere(direction: "next" | "previous"): Promise<void> {
  sfx.select();
  if (!(await skipOnOther(direction))) sayNotTaken("Couldn't change the song");
}

export function nextTrackGlobal(): void {
  if (useOtherDevice.getState().device) return void skipThere("next");
  const store = useSpotifyPlayerStore.getState();
  const activePlayer = store.player;
  if (!activePlayer) return;
  sfx.select();

  const { queue, queueIndex, repeatMode } = store;
  const nextIdx = computeNextQueueIndex(repeatMode, queue.length, queueIndex);
  if (nextIdx !== null) {
    playQueueItemGlobal(nextIdx).catch((err) => {
      console.warn("[nextTrackGlobal] playQueueItem error:", err);
    });
  } else {
    void hasSdkLoadedTrack(activePlayer).then((loaded) => {
      if (loaded) {
        activePlayer.nextTrack?.().catch?.(() => {});
      }
    });
  }
}

export function prevTrackGlobal(): void {
  if (useOtherDevice.getState().device) return void skipThere("previous");
  const store = useSpotifyPlayerStore.getState();
  const activePlayer = store.player;
  if (!activePlayer) return;
  sfx.select();

  const { queue, queueIndex, repeatMode } = store;
  const prevIdx = computePrevQueueIndex(repeatMode, queue.length, queueIndex);
  if (prevIdx !== null) {
    playQueueItemGlobal(prevIdx).catch((err) => {
      console.warn("[prevTrackGlobal] playQueueItem error:", err);
    });
  } else {
    void hasSdkLoadedTrack(activePlayer).then((loaded) => {
      if (loaded) {
        activePlayer.previousTrack?.().catch?.(() => {});
      }
    });
  }
}

export function seekGlobal(positionMs: number): void {
  if (useOtherDevice.getState().device) {
    seekSharedClock(positionMs);
    void seekOnOther(positionMs);
    return;
  }
  const player = useSpotifyPlayerStore.getState().player;
  if (player && typeof player.seek === "function") {
    void hasSdkLoadedTrack(player).then((loaded) => {
      if (loaded) {
        player.seek(positionMs).catch?.(() => {});
      }
    });
  }
  seekSharedClock(positionMs);
}
