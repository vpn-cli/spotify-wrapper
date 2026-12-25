import React from 'react';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import {
  isNewestPlay,
  isPlayRequestRunning,
  lastPlayRequestEnd,
  noteSentPart,
  runPlayRequest,
  takePlayTicket,
} from './queueOrder';
import { getSharedPositionMs, updateSharedPlaybackState } from './playbackClock';

export interface UsePlaybackActionsOptions {
  selectedDevice?: string;
  setRecoveryError: (error: string | null) => void;
  birthdayMixTracks?: any[];
  likedTracks?: any[];
  recentTracks?: any[];
  effectiveQueue?: any[];
}

export interface UsePlaybackActionsReturn {
  /** With `list`, the songs after this one in the list play next. Without it, similar songs do. */
  playTrack: (uri: string, contextUri?: any, trackObj?: any, list?: any[]) => Promise<void>;
  /** `listName` names a list that is still loading, so that `extendQueue` can add the rest of it. */
  playTracks: (uris: string[], tracksList?: any[], offsetPosition?: number, listName?: string) => Promise<void>;
  playPlaylist: (uri: string, playlistTracks?: any[]) => Promise<void>;
  playContextTrack: (contextUri: string, trackUri: string, tracksList?: any[]) => Promise<void>;
  playQueueItem: (index: number) => Promise<void>;
  togglePlay: () => Promise<void>;
  nextTrack: () => void;
  prevTrack: () => void;
  toggleShuffle: () => Promise<void>;
  toggleRepeat: () => Promise<void>;
  /** Saves the playing song, or removes it. The star shows it at once; a refusal gives a message. */
  toggleSaveTrack: (save: boolean) => Promise<void>;
  handleAddToQueue: (trackOrUri: any, contextUri?: any) => Promise<void>;
  userPausedRef: React.RefObject<boolean>;
}

export const isValidContextUri = (uri: unknown): uri is string => {
  return (
    typeof uri === 'string' &&
    (uri.startsWith('spotify:playlist:') ||
      uri.startsWith('spotify:album:') ||
      uri.startsWith('spotify:artist:') ||
      uri.startsWith('spotify:show:'))
  );
};

export function openInSpotify(uri?: string): void {
  if (!uri) return;
  const parts = uri.split(':');
  if (parts.length === 3) {
    window.open(`https://open.spotify.com/${parts[1]}/${parts[2]}`, '_blank');
  }
}

export const sfx = {
  select: () => { },
  hover: () => { },
  pop: () => { },
  move: () => { },
  error: () => { },
};

export function findTrackInSources(
  uri: string,
  sources: {
    birthdayMixTracks?: any[];
    likedTracks?: any[];
    recentTracks?: any[];
  }
): any {
  return (
    sources.birthdayMixTracks?.find((t: any) => t.uri === uri) ||
    sources.likedTracks?.find((t: any) => t.uri === uri) ||
    sources.recentTracks?.find((item: any) => item.track?.uri === uri)?.track
  );
}

export function resolveTrackForPlayback(
  uri: string,
  contextUri: any,
  trackObj: any,
  currentTrack: any,
  sources: {
    birthdayMixTracks?: any[];
    likedTracks?: any[];
    recentTracks?: any[];
  }
): any {
  let track = trackObj;
  if (!track && typeof contextUri === 'object' && contextUri !== null) {
    track = contextUri;
  }
  if (!track && currentTrack?.uri === uri) {
    track = currentTrack;
  }
  if (!track) {
    track = findTrackInSources(uri, sources);
  }
  return track;
}

export async function fetchRelevantTracks(track: any): Promise<any[]> {
  if (!track) return [];
  try {
    const { getRelevantTracks } = await import('@/lib/spotify/player');
    return await getRelevantTracks(track, 10);
  } catch (err) {
    console.warn('Could not fetch relevant tracks:', err);
    return [];
  }
}

export const PLAYBACK_DEBUG = false;

interface PendingPlay {
  trackId: string | null;
  uri: string | null;
  timestamp: number;
  /** The player has reported this song: it plays, whatever happens to the request. */
  isConfirmed?: boolean;
}

/** How long the screen waits for the tapped song: from the tap, and again from Spotify's answer to it. */
const PENDING_MS = 3000;
/** The longest wait, for a request that gets no answer. */
const PENDING_MAX_MS = 12_000;

