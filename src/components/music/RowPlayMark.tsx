"use client";

import React, { useState } from "react";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import "./pages.css";

export type RowPlayState = "none" | "playing" | "paused";

/** One string for each row, so a row renders again only when its own song starts, stops or pauses. */
export function useRowPlayState(trackUri?: string): RowPlayState {
  return useSpotifyPlayerStore((s) => {
    const current = s.currentTrack;
    if (!trackUri || !current || (current.uri !== trackUri && current.linked_from?.uri !== trackUri)) return "none";
    return s.isPaused ? "paused" : "playing";
  });
}

/**
 * The mark of the playing song on its cover: a tint with three small bars. A row that never played draws
 * nothing. After that the mark stays in the row and fades, so it goes over from one row to the next.
 * A row without a cover (album songs on a phone) gives the mark its own place with `slotClass`.
 */
export function RowPlayMark({ state, shapeClass, slotClass }: { state: RowPlayState; shapeClass: string; slotClass?: string }) {
  const [hasPlayed, setHasPlayed] = useState(state !== "none");
  if (state !== "none" && !hasPlayed) setHasPlayed(true);
  if (!hasPlayed && state === "none") return null;
  const mark = (
    <span
      aria-hidden="true"
      data-testid={state === "none" ? undefined : "row-playing"}
      data-state={state}
      className={`mw-row-eq pg-mark absolute inset-0 ${shapeClass} bg-[var(--color-dark)]/45 flex items-center justify-center gap-[3px]`}
    >
      <span className="mw-row-eq-bar" />
      <span className="mw-row-eq-bar" />
      <span className="mw-row-eq-bar" />
    </span>
  );
  return slotClass ? <span className={`relative shrink-0 ${slotClass}`}>{mark}</span> : mark;
}
