/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, {
  createContext, useContext, useEffect, useRef, useCallback, useMemo, useSyncExternalStore,
} from "react";
import { useSpotifySession } from "@/hooks/useSpotify";
import { keepLoginFresh, tokenForPlayer } from "@/lib/keepLogin";
import {
  registerPlayerForRecovery,
  subscribeRecoveryState,
  markNeedsRecovery,
  clearNeedsRecovery,
  getNeedsRecovery,
  makeReadyQuietly,
  noteConnect,
} from "@/lib/spotifyRecovery";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { useToastStore } from "@/store/toastStore";
import { getPersistedVolume } from "./volumeStore";
import { MediaSessionHost } from "@/components/music/pip/MediaSessionHost";
import { SongAnnouncer } from "@/components/music/SongAnnouncer";
import { updateSharedPlaybackState } from "@/components/music/playback/playbackClock";
import {
  PLAYBACK_DEBUG,
  isWaitingForTappedSong,
  shouldIgnoreIncomingTrack,
} from "@/components/music/playback/playbackHelpers";
import {
  isMusicWanted,
  noteFault,
  noteHeard,
  noteOwnPause,
  noteTakenAway,
  resetKeepPlaying,
  setLineCheck,
} from "@/components/music/playback/keepPlaying";
import { createPlayerLine, type PlayerLine } from "@/components/music/playback/playerLine";
import { isPlayRequestRunning } from "@/components/music/playback/queueOrder";
import { noteStop } from "@/components/music/playback/stopLog";
import { createStaleReportWatch } from "@/components/music/playback/staleReportWatch";
import {
  lookAgain,
  noteOwnPlayerLost,
  noteOwnReport,
  noteOwnSound,
  rememberOwnDevice,
  startFollowing,
  useOtherDevice,
} from "@/components/music/playback/otherDevice";
import { loadSpotifySDK, ownsNoLockScreen, preloadSpotifySDK } from "./spotifySdkLoader";
import { useAccountTier } from "@/hooks/useAccountTier";

declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: any;
  }
}

export interface SpotifyPlayerContextValue {
  player: any | null;
  deviceIdRef: React.RefObject<string | null>;
  notReadyFiredRef: React.RefObject<boolean>;
  needsRecoveryRef: React.RefObject<boolean>;
  latestStateRef: React.RefObject<any>;
  subscribe: (listener: (state: any) => void) => () => void;
  disconnect: () => void;
}

// Module-level references guarding against remounts and React StrictMode double invocation
let sharedPlayer: any = null;
let isInitializing = false;
let sharedLatestState: any = null;
let sharedLine: PlayerLine | null = null;
let onPlayerStateChanged: ((state: any) => void) | null = null;
const subscribers = new Set<(state: any) => void>();
const playerListeners = new Set<() => void>();

/** True when the screen shows this song already, with all that it needs. The player sends a new object with each report. */
function isAlreadyShown(track: any, shown: any): boolean {
  return Boolean(track?.uri && track.uri === shown?.uri && shown.name && shown.artists?.length && shown.album?.images?.length);
}

function notifyPlayerChanged() {
  playerListeners.forEach((l) => {
    try {
      l();
    } catch (err) {
      console.error("[SpotifyPlayerProvider] listener error:", err);
    }
  });
}

export function disconnectSpotifyPlayer() {
  if (sharedPlayer) {
    try {
      sharedPlayer.disconnect?.();
    } catch (e) {
      console.warn("[SpotifyPlayerProvider] disconnect error:", e);
    }
    sharedPlayer = null;
  }
  sharedLine?.stop();
  sharedLine = null;
  resetKeepPlaying();
  isInitializing = false;
  sharedLatestState = null;
  onPlayerStateChanged = null;
  subscribers.clear();
  try {
    registerPlayerForRecovery(null, { current: null }, { current: false });
    const store = useSpotifyPlayerStore.getState();
    store.setPlayer(null);
    store.setDeviceId(null);
    store.setIsReady(false);
  } catch {}
  notifyPlayerChanged();
}

const defaultContextValue: SpotifyPlayerContextValue = {
  player: null, deviceIdRef: { current: null }, notReadyFiredRef: { current: false },
  needsRecoveryRef: { current: false }, latestStateRef: { current: null },
  subscribe: () => () => {}, disconnect: disconnectSpotifyPlayer,
};

const SpotifyPlayerContext = createContext<SpotifyPlayerContextValue>(defaultContextValue);

export function useSpotifyPlayer(): SpotifyPlayerContextValue {
  const ctx = useContext(SpotifyPlayerContext);
  return ctx || defaultContextValue;
}