let pendingPlay: PendingPlay | null = null;
let lastIgnoredTrack: any = null;
let lastIgnoredNextTracks: any[] = [];
let pendingExpiryTimer: NodeJS.Timeout | null = null;

export type DeferredApplyCallback = (deferredTrack: any, nextTracks?: any[]) => void;
let deferredApplyCallback: DeferredApplyCallback | null = null;

export function setDeferredApplyCallback(cb: DeferredApplyCallback | null): () => void {
  deferredApplyCallback = cb;
  return () => {
    if (deferredApplyCallback === cb) {
      deferredApplyCallback = null;
    }
  };
}

export function clearPendingTrackId(): void {
  if (pendingExpiryTimer) {
    clearTimeout(pendingExpiryTimer);
    pendingExpiryTimer = null;
  }
  pendingPlay = null;
  lastIgnoredTrack = null;
  lastIgnoredNextTracks = [];
}

/** How much longer the player's reports about another song do not count. 0 when the wait is over. */
function pendingLeftMs(): number {
  if (!pendingPlay) return 0;
  const age = Date.now() - pendingPlay.timestamp;
  if (isPlayRequestRunning()) return Math.max(0, Math.min(PENDING_MS, PENDING_MAX_MS - age));
  const since = Date.now() - Math.max(pendingPlay.timestamp, lastPlayRequestEnd());
  return Math.max(0, Math.min(PENDING_MS - since, PENDING_MAX_MS + PENDING_MS - age));
}

/** True while the screen shows a tapped song that the player has not reported yet. */
export function isWaitingForTappedSong(): boolean {
  return pendingLeftMs() > 0;
}

export function recordPendingTrackId(trackId?: string | null, uri?: string | null): void {
  if (pendingExpiryTimer) {
    clearTimeout(pendingExpiryTimer);
    pendingExpiryTimer = null;
  }
  lastIgnoredTrack = null;
  lastIgnoredNextTracks = [];

  const resolvedId =
    trackId || (uri?.startsWith('spotify:track:') ? uri.split(':')[2] : null);
  const resolvedUri =
    uri || (resolvedId ? `spotify:track:${resolvedId}` : null);

  if (resolvedId || resolvedUri) {
    pendingPlay = {
      trackId: resolvedId,
      uri: resolvedUri,
      timestamp: Date.now(),
    };

    const endWait = () => {
      pendingExpiryTimer = null;
      if (!pendingPlay) return;
      const left = pendingLeftMs();
      if (left > 0) {
        pendingExpiryTimer = setTimeout(endWait, left);
        return;
      }

      const deferred = lastIgnoredTrack;
      const nextTracks = lastIgnoredNextTracks;
      pendingPlay = null;
      lastIgnoredTrack = null;
      lastIgnoredNextTracks = [];

      if (deferred) {
        const store = useSpotifyPlayerStore.getState();
        const current = store.currentTrack;
        const differs =
          (deferred.id && deferred.id !== current?.id) ||
          (deferred.uri && deferred.uri !== current?.uri) ||
          (!deferred.id && !deferred.uri && deferred !== current);

        if (differs) {
          store.setCurrentTrack(deferred);
          if (store.queue.length > 0) {
            const idx = store.queue.findIndex(
              (item) =>
                (item.track?.id && item.track.id === deferred.id) ||
                (item.track?.uri && item.track.uri === deferred.uri)
            );
            if (idx !== -1 && idx !== store.queueIndex) {
              store.setQueueIndex(idx);
            }
          }
          if (deferredApplyCallback) {
            deferredApplyCallback(deferred, nextTracks);
          }
        }
      }
    };
    pendingExpiryTimer = setTimeout(endWait, PENDING_MS);
  } else {
    pendingPlay = null;
  }
}

/**
 * Shows the tapped song at once: name, cover and length, with the time at 0:00 until it plays. The player
 * still reports the old song for a moment, and those reports do not count then. Gives the way back, for a
 * request that fails: the old song played on, so its time did too. The way back answers false, and changes
 * nothing, when the tapped song plays already: a lost network can lose only the answer to the request.
 */
