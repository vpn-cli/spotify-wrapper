"use client";

import { useEffect, useRef } from "react";
import { getSharedPositionMs } from "@/components/music/playback/playbackClock";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { useWidgetSetup } from "./widgetSetup";

/** Skips do not count, and by now the colours of the cover are on the page. */
const SETTLE_MS = 3000;

/**
 * Tells the server which song plays, for the person's own iPhone widget: once for each song, pause and play.
 * The server answers when the person has no widget. Then the page stops asking until it opens again, or
 * until a widget is made here.
 */
export function useWidgetSong() {
  const track = useSpotifyPlayerStore((s) => s.currentTrack);
  const isPaused = useSpotifyPlayerStore((s) => s.isPaused);
  const duration = useSpotifyPlayerStore((s) => s.duration);
  const keysMade = useWidgetSetup((s) => s.keysMade);
  const withoutWidgetAt = useRef(-1);

  useEffect(() => {
    if (!track?.id || !(duration > 0)) return;
    const timer = setTimeout(async () => {
      if (withoutWidgetAt.current === keysMade) return;
      const cover = track.album?.images?.[0];
      try {
        const answer = await fetch("/api/widget/song", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            id: track.id,
            title: track.name,
            artist: track.artists?.map((artist: { name: string }) => artist.name).join(", "),
            cover: typeof cover === "string" ? cover : cover?.url,
            colour: getComputedStyle(document.documentElement).getPropertyValue("--color-vibrant").trim(),
            durationMs: duration,
            positionMs: getSharedPositionMs(),
            isPlaying: !isPaused,
          }),
        });
        if (answer.ok && !(await answer.json()).hasWidget) withoutWidgetAt.current = keysMade;
      } catch {
        // No connection: the next song tries again.
      }
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [track, isPaused, duration, keysMade]);
}
