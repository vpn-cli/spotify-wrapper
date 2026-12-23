/**
 * Touch feedback (vibration) on Android. It does nothing where the browser has no Vibration API,
 * as on an iPhone.
 *
 * One feeling per meaning, so the hand learns them:
 */
const PATTERNS = {
  /** A small choice: a tab, a filter, a step of a slider. */
  select: 10,
  /** A button does its job: play, skip, open. */
  tap: 14,
  /** Something is picked up, or a drag passes its point of no return. */
  grip: 22,
  /** A song is liked: a soft beat, then a stronger one. */
  like: [12, 55, 26],
  /** Something is saved, added or finished. */
  success: [12, 60, 16],
  /** Something went wrong or was refused. */
  warning: [28, 70, 28],
} satisfies Record<string, number | number[]>;

export type HapticName = keyof typeof PATTERNS;

const STORAGE_KEY = "punkrose_haptics";

let lastAt = Number.NEGATIVE_INFINITY;

export function canVibrate(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

/** The choice in this page, for a browser that refuses to store it. */
let choice: boolean | null = null;

/** On unless the person switched it off on this device. */
export function isHapticsOn(): boolean {
  if (choice !== null) return choice;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setHapticsOn(on: boolean): void {
  choice = null;
  try {
    if (on) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, "off");
  } catch {
    // Private windows can refuse storage: the choice then lasts until the page closes.
    choice = on;
  }
}

/** Plays a named feeling, or one pulse of the given length in ms. */
export function haptic(feeling: HapticName | number = 8): void {
  if (!canVibrate() || !isHapticsOn()) return;
  lastAt = performance.now();
  try {
    navigator.vibrate(typeof feeling === "number" ? feeling : PATTERNS[feeling]);
  } catch {
    // Ignore environments where vibrate throws or is blocked
  }
}

/** True when a feeling played in the last `ms`: a general tap must not cut a special one short. */
export function playedHapticWithin(ms: number): boolean {
  return performance.now() - lastAt < ms;
}
