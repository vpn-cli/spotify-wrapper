"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useIsBelowBreakpoint, type SheetBreakpoint } from "@/hooks/useIsBelowBreakpoint";
import { useOverlayLayer } from "@/context/OverlayStackContext";
import { CloseIcon } from "@/components/music/icons";
import { trapTabWithinContainer } from "@/lib/focusTrap";

import {
  captureTapOrigin,
  isBackdropDoubleTap,
  swallowRepeatTriggerTap,
  type TapOrigin,
} from "./tapOrigin";

export interface SheetLoadingSlotState {
  wasShown: boolean;
  wasSettled: boolean;
  tapOrigin?: TapOrigin | null;
  openedAt?: number;
}

export const SheetLoadingContext = createContext<SheetLoadingSlotState | null>(null);

const Z_CLASSES: Record<"modal" | "overlay", string> = {
  modal: "z-(--z-modal)",
  overlay: "z-(--z-overlay)",
};

export interface SheetLoadingShellProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  breakpoint?: SheetBreakpoint;
  zToken?: "modal" | "overlay";
  showHandle?: boolean;
  closeButtonAriaLabel?: string;
  ariaLabel?: string;
  backdropClassName?: string;
  popupClassName?: string;
  headerClassName?: string;
  titleClassName?: string;
  halfHeight?: boolean;
  /** Drawer only: the same full height as ResponsiveSheet's `fullHeight`. */
  fullHeight?: boolean;
}

/**
 * Lightweight plain-CSS sheet shell shown immediately as a Suspense fallback
 * while Base UI / modal chunks download on cold cache or slow connections.
 * Contains backdrop + grab handle + title + skeleton body, handles Escape,
 * backdrop tap, Close button, and CloseWatcher, and signals to the real sheet
 * via SheetLoadingContext so it takes over without replaying its enter animation.
 */
