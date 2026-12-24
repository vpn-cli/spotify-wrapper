"use client";

import { useMediaSession } from "../playback/useMediaSession";
import { useWidgetSong } from "@/components/pwa/useWidgetSong";
import {
  togglePlayGlobal,
  prevTrackGlobal,
  nextTrackGlobal,
  seekGlobal,
} from "../playback/globalPlaybackActions";

export function MediaSessionHost() {
  useMediaSession({
    togglePlay: togglePlayGlobal,
    prevTrack: prevTrackGlobal,
    nextTrack: nextTrackGlobal,
    seek: seekGlobal,
  });
  useWidgetSong();

  return null;
}