export function SpotifyPlayerProvider({ children }: { children: React.ReactNode }) {
  useAccountTier();
  const { data: sessionData } = useSpotifySession();
  const token = sessionData?.accessToken || null;
  const accountTier = useSpotifyPlayerStore((s) => s.accountTier);

  const player = useSyncExternalStore(
    (callback) => {
      playerListeners.add(callback);
      return () => {
        playerListeners.delete(callback);
      };
    },
    () => sharedPlayer,
    () => null
  );

  const deviceIdRef = useRef<string | null>(null);
  const notReadyFiredRef = useRef<boolean>(false);
  const needsRecoveryRef = useRef<boolean>(false);
  const latestStateRef = useRef<any>(sharedLatestState);

  // Keep latestStateRef in sync with module-level state outside of render
  useEffect(() => {
    latestStateRef.current = sharedLatestState;
  });

  const subscribe = useCallback((listener: (state: any) => void) => {
    subscribers.add(listener);
    return () => {
      subscribers.delete(listener);
    };
  }, []);

  // Sync recovery state updates for device ID
  useEffect(() => {
    const unsubscribe = subscribeRecoveryState({
      onDeviceIdChange: (newId) => {
        deviceIdRef.current = newId;
        useSpotifyPlayerStore.getState().setDeviceId(newId);
      },
    });
    return () => {
      unsubscribe();
    };
  }, []);

  // Visibility and online health check
  useEffect(() => {
    const checkStateHealth = async () => {
      const tier = useSpotifyPlayerStore.getState().accountTier;
      if (tier === "free") return;
      const p = sharedPlayer;
      if (!p) return;

      // Reconnect proactively (player.connect() only, no transfer) only if the SDK
      // fired not_ready or the device ID ref is null.
      if (notReadyFiredRef.current || !deviceIdRef.current) {
        console.log(
          `[${new Date().toISOString()}] [Spotify Health Check] Proactively reconnecting player (no transfer) because not_ready fired or deviceId is null.`
        );
        noteConnect();
        p.connect().catch((err: any) => {
          console.warn(
            `[${new Date().toISOString()}] [Spotify Health Check] player.connect() error:`,
            err
          );
        });
      }

      try {
        const state = await p.getCurrentState();
        if (state === null) {
          // getCurrentState() === null also means "this browser is not the active device",
          // which is normal when listening on another device (e.g. phone) or hasn't played yet.
          console.log(
            `[${new Date().toISOString()}] [Spotify Health Check] player.getCurrentState() returned null (browser not active device). Setting needs-recovery flag.`
          );
          needsRecoveryRef.current = true;
          markNeedsRecovery();
        } else if (state.paused && useOtherDevice.getState().device) {
          // The player slept with the page and still tells its own old song. Another device plays by now.
          needsRecoveryRef.current = true;
          markNeedsRecovery();
        } else {
          needsRecoveryRef.current = false;
          clearNeedsRecovery();
          latestStateRef.current = state;
          if (onPlayerStateChanged) {
            onPlayerStateChanged(state);
          } else {
            sharedLatestState = state;
          }
        }
      } catch (err) {
        console.warn(
          `[${new Date().toISOString()}] [Spotify Health Check] Error checking player state:`,
          err
        );
        needsRecoveryRef.current = true;
        markNeedsRecovery();
      }
    };

    // A return to the page gives "visible" and "focus" together: one check, and one connect, is enough.
    let lastReturnAt = -Infinity;
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible" || performance.now() - lastReturnAt < 1000) return;
      lastReturnAt = performance.now();
      checkStateHealth();
      sharedLine?.onReturn();
      lookAgain();
    };

    const handleOnline = () => {
      checkStateHealth();
      sharedLine?.onReturn();
      lookAgain();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);
    window.addEventListener("focus", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("focus", handleVisibilityChange);
    };
  }, []);

  // Disconnect and clear reference on session expiry / logout
  useEffect(() => {
    if (!token && sharedPlayer) {
      disconnectSpotifyPlayer();
    }
  }, [token]);

  // The song can play in the Spotify app or on a speaker. Spotify's player here says nothing about that.
  const canFollow = Boolean(token) && accountTier === "premium";
  // When nothing plays anywhere, a page that came back gets ready at once, and the first press on Play does not wait.
  useEffect(() => {
    if (!canFollow) return;
    return startFollowing(() => {
      void makeReadyQuietly().then((isReady) => {
        if (isReady) needsRecoveryRef.current = false;
      });
    });
  }, [canFollow]);

  // The login lasts an hour. It is new again before that, so the music never waits for it.
  const loginEndsAt = token ? sessionData?.expiresAt : undefined;
  useEffect(() => keepLoginFresh(loginEndsAt, isMusicWanted), [loginEndsAt]);

  useEffect(() => {
    if (token && accountTier === "unknown") preloadSpotifySDK();
  }, [token, accountTier]);

  // Create player once when logged in with a Premium-capable session
  useEffect(() => {
    if (!token) return;
    if (accountTier !== "premium") return;
    if (sharedPlayer || isInitializing) return;

    isInitializing = true;

    const initializePlayer = () => {
      if (sharedPlayer) {
        isInitializing = false;
        return;
      }
      if (!window.Spotify) {
        isInitializing = false;
        return;
      }

      const spotifyPlayer = new window.Spotify.Player({
        name: "punkrose.fm",
        getOAuthToken: async (cb: (token: string) => void) => {
          try {
            const freshToken = await tokenForPlayer(() => sharedPlayer === spotifyPlayer);
            if (freshToken) {
              cb(freshToken);
            }
          } catch (error) {
            console.error(
              `[${new Date().toISOString()}] [Spotify SDK getOAuthToken Error]`,
              error
            );
          }
        },
        volume: getPersistedVolume(),
        // On an iPhone only Spotify's frame can name the song and take Next and Previous on the lock screen.
        // Everywhere else this page does it, with the queue of the app (useMediaSession).
        enableMediaSession: ownsNoLockScreen(navigator.userAgent),
      });

      sharedPlayer = spotifyPlayer;
      isInitializing = false;
      notifyPlayerChanged();
      useSpotifyPlayerStore.getState().setPlayer(spotifyPlayer);

      registerPlayerForRecovery(spotifyPlayer, deviceIdRef, notReadyFiredRef);

      const line = createPlayerLine(
        () => void spotifyPlayer.connect()?.catch?.(() => {}),
        () => !document.hidden || isMusicWanted()
      );
      sharedLine = line;
      setLineCheck(line.isCut);

      spotifyPlayer.addListener("ready", ({ device_id }: { device_id: string }) => {
        console.log(
          `[${new Date().toISOString()}] [Spotify SDK Event: ready] Device ID: ${device_id}`
        );
        if (line.isCut()) noteStop("line back");
        line.onReady();
        deviceIdRef.current = device_id;
        rememberOwnDevice(device_id);
        notReadyFiredRef.current = false;
        useSpotifyPlayerStore.getState().setDeviceId(device_id);
        useSpotifyPlayerStore.getState().setIsReady(true);
        if (getNeedsRecovery()) lookAgain(); // It came back after a sleep: get ready now, not at the next press.
        const initialVol = getPersistedVolume();
        if (typeof spotifyPlayer.setVolume === "function") {
          spotifyPlayer.setVolume(initialVol).catch((err: unknown) => {
            console.warn("[Spotify SDK] failed to apply volume on ready:", err);
          });
        }
        if (typeof spotifyPlayer.getCurrentState === "function") {
          spotifyPlayer.getCurrentState().then((state: any) => {
            if (state) {
              const incomingShuffle =
                typeof state.shuffle === "boolean"
                  ? state.shuffle
                  : typeof state.shuffle_state === "boolean"
                    ? state.shuffle_state
                    : undefined;
              if (typeof incomingShuffle === "boolean") {
                useSpotifyPlayerStore.getState().setIsShuffle(incomingShuffle);
              }
            }
          });
        }
      });

      spotifyPlayer.addListener("not_ready", ({ device_id }: { device_id: string }) => {
        console.warn(
          `[${new Date().toISOString()}] [Spotify SDK Event: not_ready] Device ID: ${device_id}`
        );
        deviceIdRef.current = null;
        notReadyFiredRef.current = true;
        useSpotifyPlayerStore.getState().setDeviceId(null);
        useSpotifyPlayerStore.getState().setIsReady(false);
      });

      const staleWatch = createStaleReportWatch({
        seek: (positionMs) => void spotifyPlayer.seek?.(positionMs)?.catch?.(() => {}),
        onLate: (positionMs) =>
          sharedLatestState && handlePlayerState({ ...sharedLatestState, position: positionMs }),
        isWaitingForSong: () => isPlayRequestRunning() || isWaitingForTappedSong(),
      });

      const handlePlayerState = (reported: any) => {
        if (!reported) {
          // Another device took the song, or everything stopped.
          latestStateRef.current = null;
          sharedLatestState = null;
          noteTakenAway();
          noteOwnPlayerLost();
          return;
        }
        noteOwnReport(reported.paused);
        if (reported.paused) noteOwnPause();
        const state = staleWatch.onReport(reported);
        latestStateRef.current = state;
        sharedLatestState = state;

        if (PLAYBACK_DEBUG) {
          console.debug("[PLAYBACK_DEBUG] SDK player_state_changed:", {
            shuffle: state.shuffle,
            shuffle_state: state.shuffle_state,
            currentStoreShuffle: useSpotifyPlayerStore.getState().isShuffle,
          });
        }

        // The player reports from here, so this browser is Spotify's device: a press needs no reconnect.
        needsRecoveryRef.current = false;
        clearNeedsRecovery();

        const newTrack = state.track_window?.current_track;
        const store = useSpotifyPlayerStore.getState();
        // One write for the whole report, and only of what changed: every write saves the queue again.
        const changes: Partial<typeof store> = { isPaused: state.paused };
        // While the screen waits for a tapped song, a late report is about the old one: its time does not count.
        if (!shouldIgnoreIncomingTrack(newTrack)) {
          updateSharedPlaybackState(state.position, state.paused, state.duration);
          if (!isAlreadyShown(newTrack, store.currentTrack)) changes.currentTrack = newTrack ?? null;
          changes.duration = state.duration;
        }
        const incomingShuffle =
          typeof state.shuffle === "boolean"
            ? state.shuffle
            : typeof state.shuffle_state === "boolean"
              ? state.shuffle_state
              : undefined;
        if (typeof incomingShuffle === "boolean") changes.isShuffle = incomingShuffle;
        if (state.repeat_mode !== undefined) {
          const rMap: Record<string, "off" | "context" | "track"> = {
            "0": "off", "1": "context", "2": "track", off: "off", context: "context", track: "track",
          };
          const nextRepeat = rMap[String(state.repeat_mode)];
          if (nextRepeat) changes.repeatMode = nextRepeat;
        }
        const isNews = (Object.keys(changes) as (keyof typeof changes)[]).some((key) => changes[key] !== store[key]);
        if (isNews) useSpotifyPlayerStore.setState(changes);

        // Notify subscribers
        subscribers.forEach((cb) => {
          try {
            cb(state);
          } catch (err) {
            console.error("[SpotifyPlayerProvider] Subscriber error:", err);
          }
        });
      };

      onPlayerStateChanged = handlePlayerState;
      spotifyPlayer.addListener("player_state_changed", handlePlayerState);
      spotifyPlayer.addListener("progress", (event: { position?: number }) => {
        noteOwnSound();
        const uri = sharedLatestState?.track_window?.current_track?.uri;
        if (uri && !sharedLatestState.paused && typeof event?.position === "number") {
          noteHeard({ uri, positionMs: event.position, durationMs: sharedLatestState.duration ?? 0 });
        }
        staleWatch.onProgress(event);
      });

      ["initialization_error", "authentication_error", "playback_error"].forEach((evt) => {
        spotifyPlayer.addListener(evt, ({ message }: { message: string }) => {
          if (evt === "playback_error" && /no list was loaded/i.test(message)) {
            console.warn(`[Spotify SDK ${evt}] ${message}`);
            return;
          }
          console.error(`[Spotify SDK ${evt}] ${message}`);
          useSpotifyPlayerStore.getState().setError(message);
          // "Invalid token scopes" has the same name, and no new connect repairs that.
          if (evt === "authentication_error" && /authentication failed/i.test(message)) {
            if (!line.isCut()) noteStop("line cut");
            line.onSignInFailed();
            noteFault();
          }
          if (evt === "playback_error") noteFault(true);
        });
      });
      // The browser refused to start the sound without a tap (phones, most often an iPhone).
      spotifyPlayer.addListener("autoplay_failed", () => {
        useToastStore.getState().showToast({ message: "Tap play to start the sound" });
      });
      spotifyPlayer.addListener("account_error", ({ message }: { message: string }) => {
        console.error(`[Spotify SDK account_error] ${message}`);
        useSpotifyPlayerStore.getState().setAccountTier("free");
        useSpotifyPlayerStore.getState().setError("Premium required for web playback.");
        disconnectSpotifyPlayer();
      });

      noteConnect();
      spotifyPlayer.connect();
    };

    loadSpotifySDK(initializePlayer);
  }, [token, accountTier]);

  const value = useMemo<SpotifyPlayerContextValue>(
    () => ({
      player: player || sharedPlayer,
      deviceIdRef,
      notReadyFiredRef,
      needsRecoveryRef,
      latestStateRef,
      subscribe,
      disconnect: disconnectSpotifyPlayer,
    }),
    [player, subscribe]
  );

  return (
    <SpotifyPlayerContext.Provider value={value}>
      <MediaSessionHost />
      <SongAnnouncer />
      {children}
    </SpotifyPlayerContext.Provider>
  );
}