export function showTappedSong(track: any): () => boolean {
  const store = useSpotifyPlayerStore.getState();
  const { currentTrack, duration, isPaused } = store;
  const positionMs = getSharedPositionMs();
  const tappedAt = Date.now();

  recordPendingTrackId(track.id, track.uri);
  const pending = pendingPlay;
  store.setCurrentTrack(track);
  updateSharedPlaybackState(0, true, track.duration_ms);

  return () => {
    if (pending?.isConfirmed && currentTrack?.uri !== track.uri) return false;
    clearPendingTrackId();
    if (!currentTrack) return true;
    const now = useSpotifyPlayerStore.getState();
    now.setCurrentTrack(currentTrack);
    if (duration > 0) now.setDuration(duration);
    updateSharedPlaybackState(positionMs + (isPaused ? 0 : Date.now() - tappedAt), isPaused, duration);
    return true;
  };
}

export function getPendingTrackId(): string | null {
  if (!pendingPlay) return null;
  if (pendingLeftMs() <= 0) {
    clearPendingTrackId();
    return null;
  }
  return pendingPlay.trackId;
}

export function getLastIgnoredTrack(): any {
  return lastIgnoredTrack;
}

export function shouldIgnoreIncomingTrack(
  incomingTrackOrId?: any,
  linkedFromId?: string | null,
  nextTracks?: any[]
): boolean {
  if (!pendingPlay) return false;
  if (pendingLeftMs() <= 0) {
    clearPendingTrackId();
    return false;
  }

  let incomingId: string | null = null;
  let incomingLinkedFromId: string | null = linkedFromId || null;
  let incomingUri: string | null = null;
  let trackObj: any = null;

  if (incomingTrackOrId && typeof incomingTrackOrId === 'object') {
    trackObj = incomingTrackOrId;
    incomingId =
      trackObj.id ||
      (trackObj.uri?.startsWith('spotify:track:') ? trackObj.uri.split(':')[2] : null);
    incomingLinkedFromId = trackObj.linked_from?.id || linkedFromId || null;
    incomingUri =
      trackObj.uri || (incomingId ? `spotify:track:${incomingId}` : null);
  } else if (typeof incomingTrackOrId === 'string') {
    incomingId = incomingTrackOrId.startsWith('spotify:track:')
      ? incomingTrackOrId.split(':')[2]
      : incomingTrackOrId;
    incomingUri = incomingTrackOrId.startsWith('spotify:track:')
      ? incomingTrackOrId
      : `spotify:track:${incomingTrackOrId}`;
    trackObj = { id: incomingId, uri: incomingUri };
  }

  const matchesId = Boolean(
    (pendingPlay.trackId && incomingId && incomingId === pendingPlay.trackId) ||
    (pendingPlay.trackId && incomingLinkedFromId && incomingLinkedFromId === pendingPlay.trackId)
  );

  const matchesUri = Boolean(
    (pendingPlay.uri && incomingUri && incomingUri === pendingPlay.uri) ||
    (pendingPlay.uri && trackObj?.linked_from?.uri && trackObj.linked_from.uri === pendingPlay.uri)
  );

  if (matchesId || matchesUri) {
    pendingPlay.isConfirmed = true;
    clearPendingTrackId();
    return false;
  }

  if (trackObj) {
    lastIgnoredTrack = trackObj;
    if (nextTracks) {
      lastIgnoredNextTracks = nextTracks;
    }
  }

  return true;
}

export function isQueueItem(item: any): boolean {
  return Boolean(
    item &&
    typeof item === 'object' &&
    typeof item.track === 'object' &&
    item.track !== null
  );
}

export function toQueueItem(item: any, contextUri?: string): { track: any; contextUri?: string } {
  if (isQueueItem(item)) {
    return contextUri && !item.contextUri ? { ...item, contextUri } : item;
  }
  return { track: item, contextUri };
}

export function extractTrack(item: any): any {
  if (isQueueItem(item)) {
    return item.track;
  }
  return item;
}

/**
 * Plays one song that comes without a list, and goes on with songs like it. The song starts first: looking
 * for the others takes one or two searches, and nobody should wait for those.
 */
