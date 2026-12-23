"use client";

import { useMediaSession } from "../playback/useMediaSession";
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

  return null;
}
