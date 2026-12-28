"use client";

import { useEffect } from "react";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { useOtherDevice } from "./otherDevice";
import { getSharedPositionMs, subscribeToClockJumps } from "./playbackClock";

export interface MediaSessionProps {
  togglePlay: () => Promise<void>;
  prevTrack: () => void;
  nextTrack: () => void;
  seek?: (positionMs: number) => void;
}

type CoverImage = string | { url?: string; width?: number | null; height?: number | null };

const APP_ICON: MediaImage = { src: "/icons/app/icon-512.png", sizes: "512x512", type: "image/png" };

/** Every size that Spotify has, so the lock screen takes a sharp one and a small widget a light one. */
function artworkOf(images: CoverImage[] | undefined): MediaImage[] {
  const artwork = (images ?? []).flatMap((image): MediaImage[] => {
    if (typeof image === "string") return [{ src: image }];
    if (!image?.url) return [];
    return [image.width && image.height ? { src: image.url, sizes: `${image.width}x${image.height}` } : { src: image.url }];
  });
  return artwork.length > 0 ? artwork : [APP_ICON];
}

/**
 * The song and the buttons on the lock screen, the headset and the keyboard's media keys.
 *
 * Spotify's own `enableMediaSession` stays off here: its Next follows Spotify's list, not the queue that the
 * app shows. Without it, Chrome takes the controls of this page, the parent of Spotify's frame. Safari and
 * every browser on an iPhone never look at the parent, so there it is on (see `ownsNoLockScreen`).
 */
export function useMediaSession({ togglePlay, prevTrack, nextTrack, seek }: MediaSessionProps) {
  const currentTrack = useSpotifyPlayerStore((s) => s.currentTrack);
  const isPaused = useSpotifyPlayerStore((s) => s.isPaused);
  const duration = useSpotifyPlayerStore((s) => s.duration);
  // The Spotify app then has the lock screen for its own song. A second card of this page would be in its way.
  const isElsewhere = useOtherDevice((s) => s.device !== null);

  useEffect(() => {
    if (!("mediaSession" in navigator) || !currentTrack) return;
    if (isElsewhere) {
      navigator.mediaSession.metadata = null;
      return;
    }

    const metadata = {
      title: currentTrack.name || "Unknown Track",
      artist: currentTrack.artists?.map((a: { name: string }) => a.name).join(", ") || "Unknown Artist",
      album: currentTrack.album?.name || "Music World",
      artwork: artworkOf(currentTrack.album?.images),
    };
    navigator.mediaSession.metadata =
      typeof MediaMetadata === "undefined" ? (metadata as unknown as MediaMetadata) : new MediaMetadata(metadata);
  }, [currentTrack, isElsewhere]);

  // The browser counts the time itself, so it needs the position only after a jump.
  useEffect(() => {
    if (!("mediaSession" in navigator) || !currentTrack) return;
    if (isElsewhere) {
      navigator.mediaSession.playbackState = "none";
      return;
    }
    navigator.mediaSession.playbackState = isPaused ? "paused" : "playing";

    const reportPosition = () => {
      if (!(duration > 0)) return;
      try {
        navigator.mediaSession.setPositionState?.({
          duration: duration / 1000,
          position: Math.min(getSharedPositionMs(), duration) / 1000,
          playbackRate: 1,
        });
      } catch (e) {
        console.warn("Error setting the media session position:", e);
      }
    };
    reportPosition();
    return subscribeToClockJumps(reportPosition);
  }, [currentTrack, isPaused, duration, isElsewhere]);

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;

    // A headset can send Play while the song plays already. Then a toggle would stop the music.
    const toggleWhen = (paused: boolean) => () => {
      if (useSpotifyPlayerStore.getState().isPaused === paused) void togglePlay();
    };
    const handlers: [MediaSessionAction, MediaSessionActionHandler | null][] = [
      ["play", toggleWhen(true)],
      ["pause", toggleWhen(false)],
      ["previoustrack", prevTrack],
      ["nexttrack", nextTrack],
      ["seekto", seek ? ({ seekTime }) => typeof seekTime === "number" && seek(seekTime * 1000) : null],
    ];
    const setHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch (e) {
        // A browser that does not know one action must still get the others.
        console.warn(`Error setting media session action handler "${action}":`, e);
      }
    };

    for (const [action, handler] of handlers) setHandler(action, handler);
    return () => {
      for (const [action] of handlers) setHandler(action, null);
    };
  }, [togglePlay, prevTrack, nextTrack, seek]);
}
