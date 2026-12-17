"use client";

import { useEffect } from "react";

/**
 * Sets `data-hydrated="true"` on <html> once the root has hydrated, so tests
 * can wait for the interactive app instead of the server HTML. Effects run
 * only after the tree commits, so this fires after hydration.
 */
export function HydrationMarker() {
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true";
  }, []);
  return null;
}
