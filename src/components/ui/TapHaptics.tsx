"use client";

import { useEffect } from "react";
import { canVibrate, haptic, playedHapticWithin, type HapticName } from "@/lib/haptics";

const PRESSABLE = 'button, a[href], [role="button"], [role="tab"], [role="switch"], [role="menuitem"], summary';

/**
 * Gives every button and link a light touch feedback on a phone. A control that plays its own feeling
 * keeps it. `data-haptic="tap"` picks another feeling, `data-haptic="none"` switches it off.
 */
export function TapHaptics() {
  useEffect(() => {
    if (!canVibrate()) return;
    const onClick = (event: MouseEvent) => {
      if ((event as PointerEvent).pointerType !== "touch") return;
      const target = event.target instanceof Element ? event.target.closest(PRESSABLE) : null;
      if (!target) return;
      const wish = target.closest("[data-haptic]")?.getAttribute("data-haptic");
      if (wish === "none") return;
      // After the control's own click handler, which may play something special.
      setTimeout(() => {
        if (!playedHapticWithin(120)) haptic((wish as HapticName | null | undefined) ?? "select");
      }, 0);
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);
  return null;
}
