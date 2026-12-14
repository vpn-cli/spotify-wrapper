"use client";

import { useSyncExternalStore } from "react";

export type SheetBreakpoint = "sm" | "lg";

const BREAKPOINT_QUERIES: Record<SheetBreakpoint, string> = {
  sm: "(min-width: 640px)",
  lg: "(min-width: 1024px)",
};

function subscribeQuery(query: string, callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia(query);
  if (mq.addEventListener) {
    mq.addEventListener("change", callback);
    return () => mq.removeEventListener("change", callback);
  }
  mq.addListener(callback);
  return () => mq.removeListener(callback);
}

function getSnapshot(query: string): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return !window.matchMedia(query).matches;
}

function getServerSnapshot(): boolean {
  return false;
}

/**
 * SSR-safe hook returning true when the viewport is below the given Tailwind breakpoint (`sm` or `lg`).
 */
export function useIsBelowBreakpoint(breakpoint: SheetBreakpoint = "sm"): boolean {
  const query = BREAKPOINT_QUERIES[breakpoint];
  return useSyncExternalStore(
    (cb) => subscribeQuery(query, cb),
    () => getSnapshot(query),
    getServerSnapshot
  );
}

export default useIsBelowBreakpoint;
