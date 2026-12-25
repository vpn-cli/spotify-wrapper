"use client";

import { useEffect, useRef, useState } from "react";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";

const CLEAR_AFTER_MS = 3000;

/** Tells screen readers which song starts. On the screen itself nothing shows. */
export function SongAnnouncer() {
  const track = useSpotifyPlayerStore((s) => s.currentTrack);
  const [message, setMessage] = useState("");
  const lastUriRef = useRef<string | null>(null);

  useEffect(() => {
    const uri = track?.uri ?? null;
    const previous = lastUriRef.current;
    if (!uri || uri === previous) return;
    lastUriRef.current = uri;
    // The song that is there when the app opens is not news.
    if (!previous) return;

    const artists = track.artists?.map((a: { name: string }) => a.name).join(", ");
    setMessage(`Now playing: ${track.name}${artists ? ` by ${artists}` : ""}`);
  }, [track]);

  // Old text must not stay where a screen reader can walk into it later.
  useEffect(() => {
    if (!message) return;
    const id = window.setTimeout(() => setMessage(""), CLEAR_AFTER_MS);
    return () => window.clearTimeout(id);
  }, [message]);

  return (
    <div aria-live="polite" className="sr-only" data-testid="song-announcer">
      {message}
    </div>
  );
}
