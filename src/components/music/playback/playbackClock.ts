"use client";

let trackStartTime = Date.now();
let pausedDuration = 0;
let pauseTimestamp: number | null = null;
let currentDurationMs: number | null = null;

// A part that follows the position without a frame loop (the lyric line on Now Playing) listens
// here: a seek or a new player state moves the clock, and the part reads the position again.
const jumpListeners = new Set<() => void>();

export function subscribeToClockJumps(listener: () => void): () => void {
  jumpListeners.add(listener);
  return () => {
    jumpListeners.delete(listener);
  };
}

function notifyClockJump(): void {
  jumpListeners.forEach((listener) => listener());
}

export function getSharedPositionMs(): number {
  const elapsed = Math.max(0, (pauseTimestamp ?? Date.now()) - trackStartTime - pausedDuration);
  return currentDurationMs && currentDurationMs > 0 ? Math.min(elapsed, currentDurationMs) : elapsed;
}

export function isSharedClockPaused(): boolean {
  return pauseTimestamp !== null;
}

export function updateSharedPlaybackState(positionMs: number, paused: boolean, durationMs?: number): void {
  trackStartTime = Date.now() - positionMs;
  pausedDuration = 0;
  pauseTimestamp = paused ? Date.now() : null;
  if (typeof durationMs === "number") currentDurationMs = durationMs > 0 ? durationMs : null;
  notifyClockJump();
}

export function seekSharedClock(targetMs: number): void {
  trackStartTime = Date.now() - targetMs - pausedDuration;
  notifyClockJump();
}

export function setSharedPaused(paused: boolean): void {
  if (paused) {
    if (!pauseTimestamp) {
      pauseTimestamp = Date.now();
    }
  } else {
    if (pauseTimestamp) {
      pausedDuration += Date.now() - pauseTimestamp;
      pauseTimestamp = null;
    }
  }
}

export const playbackClock = {
  getPositionMs: getSharedPositionMs,
  sync: updateSharedPlaybackState,
  seek: seekSharedClock,
  pause: () => setSharedPaused(true),
  resume: () => setSharedPaused(false),
};

