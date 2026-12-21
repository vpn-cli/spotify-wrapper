/** The part of a Web Animations `Animation` that the record's speed change needs. */
export interface SpinAnimation {
  playbackRate: number;
  updatePlaybackRate?: (rate: number) => void;
}

export interface SpinRampHandlers {
  /** Called with each speed that is set. */
  onRate?: (rate: number) => void;
  /** Called one time, after the last speed is set. Not called if the ramp is stopped first. */
  onDone?: () => void;
}

/** Sets the speed of the spin. `updatePlaybackRate` keeps the angle of an animation that runs off the main thread. */
export function setSpinRate(spin: SpinAnimation, rate: number): void {
  if (typeof spin.updatePlaybackRate === 'function') {
    spin.updatePlaybackRate(rate);
  } else {
    spin.playbackRate = rate;
  }
}

/**
 * Changes the speed of the spin from one rate to another, fast at first and slow at the end,
 * as a platter does. Returns a function that stops the change.
 */
export function rampSpinRate(
  spin: SpinAnimation,
  from: number,
  to: number,
  durationMs: number,
  { onRate, onDone }: SpinRampHandlers = {}
): () => void {
  const start = performance.now();
  let frame = 0;
  const step = (now: number) => {
    const progress = durationMs > 0 ? Math.min(1, Math.max(0, (now - start) / durationMs)) : 1;
    const eased = 1 - (1 - progress) ** 3;
    const rate = from + (to - from) * eased;
    setSpinRate(spin, rate);
    onRate?.(rate);
    if (progress < 1) {
      frame = requestAnimationFrame(step);
    } else {
      onDone?.();
    }
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}
