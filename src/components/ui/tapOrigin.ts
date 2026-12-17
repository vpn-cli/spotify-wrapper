"use client";

import type { MouseEvent as ReactMouseEvent } from "react";

export interface TapOrigin {
  rect: DOMRect | null;
  point: { x: number; y: number } | null;
  time: number;
}

interface RawTapOrigin {
  rect: DOMRect | null;
  x: number;
  y: number;
  time: number;
}

let lastTapOrigin: RawTapOrigin | null = null;
let tapListenerAttached = false;

export function ensureTapOriginTracker(): void {
  if (tapListenerAttached || typeof document === "undefined") return;
  tapListenerAttached = true;
  document.addEventListener(
    "pointerdown",
    (e: PointerEvent) => {
      const target =
        e.target instanceof Element
          ? e.target.closest('button, a, [role="button"]') ?? e.target
          : null;
      const rect = target instanceof HTMLElement ? target.getBoundingClientRect() : null;
      lastTapOrigin = {
        rect: rect && (rect.width > 0 || rect.height > 0) ? rect : null,
        x: e.clientX,
        y: e.clientY,
        time: Date.now(),
      };
    },
    { capture: true, passive: true }
  );
}

ensureTapOriginTracker();

export function captureTapOrigin(): TapOrigin {
  ensureTapOriginTracker();
  const now = Date.now();
  let capturedRect: DOMRect | null = null;

  if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
    const active = document.activeElement;
    if (
      active !== document.body &&
      !active.hasAttribute("data-sheet-loading") &&
      active.getAttribute("role") !== "dialog"
    ) {
      const r = active.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        capturedRect = r;
      }
    }
  }

  const recentTap = lastTapOrigin && now - lastTapOrigin.time < 500 ? lastTapOrigin : null;
  if (!capturedRect && recentTap?.rect) {
    capturedRect = recentTap.rect;
  }

  return {
    rect: capturedRect,
    point: recentTap ? { x: recentTap.x, y: recentTap.y } : null,
    time: recentTap ? recentTap.time : now,
  };
}

function getEventClientCoords(
  event: Event | MouseEvent | PointerEvent | TouchEvent
): { x: number; y: number } | null {
  if ("clientX" in event && "clientY" in event) {
    if (Number.isFinite(event.clientX) && Number.isFinite(event.clientY)) {
      return { x: event.clientX, y: event.clientY };
    }
  }
  if ("changedTouches" in event && event.changedTouches.length > 0) {
    const t = event.changedTouches[0];
    return { x: t.clientX, y: t.clientY };
  }
  if ("touches" in event && event.touches.length > 0) {
    const t = event.touches[0];
    return { x: t.clientX, y: t.clientY };
  }
  return null;
}

/**
 * Returns true when a backdrop press lands in the opening trigger's area
 * within `windowMs` of opening, preventing accidental double-tap dismissal.
 */
export function isBackdropDoubleTap(
  event: Event | MouseEvent | PointerEvent | TouchEvent | null | undefined,
  origin: TapOrigin | null,
  openedAt: number,
  windowMs = 500
): boolean {
  const elapsed = Date.now() - openedAt;
  if (elapsed >= windowMs || !event) return false;

  if ("detail" in event && typeof event.detail === "number" && event.detail >= 2) {
    return true;
  }

  const coords = getEventClientCoords(event);
  if (!coords) return false;

  const rect = origin?.rect;
  if (
    rect &&
    coords.x >= rect.left - 8 &&
    coords.x <= rect.right + 8 &&
    coords.y >= rect.top - 8 &&
    coords.y <= rect.bottom + 8
  ) {
    return true;
  }

  const pt = origin?.point;
  if (pt && Math.abs(coords.x - pt.x) <= 24 && Math.abs(coords.y - pt.y) <= 24) {
    return true;
  }

  return false;
}

/**
 * Capture-phase click guard for a sheet's surface (8c.4 task 1, F2). A drawer slides up from the
 * bottom, so a repeat tap on a bottom trigger (More) can land on its Close button or content right
 * after opening. Such a tap is swallowed by the same rule as a backdrop double tap.
 * Keyboard clicks (detail 0) always pass.
 */
export function swallowRepeatTriggerTap(
  event: ReactMouseEvent<HTMLElement>,
  origin: TapOrigin | null,
  openedAt: number
): void {
  if (event.detail === 0) return;
  if (isBackdropDoubleTap(event.nativeEvent, origin, openedAt)) {
    event.preventDefault();
    event.stopPropagation();
  }
}