export async function executeContinuousPlayTrack(
  uri: string,
  track: any,
  targetDevice: string,
  playMutation: any,
  setStoreQueue: (queue: any[]) => void,
  setStoreQueueIndex: (index: number) => void,
  ticket: number = takePlayTicket()
): Promise<void> {
  let goBack = () => {
    clearPendingTrackId();
    return true;
  };
  if (track) goBack = showTappedSong({ ...track, uri: track.uri || uri });
  else recordPendingTrackId(null, uri);

  const requestBody = {
    uris: [uri],
    offset: { position: 0 },
    device_id: targetDevice || undefined,
  };
  if (PLAYBACK_DEBUG) {
    console.debug('[PLAYBACK_DEBUG] executeContinuousPlayTrack:', {
      clickedUri: uri,
      requestBody,
    });
  }
  try {
    await runPlayRequest(() => playMutation.mutateAsync(requestBody), ticket);
  } catch (e) {
    if (!isNewestPlay(ticket)) return;
    if (goBack()) throw e;
  }
  if (!isNewestPlay(ticket)) return;
  noteSentPart([], 0);
  const list = [{ track: track ?? { uri }, contextUri: undefined }];
  setStoreQueue(list);
  setStoreQueueIndex(0);

  const relevant = await fetchRelevantTracks(track);
  const store = useSpotifyPlayerStore.getState();
  // Something else plays by now, or the listener has changed the list: leave it alone.
  if (relevant.length === 0 || !isNewestPlay(ticket) || store.queue !== list) return;
  store.addTracksToQueue(relevant.map((t: any) => ({ track: t, contextUri: undefined })));
}

export function resolveQueueTrack(
  trackOrUri: any,
  contextUri?: any
): { uri: string; track: any } | null {
  const unwrapped = extractTrack(trackOrUri);
  const uri = typeof unwrapped === 'string' ? unwrapped : unwrapped?.uri;
  if (!uri) return null;
  let track = typeof unwrapped === 'object' && unwrapped !== null ? unwrapped : null;
  if (!track && typeof contextUri === 'object' && contextUri !== null) {
    track = contextUri;
  }
  if (!track) {
    track = { uri };
  }
  return { uri, track };
}

export async function executeQueueTrackAddition(
  trackOrUri: any,
  contextUri: any,
  targetDevice: string | null | undefined,
  addToStoreQueue: (track: any, context?: string) => void
): Promise<void> {
  const resolved = resolveQueueTrack(trackOrUri, contextUri);
  if (!resolved) return;

  const validContext = isValidContextUri(contextUri) ? contextUri : undefined;

  try {
    const { addTrackToPlayerQueue } = await import('@/lib/spotify/player');
    await addTrackToPlayerQueue(resolved.uri, targetDevice || undefined);
    addToStoreQueue(resolved.track, validContext);
  } catch (err: any) {
    console.warn('Could not add to Spotify queue:', err);
    try {
      const { notifyRecoveryError } = await import('@/lib/spotifyRecovery');
      const msg = err?.message || 'Could not add to Spotify queue';
      notifyRecoveryError(msg);
      setTimeout(() => {
        notifyRecoveryError(null);
      }, 4000);
    } catch {}
  }
}

export function getNextRepeatMode(
  current: 'off' | 'context' | 'track'
): 'off' | 'context' | 'track' {
  return current === 'off' ? 'context' : current === 'context' ? 'track' : 'off';
}

export function computeNextQueueIndex(
  repeatMode: string,
  listLength: number,
  queueIndex: number
): number | null {
  if (repeatMode === 'track' && listLength > 0 && queueIndex >= 0) {
    return queueIndex;
  }
  if (listLength > 0 && queueIndex < listLength - 1) {
    return queueIndex + 1;
  }
  if (listLength > 0 && repeatMode === 'context') {
    return 0;
  }
  return null;
}

export function computePrevQueueIndex(
  repeatMode: string,
  listLength: number,
  queueIndex: number
): number | null {
  if (repeatMode === 'track' && listLength > 0 && queueIndex >= 0) {
    return queueIndex;
  }
  if (listLength > 0 && queueIndex > 0) {
    return queueIndex - 1;
  }
  if (listLength > 0 && repeatMode === 'context') {
    return listLength - 1;
  }
  return null;
}

/**
 * True after a person (or the sleep timer) paused the music. Without it, a pause in the last seconds of a
 * song looks like the end of that song, and the app would start the next one.
 */
export const pausedByPerson = { current: false };

export function formatTime(ms?: number | null): string {
  if (typeof ms !== 'number' || isNaN(ms)) {
    return '';
  }
  const totalSeconds = Math.floor(ms / 1000);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
