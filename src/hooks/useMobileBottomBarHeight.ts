"use client";

import { useEffect, useState, type RefObject } from "react";

const barHeights = new Map<string, number>();
let lastWrittenPx = "138px";
let syncRafId: number | null = null;
const listeners = new Set<(px: string) => void>();

function flushMobileBottomOffset() {
  syncRafId = null;
  let total = 0;
  for (const h of barHeights.values()) {
    total += h;
  }
  const nextPx = `${Math.round(total)}px`;
  if (nextPx !== lastWrittenPx) {
    lastWrittenPx = nextPx;
    for (const cb of listeners) {
      cb(nextPx);
    }
  }
}

export function useMobileBottomOffset(): string {
  const [offset, setOffset] = useState(lastWrittenPx);
  useEffect(() => {
    setOffset(lastWrittenPx);
    listeners.add(setOffset);
    return () => {
      listeners.delete(setOffset);
    };
  }, []);
  return offset;
}

function scheduleSyncMobileBottomOffset() {
  if (typeof window === "undefined") return;
  if (typeof window.requestAnimationFrame === "function") {
    if (syncRafId === null) {
      syncRafId = window.requestAnimationFrame(flushMobileBottomOffset);
    }
    return;
  }
  flushMobileBottomOffset();
}

/**
 * Reports an element's rendered height into the shared `--mobile-bottom-offset` CSS variable
 * so bottom-anchored banners clear MobileBottomNav + MobileMiniPlayer dynamically.
 */
export function useReportMobileBottomBarHeight(
  key: "miniPlayer" | "bottomNav",
  ref: RefObject<HTMLElement | null>,
  enabled = true
) {
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) {
      barHeights.set(key, 0);
      scheduleSyncMobileBottomOffset();
      return;
    }

    const updateHeight = (height: number) => {
      const normalized = height > 0 ? height : 0;
      if (barHeights.get(key) === normalized) return;
      barHeights.set(key, normalized);
      scheduleSyncMobileBottomOffset();
    };

    const measure = () => {
      const rectHeight = el.getBoundingClientRect().height;
      updateHeight(rectHeight > 0 ? rectHeight : el.offsetHeight || 0);
    };

    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver((entries) => {
        const entry = entries[0];
        const borderSize = entry?.borderBoxSize?.[0]?.blockSize;
        if (typeof borderSize === "number" && borderSize > 0) {
          updateHeight(borderSize);
        } else {
          measure();
        }
      });
      ro.observe(el);
      return () => {
        ro.disconnect();
        barHeights.set(key, 0);
        scheduleSyncMobileBottomOffset();
      };
    }

    // Synchronous fallback when ResizeObserver is unavailable (e.g., jsdom tests).
    const rectHeight = el.getBoundingClientRect().height;
    const initialHeight = rectHeight > 0 ? rectHeight : el.offsetHeight || 0;
    barHeights.set(key, initialHeight > 0 ? initialHeight : 0);
    flushMobileBottomOffset();
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      barHeights.set(key, 0);
      flushMobileBottomOffset();
    };
  }, [key, ref, enabled]);
}
