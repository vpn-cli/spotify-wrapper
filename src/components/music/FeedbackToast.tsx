"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useToastStore } from "@/store/toastStore";
import { popoverOut, reducedFade, spring } from "@/lib/motion/presets";
import { useMobileBottomOffset } from "@/hooks/useMobileBottomBarHeight";
import { MomentSticker } from "./MomentSticker";

const AUTO_DISMISS_MS = 4000;

export function FeedbackToast() {
  const toast = useToastStore((s) => s.toast);
  const dismissToast = useToastStore((s) => s.dismissToast);
  const undoToast = useToastStore((s) => s.undoToast);
  const prefersReducedMotion = useReducedMotion();
  const bottomOffset = useMobileBottomOffset();

  const [isPaused, setIsPaused] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const swipeOriginRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!toast || isPaused) return;
    timerRef.current = setTimeout(() => {
      dismissToast(true);
    }, AUTO_DISMISS_MS);
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [toast, isPaused, dismissToast]);

  return (
    <div
      style={{ "--mobile-bottom-offset": bottomOffset } as React.CSSProperties}
      className="fixed inset-x-4 bottom-[calc(var(--mobile-bottom-offset,138px)+16px)] lg:inset-x-auto lg:right-6 lg:bottom-6 z-(--z-toast,90) pointer-events-none flex justify-center lg:justify-end"
    >
      <AnimatePresence mode="wait">
        {toast && (
          <m.div
            key={toast.id}
            role="status"
            aria-live="polite"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, transition: popoverOut }}
            transition={prefersReducedMotion ? reducedFade : spring.snappy}
            onPointerEnter={() => setIsPaused(true)}
            onPointerLeave={() => setIsPaused(false)}
            onFocusCapture={() => setIsPaused(true)}
            onBlurCapture={() => setIsPaused(false)}
            onPointerDown={(e) => {
              setIsPaused(true);
              swipeOriginRef.current = { x: e.clientX, y: e.clientY };
            }}
            onPointerMove={(e) => {
              if (!swipeOriginRef.current) return;
              const dx = e.clientX - swipeOriginRef.current.x;
              const dy = e.clientY - swipeOriginRef.current.y;
              if (Math.abs(dx) > 48 || dy > 36) {
                swipeOriginRef.current = null;
                setIsPaused(false);
                dismissToast(true);
              }
            }}
            onPointerUp={() => {
              swipeOriginRef.current = null;
              setIsPaused(false);
            }}
            className="pointer-events-auto max-w-sm w-full lg:w-auto min-h-[44px] px-4 py-2 rounded-[var(--radius-pill)] bg-[var(--color-dark)] text-[var(--color-bg)] shadow-lg flex items-center justify-between gap-3 border border-white/15"
          >
            {/* The message keeps its height: the sticker is larger than its box. */}
            {toast.sticker && <MomentSticker moment={toast.sticker} size={36} className="-my-2 -ml-1 shrink-0" />}
            <span className="font-pixel text-[length:var(--text-mobile-sm)] font-medium truncate mr-auto">
              {toast.message}
            </span>
            {toast.onUndo && (
              <button
                type="button"
                onClick={() => undoToast()}
                className="min-h-[36px] px-3 rounded-[var(--radius-pill)] bg-[var(--color-vibrant)] text-[var(--on-vibrant)] font-pixel text-[length:var(--text-mobile-sm)] font-semibold shrink-0 hover:opacity-90 active:scale-95 transition-transform"
              >
                Undo
              </button>
            )}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
