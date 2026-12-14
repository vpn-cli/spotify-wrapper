"use client";

import { useEffect, type RefObject } from "react";

const barHeights = new Map<string, number>();

function syncMobileBottomOffset() {
  if (typeof document === "undefined") return;
  let total = 0;
  for (const h of barHeights.values()) {
    total += h;
  }
  document.documentElement.style.setProperty("--mobile-bottom-offset", `${Math.round(total)}px`);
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
      syncMobileBottomOffset();
      return;
    }

    const measure = () => {
      const rectHeight = el.getBoundingClientRect().height;
      const height = rectHeight > 0 ? rectHeight : el.offsetHeight || 0;
      barHeights.set(key, height);
      syncMobileBottomOffset();
    };

    measure();

    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => {
        ro.disconnect();
        barHeights.set(key, 0);
        syncMobileBottomOffset();
      };
    }

    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      barHeights.set(key, 0);
      syncMobileBottomOffset();
    };
  }, [key, ref, enabled]);
}
