import type React from "react";

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "a[href]",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return nodes.filter((el) => {
    if (el.hasAttribute("inert") || el.closest("[inert]")) return false;
    if (el.getAttribute("aria-hidden") === "true") return false;
    return el.getClientRects().length > 0;
  });
}

/**
 * Wraps Tab/Shift+Tab navigation at the boundaries of a non-Base-UI modal overlay
 * (such as the mobile Now Playing sheet or mobile Lyrics view) so keyboard focus
 * stays inside the overlay on Chromium and WebKit.
 */
export function trapTabWithinContainer(
  container: HTMLElement | null,
  event: React.KeyboardEvent
): void {
  if (!container || event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) {
    return;
  }

  const focusables = getFocusableElements(container);
  if (focusables.length === 0) {
    event.preventDefault();
    container.focus({ preventScroll: true });
    return;
  }

  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = (typeof document !== "undefined" ? document.activeElement : null) as HTMLElement | null;

  if (!active || !container.contains(active)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus({ preventScroll: true });
    return;
  }

  if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus({ preventScroll: true });
  } else if (event.shiftKey && (active === first || active === container)) {
    event.preventDefault();
    last.focus({ preventScroll: true });
  }
}
