"use client";

import { useMediaSession } from "../playback/useMediaSession";
import { useWidgetSong } from "@/components/pwa/useWidgetSong";
import {
  pauseGlobal,
  togglePlayGlobal,
  prevTrackGlobal,
  nextTrackGlobal,
  seekGlobal,
} from "../playback/globalPlaybackActions";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";

/**
 * Pause must never be a toggle here. Chrome pauses Spotify's player by itself before it tells this page, and a toggle
 * would then start the music again: Pause on the keyboard, a headset or the widget of the PC did nothing.
 */
function playOrPause(): Promise<void> {
  return useSpotifyPlayerStore.getState().isPaused ? togglePlayGlobal() : pauseGlobal();
}

export function MediaSessionHost() {
  useMediaSession({
    togglePlay: playOrPause,
    prevTrack: prevTrackGlobal,
    nextTrack: nextTrackGlobal,
    seek: seekGlobal,
  });
  useWidgetSong();

  return null;
}
