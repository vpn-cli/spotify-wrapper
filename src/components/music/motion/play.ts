/** A plain curve for browsers that don't know `linear()` (iPhone before iOS 17.2). */
const PLAIN_EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

/**
 * Plays an answer to an action on one element and leaves no style behind. An answer that still plays
 * under the same `id` stops first, so a quick second press starts clean. It returns null where the
 * browser can't animate (unit tests).
 */
export function play(
  el: Element | null | undefined,
  frames: Keyframe[],
  { id, ...timing }: KeyframeAnimationOptions & { id: string }
): Animation | null {
  if (!el || typeof el.animate !== "function") return null;
  for (const running of el.getAnimations()) if (running.id === id) running.cancel();
  try {
    return el.animate(frames, { ...timing, id });
  } catch {
    return el.animate(frames, { ...timing, id, easing: PLAIN_EASE });
  }
}

/** A copy of an element that only the eye finds: no ids, no names for tests or screen readers, no focus. */
export function makeGhost(source: HTMLElement): HTMLElement {
  const ghost = source.cloneNode(true) as HTMLElement;
  for (const el of [ghost, ...ghost.querySelectorAll("*")]) {
    el.removeAttribute("id");
    el.removeAttribute("data-testid");
    el.removeAttribute("title");
  }
  ghost.setAttribute("aria-hidden", "true");
  ghost.setAttribute("inert", "");
  ghost.dataset.ghost = "";
  ghost.style.pointerEvents = "none";
  return ghost;
}

/** A short push of an icon in the direction of the press. */
export function nudge(icon: Element | null, direction: 1 | -1): void {
  if (prefersReducedMotion()) return;
  play(
    icon,
    [
      { transform: "none", easing: PLAIN_EASE },
      { transform: `translateX(${direction * 6}px)`, offset: 0.24, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" },
      { transform: "none" },
    ],
    { id: "nudge", duration: 380 }
  );
}

/** One small pop, for a number or an icon that changed. */
export function pop(el: Element | null): void {
  if (prefersReducedMotion()) return;
  play(
    el,
    [
      { transform: "scale(1)", easing: PLAIN_EASE },
      { transform: "scale(1.22)", offset: 0.35, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" },
      { transform: "scale(1)" },
    ],
    { id: "pop", duration: 320 }
  );
}
