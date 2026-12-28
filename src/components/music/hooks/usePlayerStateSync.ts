/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable react-hooks/refs, react-hooks/purity */
"use client";

import { useEffect, useRef, useCallback, RefObject, MutableRefObject } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSpotifyPlayer } from "@/providers/SpotifyPlayerProvider";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { useSpotifyMutations } from "@/hooks/useSpotify";
import { ProgressBarHandle } from "../now-playing";
import { LyricsViewHandle } from "../lyrics/LyricsView";
import {
  getSharedPositionMs,
  updateSharedPlaybackState,
  seekSharedClock,
  setSharedPaused,
} from "../playback/playbackClock";
import {
  PLAYBACK_DEBUG,
  shouldIgnoreIncomingTrack,
  setDeferredApplyCallback,
} from "../playback/playbackHelpers";
import {
  nextTrackGlobal,
  playQueueItemGlobal,
  playTrackGlobal,
  setSpotifyShuffle,
} from "../playback/globalPlaybackActions";
import { hasHeardTheEnd, isAtEnd, noteFault, setGoOn, type HeardSong } from "../playback/keepPlaying";
import { computeNextQueueIndex } from "../playback/playbackHelpers";
import {
  getSpotifyShuffle,
  isNewestPlay,
  isPlayRequestRunning,
  isSameSong,
  locateInQueue,
  noteSpotifyShuffle,
  runPlayRequest,
  spotifyWouldStray,
  takePlayTicket,
} from "../playback/queueOrder";
import { setLiveQueueReader } from "../playback/liveQueue";
import { hasOwnPlayerLostSong, seekOnOther, subscribeToFollowedSong, useOtherDevice } from "../playback/otherDevice";
import { isUnconfirmedEmpty, type SpotifyQueue } from "../now-playing/useNextSong";
import { getPlayerQueue } from "@/lib/spotify/player";

/**
 * How long before the end of a song the app starts the next one, when Spotify would play a different song.
 * A hidden page gets its timers up to a second late, so it starts earlier.
 */
const TAKEOVER_LEAD_MS = 350;
const TAKEOVER_LEAD_HIDDEN_MS = 1200;

export interface UsePlayerStateSyncOptions {
  progressBarRef: RefObject<ProgressBarHandle | null>;
  lyricsViewRef: RefObject<LyricsViewHandle | null>;
  userPausedRef: MutableRefObject<boolean>;
  selectedDevice?: string;
}

