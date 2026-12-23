"use client";

import React, { useLayoutEffect, useRef } from "react";
import { play, prefersReducedMotion } from "./play";
import { cssSpring } from "@/lib/motion/presets";

/** Where the pill of each tab row was, so the next one can start there. */
const lastPlaces = new WeakMap<Element, { left: number; width: number }>();

/**
 * The pill behind the picked tab. Draw it inside the picked tab only (the tab is `relative`, its row has
 * `data-pill-track`): when another tab is picked, the pill glides over from the old one. It is part of
 * the tab, so it always fits, also after a resize. Give the other tabs `z-[1]`: their words stay above it.
 */
export function GlidePill({ className }: { className: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const pill = ref.current;
    const tab = pill?.parentElement;
    const track = tab?.closest("[data-pill-track]");
    if (!pill || !tab || !track) return;
    const place = { left: tab.offsetLeft, width: tab.offsetWidth };
    const from = lastPlaces.get(track);
    lastPlaces.set(track, place);
    if (!from || !place.width || (from.left === place.left && from.width === place.width) || prefersReducedMotion()) return;
    play(
      pill,
      [
        { transformOrigin: "0 50%", transform: `translateX(${from.left - place.left}px) scaleX(${from.width / place.width})` },
        { transformOrigin: "0 50%", transform: "none" },
      ],
      { id: "pill", ...cssSpring.snappy }
    );
  }, []);
  return <span ref={ref} aria-hidden="true" className={`absolute inset-0 rounded-full pointer-events-none ${className}`} />;
}
