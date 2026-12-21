"use client";

import { useSyncExternalStore } from 'react';

let cachedResult: boolean | null = null;

/**
 * Tests the browser, not the device name (Phase 8d, Review 3): iOS ignores a volume set from script,
 * so an audio element there always reads back 1.
 */
export function detectCanSetVolume(): boolean {
  if (cachedResult !== null) return cachedResult;
  try {
    const audio = document.createElement('audio');
    audio.volume = 0.5;
    cachedResult = audio.volume === 0.5;
  } catch {
    cachedResult = true;
  }
  return cachedResult;
}

/** For tests: the result is kept for the page's life. */
export function resetCanSetVolumeCache(): void {
  cachedResult = null;
}

// The answer never changes while the page lives, so there is nothing to subscribe to.
const subscribe = () => () => {};
const getServerSnapshot = () => true;

/**
 * True on the server and in the hydration render (the test needs the DOM), then the browser's answer.
 * So the first client render equals the server's.
 */
export function useCanSetVolume(): boolean {
  return useSyncExternalStore(subscribe, detectCanSetVolume, getServerSnapshot);
}