export function SheetLoadingShell({
  open,
  onClose,
  title,
  breakpoint = "sm",
  zToken = "modal",
  showHandle = true,
  closeButtonAriaLabel = "Close modal",
  ariaLabel,
  backdropClassName = "bg-black/55 backdrop-blur-xs",
  popupClassName = "bg-[var(--color-light)] border-2 border-[var(--color-muted)] shadow-xl",
  headerClassName = "px-4 py-3.5 border-b border-[var(--color-muted)]/30 bg-white/50",
  titleClassName = "font-pixel text-body font-bold text-[var(--color-dark)]",
  halfHeight = false,
  fullHeight = false,
}: SheetLoadingShellProps) {
  const isDrawer = useIsBelowBreakpoint(breakpoint);
  const shellId = useId();
  const slotCtx = useContext(SheetLoadingContext);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const tapOriginRef = useRef<TapOrigin | null>(null);
  const openedAtRef = useRef<number>(Date.now());
  const openRef = useRef(open);
  openRef.current = open;
  const dismissedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [isSettledOpen, setIsSettledOpen] = useState(false);

  const requestClose = useCallback(() => {
    dismissedRef.current = true;
    onCloseRef.current();
  }, []);

  const { isTopLayer } = useOverlayLayer(shellId, open, {
    lockBackground: open,
    hideAppShell: open,
    inertAppShell: isSettledOpen,
    useCloseWatcher: open,
    onClose: requestClose,
  });

  useLayoutEffect(() => {
    if (!open) return;
    dismissedRef.current = false;
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      const active = document.activeElement;
      if (active !== document.body && !active.hasAttribute("data-sheet-loading")) {
        previousFocusRef.current = active;
      }
    }
    const origin = captureTapOrigin();
    const now = Date.now();
    tapOriginRef.current = origin;
    openedAtRef.current = now;
    if (slotCtx) {
      slotCtx.wasShown = true;
      slotCtx.tapOrigin = origin;
      slotCtx.openedAt = now;
    }
  }, [open, slotCtx]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      setIsSettledOpen(true);
      if (slotCtx) {
        slotCtx.wasSettled = true;
      }
    }, isDrawer ? 420 : 300);
    return () => window.clearTimeout(timer);
  }, [open, isDrawer, slotCtx]);

  useEffect(() => {
    if (!open) return;
    const el = surfaceRef.current;
    if (el && !el.contains(document.activeElement)) {
      el.focus({ preventScroll: true });
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (!dismissedRef.current && openRef.current) {
        return;
      }
      const prevEl = previousFocusRef.current;
      if (!prevEl || !prevEl.isConnected) return;
      requestAnimationFrame(() => {
        if (!prevEl.isConnected || prevEl.closest("[inert]")) return;
        if (document.querySelector("[data-base-ui-portal]")) return;
        prevEl.focus({ preventScroll: true });
      });
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isTopLayer()) {
        e.preventDefault();
        requestClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isTopLayer, requestClose]);

  const handleBackdropClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target !== e.currentTarget) return;
      if (isBackdropDoubleTap(e.nativeEvent, tapOriginRef.current, openedAtRef.current)) {
        return;
      }
      requestClose();
    },
    [requestClose]
  );

  const handleSurfaceClickCapture = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      // Only while the shell slides in: once settled, a tap at the trigger point is a real tap.
      if (isSettledOpen) return;
      swallowRepeatTriggerTap(e, tapOriginRef.current, openedAtRef.current);
    },
    [isSettledOpen]
  );

  const handleSurfaceAnimationEnd = useCallback(
    (e: React.AnimationEvent<HTMLDivElement>) => {
      if (e.target !== e.currentTarget) return;
      setIsSettledOpen(true);
      if (slotCtx) {
        slotCtx.wasSettled = true;
      }
    },
    [slotCtx]
  );

  const handleSurfaceKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!isTopLayer()) return;
      trapTabWithinContainer(surfaceRef.current, e);
    },
    [isTopLayer]
  );

  if (!open || typeof document === "undefined") {
    return null;
  }

  const zClass = Z_CLASSES[zToken];
  const resolvedAriaLabel = typeof title === "string" ? title : ariaLabel || "Loading sheet";

  const content = (
    <div data-testid="sheet-loading-portal">
      <div
        aria-hidden="true"
        onClick={handleBackdropClick}
        className={`fixed inset-0 min-h-dvh touch-none ${zClass} ${backdropClassName} mw-sheet-backdrop-in`}
      />
      <div
        onClick={handleBackdropClick}
        className={`fixed inset-0 ${zClass} flex ${
          isDrawer
            ? "items-end justify-center touch-none overscroll-none"
            : "items-center justify-center p-4 overflow-y-auto"
        }`}
      >
        <div
          ref={surfaceRef}
          role="dialog"
          aria-modal="true"
          aria-label={resolvedAriaLabel}
          tabIndex={-1}
          data-testid="sheet-loading-shell"
          data-sheet-loading="true"
          onKeyDown={handleSurfaceKeyDown}
          onClickCapture={handleSurfaceClickCapture}
          onAnimationEnd={handleSurfaceAnimationEnd}
          className={
            isDrawer
              ? `relative w-full flex flex-col outline-none overflow-hidden rounded-t-3xl ${
                  fullHeight
                    ? "h-[calc(100dvh-env(safe-area-inset-top)-0.5rem)]"
                    : halfHeight
                      ? "min-h-[50dvh] max-h-[90dvh]"
                      : "max-h-[90dvh]"
                } pb-[env(safe-area-inset-bottom)] mw-sheet-drawer-in ${popupClassName}`
              : `relative w-full max-h-[88dvh] flex flex-col outline-none overflow-hidden rounded-2xl mw-sheet-dialog-in ${popupClassName}`
          }
        >
          <div className={`shrink-0 ${headerClassName}`}>
            {isDrawer && showHandle && (
              <div className="flex justify-center pb-2" aria-hidden="true">
                <div className="w-10 h-1 rounded-full bg-[var(--color-muted)]" />
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <h2 className={titleClassName}>{title}</h2>
              <button
                type="button"
                onClick={requestClose}
                aria-label={closeButtonAriaLabel}
                className={
                  isDrawer
                    ? "mw-btn w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-white/80 border border-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)] shrink-0"
                    : "mw-btn w-8 h-8 min-w-[32px] min-h-[32px] rounded-full bg-white/80 border border-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)] shrink-0"
                }
              >
                <CloseIcon size={isDrawer ? 16 : 15} />
              </button>
            </div>
          </div>

          <div className="p-4 flex flex-col gap-3" aria-busy="true">
            <div className="h-10 rounded-xl bg-[var(--color-muted)]/35 animate-pulse" />
            <div className="h-10 rounded-xl bg-[var(--color-muted)]/25 animate-pulse" />
            <div className="h-10 rounded-xl bg-[var(--color-muted)]/20 animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