export function usePlayerStateSync({
  progressBarRef,
  lyricsViewRef,
  userPausedRef,
  selectedDevice = "",
}: UsePlayerStateSyncOptions) {
  const queryClient = useQueryClient();
  const {
    player: providerPlayer,
    deviceIdRef,
    latestStateRef,
    subscribe,
  } = useSpotifyPlayer();

  const storePlayer = useSpotifyPlayerStore((s) => s.player);
  const player = providerPlayer || storePlayer;

  const deviceId = useSpotifyPlayerStore((s) => s.deviceId);
  const currentTrack = useSpotifyPlayerStore((s) => s.currentTrack);
  const isPaused = useSpotifyPlayerStore((s) => s.isPaused);

  const setCurrentTrack = useSpotifyPlayerStore((s) => s.setCurrentTrack);
  const setIsPaused = useSpotifyPlayerStore((s) => s.setIsPaused);
  const setIsShuffle = useSpotifyPlayerStore((s) => s.setIsShuffle);
  const setRepeatMode = useSpotifyPlayerStore((s) => s.setRepeatMode);
  const setDuration = useSpotifyPlayerStore((s) => s.setDuration);
  const setQueueIndex = useSpotifyPlayerStore((s) => s.setQueueIndex);
  const setQueue = useSpotifyPlayerStore((s) => s.setQueue);
  const clearQueue = useSpotifyPlayerStore((s) => s.clearQueue);

  const { play } = useSpotifyMutations();

  const lastActiveTrackIdRef = useRef<string | null>(null);
  const isAutoplayingRef = useRef(false);
  const lastActiveTrackUriRef = useRef<string | null>(null);
  const lastAdvancedTrackUriRef = useRef<string | null>(null);
  const hasActuallyPlayedRef = useRef(false);
  const prevPositionRef = useRef(0);
  const queueDebounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const advanceRecoveryTimerRef = useRef<NodeJS.Timeout | null>(null);
  const takeoverTimerRef = useRef<NodeJS.Timeout | null>(null);
  /** The last thing the player said, for the timer that starts the next song. */
  const lastSeenRef = useRef<{ uri: string; duration: number; paused: boolean; hasNext: boolean } | null>(null);
  const lastTrackRef = useRef<any>(null);

  const playerRef = useRef(player);
  playerRef.current = player;

  const getPositionMs = useCallback(() => {
    return getSharedPositionMs();
  }, []);

  const handleSeek = useCallback(
    (targetMs: number) => {
      const activePlayer = playerRef.current;
      if (useOtherDevice.getState().device) {
        void seekOnOther(targetMs);
      } else if (activePlayer && typeof activePlayer.seek === "function") {
        if (typeof activePlayer.getCurrentState === "function") {
          void activePlayer
            .getCurrentState()
            .then((state: any) => {
              if (state?.track_window?.current_track) {
                return activePlayer.seek(targetMs);
              }
            })
            .catch(() => {});
        } else {
          activePlayer.seek(targetMs);
        }
      }
      seekSharedClock(targetMs);
      progressBarRef.current?.showPosition(targetMs);
      lyricsViewRef.current?.resync(targetMs);
    },
    [progressBarRef, lyricsViewRef]
  );

  const handleDragSeek = useCallback((newPos: number) => {
    seekSharedClock(newPos);
  }, []);

  // Sync pause states for our shared accumulator
  useEffect(() => {
    setSharedPaused(isPaused);
  }, [isPaused]);

  // Clean up debounce and recovery timers on unmount
  useEffect(() => {
    return () => {
      if (queueDebounceTimerRef.current) {
        clearTimeout(queueDebounceTimerRef.current);
      }
      if (advanceRecoveryTimerRef.current) {
        clearTimeout(advanceRecoveryTimerRef.current);
      }
      if (takeoverTimerRef.current) {
        clearTimeout(takeoverTimerRef.current);
      }
    };
  }, []);

  // Spotify's own list, for the screens and for an added song when the app has no list
  useEffect(() => {
    return setLiveQueueReader(
      () => queryClient.getQueryData<{ queue?: any[] }>(['spotify', 'playerQueue'])?.queue ?? []
    );
  }, [queryClient]);

  const refreshLiveQueueSoon = useCallback(() => {
    if (queueDebounceTimerRef.current) {
      clearTimeout(queueDebounceTimerRef.current);
    }
    queueDebounceTimerRef.current = setTimeout(async () => {
      // The screens show the app's own list then, so Spotify's list is of no use.
      if (useSpotifyPlayerStore.getState().queue.length > 0) return;
      let freshQueue: SpotifyQueue | null | undefined;
      try {
        freshQueue = await getPlayerQueue(true);
      } catch (e) {
        console.error('Debounced queue refresh error:', e);
      }
      if (freshQueue) {
        queryClient.setQueryData(['spotify', 'playerQueue'], freshQueue);
      } else if (isUnconfirmedEmpty(queryClient.getQueryData<SpotifyQueue | null>(['spotify', 'playerQueue']))) {
        // Nobody knows what comes next. Do not wait for it any longer.
        queryClient.setQueryData(['spotify', 'playerQueue'], null);
      }
    }, 1500);
  }, [queryClient]);

  // The song plays on another device: show it here, and start nothing here when it ends.
  useEffect(() => {
    return subscribeToFollowedSong(({ track, positionMs, durationMs, isPaused: paused, isNewSong }) => {
      for (const ref of [takeoverTimerRef, advanceRecoveryTimerRef]) {
        if (ref.current) clearTimeout(ref.current);
        ref.current = null;
      }
      lastSeenRef.current = null;
      lastTrackRef.current = null;
      lastActiveTrackIdRef.current = null;
      if (isNewSong) {
        queryClient.setQueryData(['spotify', 'playerQueue'], { currently_playing: track, queue: [], isUnconfirmed: true });
        refreshLiveQueueSoon();
      }
      progressBarRef.current?.applyState({ positionMs, durationMs, paused });
      lyricsViewRef.current?.resync(positionMs);
    });
  }, [queryClient, refreshLiveQueueSoon, progressBarRef, lyricsViewRef]);

  /** Nothing is left in the list: go on with songs like the last one. */
  const playSimilarSongs = useCallback(
    async (track: any) => {
      if (!track || isAutoplayingRef.current) return;
      isAutoplayingRef.current = true;
      const ticket = takePlayTicket();
      try {
        const { getRelevantTracks } = await import("@/lib/spotify/player");
        const relevant = await getRelevantTracks(track, 10);
        // The listener can press a song during the search.
        if (!isNewestPlay(ticket)) return;
        if (relevant.length === 0) {
          noteFault(); // The search says "nothing" on a lost network too, so it is asked again.
          return;
        }
        const targetDevice = selectedDevice || deviceIdRef?.current || deviceId;
        const autoPayload = {
          uris: relevant.map((t: any) => t.uri),
          device_id: targetDevice || undefined,
        };
        if (PLAYBACK_DEBUG) {
          console.debug("[PLAYBACK_DEBUG] auto-advance on track end request:", {
            triggerTrack: track.name,
            requestBody: autoPayload,
          });
        }
        await runPlayRequest(() => play.mutateAsync(autoPayload), ticket);
        if (!isNewestPlay(ticket)) return;
        setQueue(relevant.map((t: any) => ({ track: t })));
        setQueueIndex(0);
      } catch (e) {
        console.error("Autoplay error:", e);
        noteFault();
      } finally {
        setTimeout(() => {
          isAutoplayingRef.current = false;
        }, 3000);
      }
    },
    [selectedDevice, deviceIdRef, deviceId, play, setQueue, setQueueIndex]
  );

  /** Plays what the app shows as next, for when Spotify would play something else. */
  const playShownNext = useCallback(() => {
    lastSeenRef.current = null;
    const { repeatMode, queue, queueIndex, currentTrack: endingTrack } = useSpotifyPlayerStore.getState();
    const nextIndex = computeNextQueueIndex(repeatMode, queue.length, queueIndex);
    if (nextIndex === null) {
      void playSimilarSongs(endingTrack);
    } else {
      void playQueueItemGlobal(nextIndex);
    }
  }, [playSimilarSongs]);

  /** The network stopped the music, and it is back. */
  const goOn = useCallback(
    async (song: HeardSong) => {
      const { queue, queueIndex, repeatMode, currentTrack: shown } = useSpotifyPlayerStore.getState();
      const index = locateInQueue(queue, { uri: song.uri }, queueIndex);
      if (isAtEnd(song)) {
        const nextIndex = computeNextQueueIndex(repeatMode, queue.length, index === -1 ? queueIndex : index);
        return nextIndex === null ? playSimilarSongs(shown) : playQueueItemGlobal(nextIndex, { positionMs: 0 });
      }
      if (index !== -1) return playQueueItemGlobal(index, { positionMs: song.positionMs });
      if (shown?.uri === song.uri) return playTrackGlobal(song.uri, undefined, shown, { positionMs: song.positionMs });
      await playerRef.current?.resume?.();
    },
    [playSimilarSongs]
  );
  useEffect(() => {
    setGoOn(goOn);
    return () => setGoOn(null);
  }, [goOn]);

  const planTakeover = useCallback(() => {
    if (takeoverTimerRef.current) {
      clearTimeout(takeoverTimerRef.current);
      takeoverTimerRef.current = null;
    }
    const seen = lastSeenRef.current;
    if (!seen || seen.paused || !seen.duration) return;
    const store = useSpotifyPlayerStore.getState();
    const nextIndex = computeNextQueueIndex(store.repeatMode, store.queue.length, store.queueIndex);
    if (!spotifyWouldStray(store, seen.hasNext, nextIndex)) return;

    const lead = document.visibilityState === 'hidden' ? TAKEOVER_LEAD_HIDDEN_MS : TAKEOVER_LEAD_MS;
    const wait = Math.max(0, seen.duration - getSharedPositionMs() - lead);
    takeoverTimerRef.current = setTimeout(() => {
      takeoverTimerRef.current = null;
      if (isPlayRequestRunning() || hasOwnPlayerLostSong() || lastSeenRef.current?.uri !== seen.uri) return;
      playShownNext();
    }, wait);
  }, [playShownNext]);

  // The listener changes the list or the repeat mode in the middle of a song
  useEffect(() => {
    return useSpotifyPlayerStore.subscribe((state, before) => {
      if (
        state.orderChanged !== before.orderChanged ||
        state.queue !== before.queue ||
        state.repeatMode !== before.repeatMode
      ) {
        planTakeover();
      }
    });
  }, [planTakeover]);

  // Apply queue cache updates and refresh when a deferred track is applied upon timer expiry
  useEffect(() => {
    return setDeferredApplyCallback((deferredTrack: any, nextTracks?: any[]) => {
      queryClient.setQueryData(['spotify', 'playerQueue'], {
        currently_playing: deferredTrack,
        queue: nextTracks || [],
        isUnconfirmed: true,
      });

      refreshLiveQueueSoon();
      // Its time was not followed while the screen waited for the tapped song.
      const reported = playerRef.current?.getCurrentState?.();
      reported?.then?.((state: any) => state && applyPlayerStateRef.current(state));
    });
  }, [queryClient, refreshLiveQueueSoon]);

  const applyPlayerState = useCallback(
    async (state: any) => {
      if (!state) return;
      const newTrack = state.track_window?.current_track;
      const nextTracks = state.track_window?.next_tracks || [];
      const storeState = useSpotifyPlayerStore.getState();

      // Asked for every event: the song that was waited for ends the wait, also when it is on screen already.
      const isIgnored = shouldIgnoreIncomingTrack(newTrack, undefined, nextTracks);
      const { queue: shownQueue, queueIndex: shownIndex } = storeState;
      const previousTrack = lastTrackRef.current;
      const changedByItself =
        !isIgnored &&
        Boolean(previousTrack && newTrack?.uri) &&
        previousTrack?.uri !== newTrack?.uri &&
        !isPlayRequestRunning() &&
        isSameSong(shownQueue[shownIndex]?.track, previousTrack);

      if (changedByItself) {
        const nextIndex = computeNextQueueIndex(storeState.repeatMode, shownQueue.length, shownIndex);
        const shownNext = nextIndex === null ? null : shownQueue[nextIndex].track;
        const hadOtherOrder = spotifyWouldStray({ ...storeState, currentTrack: previousTrack }, true, nextIndex);
        if (hadOtherOrder && !isSameSong(newTrack, shownNext)) {
          // Spotify went on in its old order before the timer could act: play the song that the app shows.
          lastTrackRef.current = newTrack;
          playShownNext();
          return;
        }
      }

      if (!isIgnored && newTrack?.id !== storeState.currentTrack?.id) {
        setCurrentTrack(newTrack);
        // Update queue from SDK's track_window.next_tracks instead of invalidating query
        queryClient.setQueryData(['spotify', 'playerQueue'], {
          currently_playing: newTrack,
          queue: nextTracks,
          isUnconfirmed: true,
        });

        // Debounce remaining queue refresh by 1.5s after last track change (isPolling: true)
        refreshLiveQueueSoon();
      }
      if (storeState.isPaused !== state.paused) {
        setIsPaused(state.paused);
      }
      const incomingShuffle =
        typeof state.shuffle === 'boolean'
          ? state.shuffle
          : typeof state.shuffle_state === 'boolean'
            ? state.shuffle_state
            : undefined;

      if (PLAYBACK_DEBUG) {
        console.debug('[PLAYBACK_DEBUG] player state shuffle:', {
          incomingShuffle,
          rawShuffle: state.shuffle,
          rawShuffleState: state.shuffle_state,
          storeShuffle: storeState.isShuffle,
        });
      }

      if (typeof incomingShuffle === 'boolean') {
        const before = getSpotifyShuffle();
        noteSpotifyShuffle(incomingShuffle);
        if (storeState.queue.length > 0) {
          // The app puts its own list in order. With Spotify's shuffle on, another song would come next.
          if (incomingShuffle && before !== true) void setSpotifyShuffle(false);
        } else if (storeState.isShuffle !== incomingShuffle) {
          setIsShuffle(incomingShuffle);
          refreshLiveQueueSoon();
        }
      }
      if (state.repeat_mode !== undefined) {
        let nextRepeat: "off" | "context" | "track" = "off";
        if (state.repeat_mode === 0 || state.repeat_mode === "0" || state.repeat_mode === "off") {
          nextRepeat = "off";
        } else if (state.repeat_mode === 1 || state.repeat_mode === "1" || state.repeat_mode === "context") {
          nextRepeat = "context";
        } else if (state.repeat_mode === 2 || state.repeat_mode === "2" || state.repeat_mode === "track") {
          nextRepeat = "track";
        }
        if (storeState.repeatMode !== nextRepeat) {
          setRepeatMode(nextRepeat);
        }
      }

      // A late report of the old song: its time, length and end say nothing about the tapped song on screen.
      if (isIgnored) return;

      // Only reset the accumulator when the track ACTUALLY changes to avoid stale event freezing
      const incomingTrackId = state.track_window?.current_track?.id;
      if (incomingTrackId && incomingTrackId !== lastActiveTrackIdRef.current) {
        lastActiveTrackIdRef.current = incomingTrackId;
        hasActuallyPlayedRef.current = false;
        prevPositionRef.current = 0;
        lastAdvancedTrackUriRef.current = null;
        if (advanceRecoveryTimerRef.current) {
          clearTimeout(advanceRecoveryTimerRef.current);
          advanceRecoveryTimerRef.current = null;
        }
      }

      if (!state.paused && state.position > 1000) {
        hasActuallyPlayedRef.current = true;
      }

      updateSharedPlaybackState(state.position, state.paused, state.duration);

      progressBarRef.current?.applyState({
        positionMs: state.position,
        durationMs: state.duration,
        paused: state.paused,
      });

      lyricsViewRef.current?.resync(state.position);

      if (storeState.duration !== state.duration) {
        setDuration(state.duration);
      }

      // Sync queue position if track is in store queue
      if (newTrack?.uri && !isIgnored) {
        lastActiveTrackUriRef.current = newTrack.uri;
        lastTrackRef.current = newTrack;

        const idx = locateInQueue(shownQueue, newTrack, shownIndex);
        if (idx !== -1) {
          if (shownIndex !== idx) setQueueIndex(idx);
        } else if (changedByItself) {
          // Something else plays now, for example started from another device: show Spotify's own list.
          clearQueue();
        }
        lastSeenRef.current = {
          uri: newTrack.uri,
          duration: state.duration,
          paused: state.paused,
          hasNext: nextTracks.length > 0,
        };
        planTakeover();
      }

      // Continuous playback: if playback legitimately ended (track was playing and reached end)
      const didReachEnd =
        hasHeardTheEnd(lastActiveTrackUriRef.current) ||
        (hasActuallyPlayedRef.current &&
          state.duration > 0 &&
          (prevPositionRef.current >= state.duration - 3000 ||
            (state.position === 0 && prevPositionRef.current >= state.duration * 0.85)));

      if (!state.paused && state.position < state.duration - 3000) userPausedRef.current = false;
      const isEnded =
        state.paused && didReachEnd && !userPausedRef.current && !!lastActiveTrackUriRef.current;

      prevPositionRef.current = state.position;

      if (isEnded && nextTracks.length > 0) {
        const currentEndedUri = state.track_window?.current_track?.uri || lastActiveTrackUriRef.current;
        if (
          currentEndedUri &&
          lastAdvancedTrackUriRef.current !== currentEndedUri &&
          !advanceRecoveryTimerRef.current
        ) {
          const recordedUri = currentEndedUri;
          advanceRecoveryTimerRef.current = setTimeout(() => {
            advanceRecoveryTimerRef.current = null;
            const currentState = useSpotifyPlayerStore.getState();
            if (currentState.currentTrack?.uri === recordedUri && currentState.isPaused) {
              lastAdvancedTrackUriRef.current = recordedUri;
              nextTrackGlobal();
            }
          }, 2000);
        }
      }

      if (isEnded && nextTracks.length === 0) {
        const { queue, queueIndex, repeatMode } = useSpotifyPlayerStore.getState();
        const endedTrack = newTrack || currentTrack;
        if (computeNextQueueIndex(repeatMode, queue.length, queueIndex) === null) {
          await playSimilarSongs(endedTrack);
        } else if (endedTrack?.uri && lastAdvancedTrackUriRef.current !== endedTrack.uri) {
          lastAdvancedTrackUriRef.current = endedTrack.uri;
          nextTrackGlobal();
        }
      }
    },
    [
      setCurrentTrack,
      setIsPaused,
      setIsShuffle,
      setRepeatMode,
      setDuration,
      setQueueIndex,
      clearQueue,
      currentTrack,
      planTakeover,
      playShownNext,
      playSimilarSongs,
      refreshLiveQueueSoon,
      userPausedRef,
      progressBarRef,
      lyricsViewRef,
      queryClient,
    ]
  );

  const applyPlayerStateRef = useRef(applyPlayerState);
  applyPlayerStateRef.current = applyPlayerState;

  const resyncedPlayerRef = useRef<any>(null);

  // Hook subscription and on-mount resync from player.getCurrentState()
  useEffect(() => {
    if (!player) return;

    if (resyncedPlayerRef.current !== player) {
      resyncedPlayerRef.current = player;
      if (latestStateRef?.current) {
        applyPlayerStateRef.current(latestStateRef.current);
      }
      if (typeof player.getCurrentState === "function") {
        player.getCurrentState().then((state: any) => {
          if (state) {
            applyPlayerStateRef.current(state);
          }
        });
      }
    }

    const unsubscribe = subscribe((state: any) => {
      applyPlayerStateRef.current(state);
    });

    return () => {
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player, subscribe]);

  return {
    getPositionMs,
    handleSeek,
    handleDragSeek,
    player,
  };
}
