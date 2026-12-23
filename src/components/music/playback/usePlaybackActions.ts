import React, { useCallback, useEffect, useRef } from 'react';
import { useSpotifyPlayer } from '@/providers/SpotifyPlayerProvider';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useToastStore } from '@/store/toastStore';
import {
  useSpotifyMutations,
  useSpotifySession,
  usePlayerQueue,
  useTrackSavedStatus,
} from '@/hooks/useSpotify';
import { recoverPlaybackDevice } from '@/lib/spotifyRecovery';
import {
  UsePlaybackActionsOptions,
  UsePlaybackActionsReturn,
  isValidContextUri,
  openInSpotify,
  sfx,
  PLAYBACK_DEBUG,
  resolveTrackForPlayback,
  toQueueItem,
  extractTrack,
  executeContinuousPlayTrack,
  recordPendingTrackId,
  clearPendingTrackId,
  pausedByPerson,
  getNextRepeatMode,
} from './playbackHelpers';
import {
  togglePlayGlobal,
  nextTrackGlobal,
  prevTrackGlobal,
  playQueueItemGlobal,
  setSpotifyShuffle,
} from './globalPlaybackActions';
import {
  buildUriRequest,
  getSpotifyShuffle,
  noteSentPart,
  noteSpotifyShuffle,
  planQueue,
  runPlayRequest,
} from './queueOrder';

