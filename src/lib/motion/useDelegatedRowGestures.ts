"use client";

import { useEffect } from "react";
import { haptic } from "@/lib/haptics";

export interface RowGestureHandlers {
  onAddToQueue?: () => void;
  onLongPress?: () => void;
}

const rowRegistry = new WeakMap<HTMLElement, RowGestureHandlers>();

export function registerRowGestures(
  el: HTMLElement | null,
  handlers: RowGestureHandlers | null
): void {
  if (!el) return;
  if (handlers && (handlers.onAddToQueue || handlers.onLongPress)) {
    rowRegistry.set(el, handlers);
  } else {
    rowRegistry.delete(el);
  }
}

export function useDelegatedRowGestures(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;

    let swipe: {
      row: HTMLElement;
      targets: HTMLElement[];
      startX: number;
      startY: number;
      rowWidth: number;
      locked: "none" | "horizontal" | "vertical";
      thresholdHit: boolean;
      handlers: RowGestureHandlers;
    } | null = null;

    let longPress: {
      timer: ReturnType<typeof setTimeout>;
      startX: number;
      startY: number;
    } | null = null;

    let suppressNextClick = false;

    const clearLongPress = () => {
      if (longPress) {
        clearTimeout(longPress.timer);
        longPress = null;
      }
    };

    const resetSwipe = () => {
      if (!swipe) return;
      const currentSwipe = swipe;
      swipe = null;
      delete currentSwipe.row.dataset.swiping;
      const icon = currentSwipe.row.querySelector(".mw-row-swipe-icon");
      icon?.remove();
      const shouldSpring = currentSwipe.locked === "horizontal";
      for (const el of currentSwipe.targets) {
        if (shouldSpring) {
          el.classList.add("mw-row-spring-back");
          el.style.transform = "";
          const cleanup = () => {
            el.classList.remove("mw-row-spring-back");
          };
          el.addEventListener("transitionend", cleanup, { once: true });
          setTimeout(cleanup, 220);
        } else {
          el.style.transition = "";
          el.style.transform = "";
        }
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      const row = target?.closest<HTMLElement>('[data-testid="mobile-list-row"]');
      if (!row) return;
      const handlers = rowRegistry.get(row);
      if (!handlers?.onAddToQueue) return;

      const touch = e.touches[0];
      const vw = window.innerWidth || 390;
      if (touch.clientX < 24 || touch.clientX > vw - 24) return;

      const targets = Array.from(row.children).filter(
        (el): el is HTMLElement => el instanceof HTMLElement && !el.classList.contains("mw-row-swipe-icon")
      );

      swipe = {
        row,
        targets,
        startX: touch.clientX,
        startY: touch.clientY,
        rowWidth: row.getBoundingClientRect().width || 360,
        locked: "none",
        thresholdHit: false,
        handlers,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!swipe || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - swipe.startX;
      const dy = touch.clientY - swipe.startY;

      if (swipe.locked === "none") {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
          swipe.locked = "vertical";
          return;
        }
        if (dx > 10 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          swipe.locked = "horizontal";
          clearLongPress();
          for (const el of swipe.targets) {
            el.classList.remove("mw-row-spring-back");
          }
        } else if (dx < -10 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          swipe.locked = "vertical";
          return;
        } else {
          return;
        }
      }

      if (swipe.locked === "horizontal") {
        const clamped = Math.max(0, Math.min(dx, swipe.rowWidth * 0.55));
        const threshold = Math.max(84, swipe.rowWidth / 3);
        if (!swipe.thresholdHit && clamped >= threshold) {
          swipe.thresholdHit = true;
          haptic("grip");
        }
        if (clamped > 8) {
          if (!swipe.row.dataset.swiping) {
            swipe.row.dataset.swiping = "1";
            const badge = document.createElement("div");
            badge.setAttribute("aria-hidden", "true");
            badge.className = "mw-row-swipe-icon absolute inset-y-0 left-0 flex items-center pl-4 text-[var(--color-vibrant)] pointer-events-none";
            badge.innerHTML = '<svg width="20" height="20" aria-hidden="true"><use href="#mw-icon-queue"></use></svg>';
            swipe.row.prepend(badge);
          }
        }
        for (const el of swipe.targets) {
          el.style.transform = `translate3d(${clamped}px, 0, 0)`;
        }
      }
    };

    const onTouchEnd = () => {
      if (!swipe) return;
      const hit = swipe.locked === "horizontal" && swipe.thresholdHit;
      const cb = swipe.handlers.onAddToQueue;
      resetSwipe();
      if (hit) cb?.();
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const mainBtn = target?.closest<HTMLElement>(".mw-row-main");
      if (!mainBtn) return;
      const row = mainBtn.closest<HTMLElement>('[data-testid="mobile-list-row"]');
      if (!row) return;
      const handlers = rowRegistry.get(row);
      if (!handlers?.onLongPress) return;

      clearLongPress();
      suppressNextClick = false;
      const startX = e.clientX;
      const startY = e.clientY;
      const timer = setTimeout(() => {
        longPress = null;
        suppressNextClick = true;
        haptic("grip");
        handlers.onLongPress?.();
      }, 500);
      longPress = { timer, startX, startY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!longPress) return;
      const dx = e.clientX - longPress.startX;
      const dy = e.clientY - longPress.startY;
      if (Math.hypot(dx, dy) > 8) {
        clearLongPress();
      }
    };

    const onClickCapture = (e: MouseEvent) => {
      if (!suppressNextClick) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest(".mw-row-main")) {
        suppressNextClick = false;
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ContextMenu" && !(e.shiftKey && e.key === "F10")) return;
      const target = e.target as HTMLElement | null;
      const mainBtn = target?.closest<HTMLElement>(".mw-row-main");
      if (!mainBtn) return;
      const row = mainBtn.closest<HTMLElement>('[data-testid="mobile-list-row"]');
      const handlers = row ? rowRegistry.get(row) : undefined;
      if (handlers?.onLongPress) {
        e.preventDefault();
        handlers.onLongPress();
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const row = target?.closest<HTMLElement>('[data-testid="mobile-list-row"]');
      if (row && rowRegistry.get(row)?.onLongPress) {
        e.preventDefault();
      }
    };

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: true });
    document.addEventListener("touchend", onTouchEnd, { passive: true });
    document.addEventListener("touchcancel", resetSwipe, { passive: true });
    document.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerup", clearLongPress, { passive: true });
    document.addEventListener("pointercancel", clearLongPress, { passive: true });
    document.addEventListener("click", onClickCapture, true);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("contextmenu", onContextMenu);

    return () => {
      clearLongPress();
      resetSwipe();
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("touchcancel", resetSwipe);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", clearLongPress);
      document.removeEventListener("pointercancel", clearLongPress);
      document.removeEventListener("click", onClickCapture, true);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("contextmenu", onContextMenu);
    };
  }, []);
}
