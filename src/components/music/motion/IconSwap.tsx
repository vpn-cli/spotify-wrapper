import React from "react";
import { PauseIcon, PlayIcon } from "../icons";
import "./player-motion.css";

/**
 * Two icons in one place. The one that leaves shrinks away fast and the other one springs in. Both stay
 * in the page, so a quick double press turns back from where it is, and the first show does not move.
 */
export function IconSwap({ isSecond, first, second }: { isSecond: boolean; first: React.ReactNode; second: React.ReactNode }) {
  return (
    <span className="mw-icon-swap" data-show={isSecond ? "second" : "first"}>
      <span>{first}</span>
      <span>{second}</span>
    </span>
  );
}

/** The Play and Pause icons of a button. */
export function PlayPauseIcon({ isPaused, size, play, pause }: { isPaused: boolean; size?: number; play?: React.ReactNode; pause?: React.ReactNode }) {
  return (
    <IconSwap
      isSecond={!isPaused}
      first={play ?? <PlayIcon size={size} className="ml-0.5" />}
      second={pause ?? <PauseIcon size={size} />}
    />
  );
}