export function usePlaybackActions({
  selectedDevice,
  setRecoveryError,
  birthdayMixTracks,
  likedTracks,
  recentTracks,
  isSaved: propIsSaved,
  effectiveQueue: propEffectiveQueue,
}: UsePlaybackActionsOptions): UsePlaybackActionsReturn {
  const { data: sessionData } = useSpotifySession();
  const token = sessionData?.accessToken || null;

  const {
    player: providerPlayer,
    deviceIdRef,
    needsRecoveryRef,
  } = useSpotifyPlayer();

  const storePlayer = useSpotifyPlayerStore((s) => s.player);
  const player = providerPlayer || storePlayer;

  const storeCurrentTrack = useSpotifyPlayerStore((s) => s.currentTrack);
  const { data: queryIsSaved = false } = useTrackSavedStatus(storeCurrentTrack?.id);
  const isSaved = propIsSaved !== undefined ? propIsSaved : queryIsSaved;

  const { data: playerQueueData } = usePlayerQueue({ enabled: false });
  const {
    play,
    toggleSave: toggleSaveMutation,
    toggleShuffle: toggleShuffleMutation,
    toggleRepeat: toggleRepeatMutation,
  } = useSpotifyMutations();

  const userPausedRef = pausedByPerson;

  const optionsRef = useRef({
    selectedDevice,
    setRecoveryError,
    birthdayMixTracks,
    likedTracks,
    recentTracks,
    isSaved,
    effectiveQueue: propEffectiveQueue,
  });

  const providerRef = useRef({ player, deviceIdRef, needsRecoveryRef });
  const playerQueueDataRef = useRef(playerQueueData);
  const tokenRef = useRef(token);

  const mutationsRef = useRef({
    play,
    toggleSave: toggleSaveMutation,
    toggleShuffle: toggleShuffleMutation,
    toggleRepeat: toggleRepeatMutation,
  });

  const playTrackRef = useRef<(uri: string, contextUri?: any, trackObj?: any, list?: any[]) => Promise<void>>(() => Promise.resolve());
  const playContextTrackRef = useRef<(contextUri: string, trackUri: string) => Promise<void>>(() => Promise.resolve());
  const playQueueItemRef = useRef<(index: number) => Promise<void>>(() => Promise.resolve());

  const getEffectiveQueue = useCallback((): any[] => {
    const customQueue = optionsRef.current.effectiveQueue;
    if (customQueue && customQueue.length > 0) return customQueue;
    const storeQueue = useSpotifyPlayerStore.getState().queue;
    if (storeQueue && storeQueue.length > 0) return storeQueue;
    const pq = playerQueueDataRef.current?.queue;
    if (pq && pq.length > 0) return pq.map((t: any) => ({ track: t, contextUri: undefined }));
    return [];
  }, []);

  const ensurePlaybackDevice = useCallback(async (fallbackUri?: string): Promise<string | null> => {
    const { player: activePlayer, deviceIdRef: currentDeviceIdRef, needsRecoveryRef: currentNeedsRecoveryRef } = providerRef.current;
    if (activePlayer && typeof activePlayer.activateElement === 'function') {
      activePlayer.activateElement().catch(() => {});
    }

    const { accountTier, deviceId } = useSpotifyPlayerStore.getState();
    if (accountTier === 'free') {
      openInSpotify(fallbackUri);
      return null;
    }
    if (accountTier !== 'premium') {
      return null;
    }

    userPausedRef.current = false;
    let targetDevice = optionsRef.current.selectedDevice || currentDeviceIdRef.current || deviceId;

    if (currentNeedsRecoveryRef.current || (!targetDevice && accountTier === 'premium')) {
      try {
        const reason = currentNeedsRecoveryRef.current
          ? "ensurePlaybackDevice: needsRecovery"
          : "ensurePlaybackDevice: no device";
        const recoveredId = await recoverPlaybackDevice(reason);
        currentNeedsRecoveryRef.current = false;
        targetDevice = optionsRef.current.selectedDevice || recoveredId;
      } catch (err: any) {
        optionsRef.current.setRecoveryError(err.message || 'Error reconnecting to Spotify device');
        return null;
      }
    }

    return targetDevice || '';
  }, []);

  /**
   * Starts a list. The queue in the app and the request to Spotify come from the same plan, so the order on
   * screen is the order that plays. A playlist or album in its own order goes to Spotify by name; every other
   * list, and every shuffled one, goes as songs.
   */
  const startList = useCallback(async (list: {
    tracks: any[];
    startIndex: number | null;
    targetDevice: string;
    contextUri?: string;
  }) => {
    const { tracks, startIndex, targetDevice, contextUri } = list;
    const { isShuffle } = useSpotifyPlayerStore.getState();
    const plan = planQueue(tracks.map((t) => toQueueItem(t, contextUri)), startIndex, isShuffle);
    const inOwnOrder = isValidContextUri(contextUri) && !isShuffle;
    const requestBody = {
      ...(inOwnOrder
        ? {
            context_uri: contextUri,
            offset: startIndex === null ? undefined : { uri: plan.queue[plan.index]?.track?.uri },
          }
        : buildUriRequest(plan.queue, plan.index)),
      device_id: targetDevice || undefined,
    };
    if (PLAYBACK_DEBUG) {
      console.debug('[PLAYBACK_DEBUG] startList request:', requestBody);
    }
    const first = extractTrack(plan.queue[plan.index]);
    // A tapped song shows at once, not after Spotify's answer. The old song can still report until then.
    if (startIndex !== null && first?.name) {
      recordPendingTrackId(first.id, first.uri);
      useSpotifyPlayerStore.getState().setCurrentTrack(first);
    }
    try {
      await runPlayRequest(() => mutationsRef.current.play.mutateAsync(requestBody));
    } catch (e) {
      // The player's next report then says what really plays.
      clearPendingTrackId();
      throw e;
    }
    noteSentPart(inOwnOrder ? [] : plan.queue, plan.index);

    const store = useSpotifyPlayerStore.getState();
    store.startQueue({
      queue: plan.queue,
      index: plan.index,
      contextUri: isShuffle ? null : contextUri,
      original: plan.original,
    });
    // The app has put the list in order itself. Spotify's shuffle can still be on from an earlier visit.
    if (store.isShuffle !== isShuffle) store.setIsShuffle(isShuffle);
    if (getSpotifyShuffle()) void setSpotifyShuffle(false);
    if (first?.name) store.setCurrentTrack(first);
  }, []);

  /** Starts a playlist or album whose songs the app does not know. Spotify then decides the order. */
  const startContext = useCallback(async (contextUri: string, targetDevice: string, trackUri?: string) => {
    await runPlayRequest(() =>
      mutationsRef.current.play.mutateAsync({
        context_uri: contextUri,
        offset: trackUri ? { uri: trackUri } : undefined,
        device_id: targetDevice || undefined,
      })
    );
    const { clearQueue, isShuffle } = useSpotifyPlayerStore.getState();
    clearQueue();
    if (isShuffle !== Boolean(getSpotifyShuffle())) await setSpotifyShuffle(isShuffle);
  }, []);

  const playContextTrack = useCallback(async (contextUri: string, trackUri: string, tracksList?: any[]) => {
    if (!isValidContextUri(contextUri)) {
      await playTrackRef.current(trackUri);
      return;
    }
    if (!tokenRef.current) return;
    sfx.select();

    const targetDevice = await ensurePlaybackDevice(trackUri);
    if (targetDevice === null) return;

    try {
      const clickedIdx = (tracksList ?? []).findIndex((t: any) => (extractTrack(t)?.uri || t?.uri) === trackUri);
      if (tracksList && clickedIdx >= 0) {
        await startList({ tracks: tracksList, startIndex: clickedIdx, targetDevice, contextUri });
      } else {
        await startContext(contextUri, targetDevice, trackUri);
      }
    } catch (e: any) {
      console.error(`[${new Date().toISOString()}] [Play Context Track Error]`, e);
      optionsRef.current.setRecoveryError(e.message || 'Error playing track in context');
    }
  }, [ensurePlaybackDevice, startList, startContext]);

  const playTrack = useCallback(async (uri: string, contextUri?: any, trackObj?: any, list?: any[]) => {
    if (!tokenRef.current) return;
    sfx.select();

    if (PLAYBACK_DEBUG) {
      console.debug('[PLAYBACK_DEBUG] playTrack clicked:', { uri, contextUri, trackObj });
    }

    const targetDevice = await ensurePlaybackDevice(uri);
    if (targetDevice === null) return;

    try {
      if (isValidContextUri(contextUri)) {
        await playContextTrackRef.current(contextUri, uri);
        return;
      }

      const listIndex = (list ?? []).findIndex((t: any) => extractTrack(t)?.uri === uri);
      if (list && list.length > 1 && listIndex >= 0) {
        await startList({ tracks: list, startIndex: listIndex, targetDevice });
        return;
      }

      const store = useSpotifyPlayerStore.getState();
      const track = resolveTrackForPlayback(uri, contextUri, trackObj, store.currentTrack, {
        birthdayMixTracks: optionsRef.current.birthdayMixTracks,
        likedTracks: optionsRef.current.likedTracks,
        recentTracks: optionsRef.current.recentTracks,
      });

      await executeContinuousPlayTrack(
        uri,
        track,
        targetDevice,
        mutationsRef.current.play,
        store.setQueue,
        store.setQueueIndex
      );
    } catch (e: any) {
      console.error(`[${new Date().toISOString()}] [Play Track Error]`, e);
      optionsRef.current.setRecoveryError(e.message || 'Error playing track');
    }
  }, [ensurePlaybackDevice, startList]);

  const playTracks = useCallback(async (
    uris: string[],
    tracksList?: any[],
    offsetPosition?: number,
    listName?: string
  ) => {
    if (!tokenRef.current || uris.length === 0) return;
    sfx.select();

    const startIndex =
      typeof offsetPosition === 'number' && offsetPosition >= 0 && offsetPosition < uris.length
        ? offsetPosition
        : 0;

    const targetDevice = await ensurePlaybackDevice(uris[startIndex]);
    if (targetDevice === null) return;

    try {
      await startList({
        tracks: tracksList && tracksList.length > 0 ? tracksList : uris.map((uri) => ({ uri })),
        startIndex: typeof offsetPosition === 'number' ? startIndex : null,
        targetDevice,
        contextUri: listName,
      });
    } catch (e: any) {
      console.error(`[${new Date().toISOString()}] [Play Tracks Error]`, e);
      optionsRef.current.setRecoveryError(e.message || 'Error playing tracks');
    }
  }, [ensurePlaybackDevice, startList]);

  const playPlaylist = useCallback(async (uri: string, playlistTracks?: any[]) => {
    if (!tokenRef.current) return;
    sfx.select();

    const targetDevice = await ensurePlaybackDevice(uri);
    if (targetDevice === null) return;

    try {
      if (playlistTracks && playlistTracks.length > 0) {
        await startList({ tracks: playlistTracks, startIndex: null, targetDevice, contextUri: uri });
      } else {
        await startContext(uri, targetDevice);
      }
    } catch (e: any) {
      console.error(`[${new Date().toISOString()}] [Play Playlist Error]`, e);
      optionsRef.current.setRecoveryError(e.message || 'Error playing playlist');
    }
  }, [ensurePlaybackDevice, startList, startContext]);

  const playQueueItem = useCallback(async (index: number) => {
    await playQueueItemGlobal(index);
  }, []);

  const togglePlay = useCallback(async () => {
    await togglePlayGlobal();
  }, []);

  const nextTrack = useCallback(() => {
    nextTrackGlobal();
  }, []);

  const prevTrack = useCallback(() => {
    prevTrackGlobal();
  }, []);

  const toggleShuffle = useCallback(async () => {
    if (!tokenRef.current) return;
    sfx.select();
    const store = useSpotifyPlayerStore.getState();
    const targetDevice = optionsRef.current.selectedDevice || store.deviceId;
    const nextShuffle = !store.isShuffle;
    // A list of the app: the app puts it in a new order, so the queue on screen shows what plays next.
    if (store.queue.length > 0) {
      store.setShuffleOrder(nextShuffle);
      return;
    }
    try {
      await mutationsRef.current.toggleShuffle.mutateAsync({
        state: nextShuffle,
        device_id: targetDevice || undefined,
      });
      noteSpotifyShuffle(nextShuffle);
      store.setIsShuffle(nextShuffle);
    } catch (e: any) {
      console.error('Failed to toggle shuffle:', e);
      useToastStore.getState().showToast({ message: "Couldn't change shuffle" });
    }
  }, []);

  const toggleRepeat = useCallback(async () => {
    if (!tokenRef.current) return;
    sfx.select();
    const store = useSpotifyPlayerStore.getState();
    const targetDevice = optionsRef.current.selectedDevice || store.deviceId;
    const prevMode = store.repeatMode;
    const nextMode = getNextRepeatMode(prevMode);

    store.setRepeatMode(nextMode);

    try {
      await mutationsRef.current.toggleRepeat.mutateAsync({
        state: nextMode,
        device_id: targetDevice || undefined,
      });
    } catch (e: any) {
      console.error('Failed to toggle repeat mode:', e);
      store.setRepeatMode(prevMode);
      useToastStore.getState().showToast({ message: "Couldn't change repeat" });
    }
  }, []);

  const toggleSaveTrack = useCallback(async () => {
    const currentTrack = useSpotifyPlayerStore.getState().currentTrack;
    if (!tokenRef.current || !currentTrack) return;
    sfx.select();
    const wasSaved = optionsRef.current.isSaved;
    try {
      // No message here: the star's own state and the confetti are the feedback (Vipin, 20 Dec 2026).
      await mutationsRef.current.toggleSave.mutateAsync({
        trackId: currentTrack.id,
        isSaved: wasSaved,
      });
    } catch (e: any) {
      console.error('Failed to change Liked Songs:', e);
      useToastStore.getState().showToast({
        message: wasSaved ? "Couldn't remove from Liked Songs" : "Couldn't save to Liked Songs",
      });
    }
  }, []);

  const handleAddToQueue = useCallback(async (trackOrUri: any, contextUri?: any) => {
    const { queueTrackWithUndo } = await import('@/lib/spotify/queueWithUndo');
    queueTrackWithUndo(trackOrUri, contextUri);
  }, []);

  useEffect(() => {
    optionsRef.current = {
      selectedDevice,
      setRecoveryError,
      birthdayMixTracks,
      likedTracks,
      recentTracks,
      isSaved,
      effectiveQueue: propEffectiveQueue,
    };
    providerRef.current = { player, deviceIdRef, needsRecoveryRef };
    playerQueueDataRef.current = playerQueueData;
    tokenRef.current = token;
    mutationsRef.current = {
      play,
      toggleSave: toggleSaveMutation,
      toggleShuffle: toggleShuffleMutation,
      toggleRepeat: toggleRepeatMutation,
    };
    playTrackRef.current = playTrack;
    playContextTrackRef.current = playContextTrack;
    playQueueItemRef.current = playQueueItem;
  });

  return {
    playTrack, playTracks, playPlaylist, playContextTrack, playQueueItem,
    togglePlay, nextTrack, prevTrack, toggleShuffle, toggleRepeat,
    toggleSaveTrack, handleAddToQueue, userPausedRef,
  };
}
