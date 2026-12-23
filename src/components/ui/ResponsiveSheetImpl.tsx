"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Drawer, type DrawerPopup, type DrawerRoot } from "@base-ui/react/drawer";
import { Dialog, type DialogPopup, type DialogRoot } from "@base-ui/react/dialog";
import { useIsBelowBreakpoint } from "@/hooks/useIsBelowBreakpoint";
import { useIsLayerCovered, useOverlayLayer } from "@/context/OverlayStackContext";
import { CloseIcon } from "@/components/music/icons";
import { haptic } from "@/lib/haptics";
import { trapTabWithinContainer } from "@/lib/focusTrap";
import type { ResponsiveSheetInternalProps } from "./ResponsiveSheet";
import { captureTapOrigin, isBackdropDoubleTap, swallowRepeatTriggerTap, type TapOrigin } from "./tapOrigin";

const SHEET_EASE = "ease-(--ease-sheet)";

const Z_CLASSES: Record<"modal" | "overlay", string> = {
  modal: "z-(--z-modal)",
  overlay: "z-(--z-overlay)",
};

export function ResponsiveSheetImpl({
  open,
  onOpenChange,
  onOpenChangeComplete,
  title,
  description,
  children,
  footer,
  trigger,
  breakpoint = "sm",
  snapPoints,
  snapPoint,
  onSnapPointChange,
  snapToSequentialPoints,
  initialFocus,
  initialFocusNonTouch,
  finalFocus,
  dismissible = true,
  virtualKeyboard = false,
  zToken = "modal",
  showHandle = true,
  showCloseButton = true,
  closeButtonAriaLabel = "Close modal",
  ariaLabel,
  backdropClassName = "bg-black/55 backdrop-blur-xs",
  popupClassName = "bg-[var(--color-light)] border-2 border-[var(--color-muted)] shadow-xl",
  headerClassName = "px-4 py-3.5 border-b border-[var(--color-muted)]/30 bg-white/50",
  titleClassName = "font-pixel text-body font-bold text-[var(--color-dark)]",
  bodyClassName = "p-4",
  renderHeader,
  toolbar,
  scrollableBody = true,
  nestedOverlays,
  fullHeight = false,
  bottomInsetPx = 0,
  initialSettled = false,
  initialTapOrigin,
  initialOpenedAt,
}: ResponsiveSheetInternalProps) {
  const isDrawer = useIsBelowBreakpoint(breakpoint);
  const sheetId = useId();
  const popupRef = useRef<HTMLDivElement>(null);
  const isLayerCovered = useIsLayerCovered(sheetId);

  const [prevOpen, setPrevOpen] = useState(open);
  const [isExiting, setIsExiting] = useState(false);
  const [isSettledOpen, setIsSettledOpen] = useState(initialSettled && open);
  const openedAtRef = useRef<number>(open ? performance.now() : 0);
  const openedAtWallRef = useRef<number>(initialOpenedAt ?? (open ? Date.now() : 0));
  const tapOriginRef = useRef<TapOrigin | null>(initialTapOrigin ?? null);
  const prevLayoutOpenRef = useRef(false);
  const settleFrameRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  const clearPendingSettle = useCallback(() => {
    if (settleFrameRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(settleFrameRef.current);
      settleFrameRef.current = null;
    }
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return clearPendingSettle;
  }, [clearPendingSettle]);

  if (open !== prevOpen) {
    setPrevOpen(open);
    setIsExiting(!open);
    if (open) {
      openedAtRef.current = performance.now();
    }
  }

  useLayoutEffect(() => {
    const wasOpen = prevLayoutOpenRef.current;
    prevLayoutOpenRef.current = open;
    if (!open) {
      openedAtWallRef.current = 0;
      tapOriginRef.current = null;
      return;
    }
    if (!wasOpen) {
      tapOriginRef.current = initialTapOrigin ?? captureTapOrigin();
      openedAtWallRef.current = initialOpenedAt ?? Date.now();
    }
  }, [open, initialTapOrigin, initialOpenedAt]);

  useEffect(() => {
    if (!open) {
      clearPendingSettle();
    }
  }, [open, clearPendingSettle]);

  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  const { isTopLayer } = useOverlayLayer(sheetId, open, {
    lockBackground: open || isExiting,
    hideAppShell: open || isExiting,
    inertAppShell: isSettledOpen,
    useCloseWatcher: open && !isDrawer,
    dismissible,
    onClose: () => onOpenChangeRef.current(false),
  });

  // Base UI's focus guards send focus back into the sheet one frame after Tab reaches them, so a
  // second Tab in that frame left the sheet. Wrapping at the first and last stop on keydown keeps
  // focus inside in the same frame. A nested sheet's keys bubble here through React: only the top
  // sheet wraps, and only keys from inside its own popup.
  const handlePopupKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      const popup = popupRef.current;
      if (e.defaultPrevented || !popup || !popup.contains(e.target as Node) || !isTopLayer()) return;
      trapTabWithinContainer(popup, e);
    },
    [isTopLayer]
  );

  // A repeat tap can only land on something that slid under the finger while the sheet opens.
  // Once it has settled open, a tap at the trigger point is a real tap (e.g. Cancel).
  const handlePopupClickCapture = useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (isSettledOpen) return;
    swallowRepeatTriggerTap(e, tapOriginRef.current, openedAtWallRef.current);
  }, [isSettledOpen]);

  const shouldCancelOpenChange = useCallback(
    (nextOpen: boolean, reason: string, event: Event) => {
      if (!nextOpen && !dismissible) return true;
      if (!nextOpen && reason === "outside-press") {
        return isBackdropDoubleTap(event, tapOriginRef.current, openedAtWallRef.current);
      }
      return false;
    },
    [dismissible]
  );

  const handleDrawerOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: DrawerRoot.ChangeEventDetails) => {
      if (shouldCancelOpenChange(nextOpen, eventDetails.reason, eventDetails.event)) {
        eventDetails.cancel();
        return;
      }
      if (!nextOpen) {
        haptic("select");
      }
      onOpenChange(nextOpen);
    },
    [shouldCancelOpenChange, onOpenChange]
  );

  const handleSnapPointChange = useCallback(
    (
      nextSnapPoint: Parameters<NonNullable<DrawerRoot.Props["onSnapPointChange"]>>[0],
      eventDetails: DrawerRoot.SnapPointChangeEventDetails
    ) => {
      haptic("select");
      onSnapPointChange?.(nextSnapPoint, eventDetails);
    },
    [onSnapPointChange]
  );

  const handleDialogOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: DialogRoot.ChangeEventDetails) => {
      if (shouldCancelOpenChange(nextOpen, eventDetails.reason, eventDetails.event)) {
        eventDetails.cancel();
        return;
      }
      onOpenChange(nextOpen);
    },
    [shouldCancelOpenChange, onOpenChange]
  );

  const handleOpenChangeComplete = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        const elapsed = performance.now() - openedAtRef.current;
        if (elapsed >= 100 || typeof requestAnimationFrame !== "function") {
          setIsSettledOpen(true);
        } else {
          // When mounted already open (0ms CSS transition), wait until after frame 1 paints
          // so inert style recalc never lands on tap-to-first-frame.
          clearPendingSettle();
          settleFrameRef.current = requestAnimationFrame(() => {
            settleFrameRef.current = null;
            settleTimerRef.current = window.setTimeout(() => {
              settleTimerRef.current = null;
              setIsSettledOpen(true);
            }, 0);
          });
        }
      } else {
        clearPendingSettle();
        setIsExiting(false);
        setIsSettledOpen(false);
      }
      onOpenChangeComplete?.(nextOpen);
    },
    [clearPendingSettle, onOpenChangeComplete]
  );

  const resolvedInitialFocus = initialFocusNonTouch
    ? ((openType: "mouse" | "touch" | "pen" | "keyboard" | "") => {
        if (openType === "touch") {
          return popupRef.current;
        }
        return initialFocusNonTouch.current ?? popupRef.current;
      })
    : initialFocus;

  const zClass = Z_CLASSES[zToken];
  const hasSnapPoints = Boolean(snapPoints && snapPoints.length > 0);

  if (isDrawer) {
    const hasBottomInset = bottomInsetPx > 0;
    const drawerPopup = (
          <Drawer.Popup
            ref={popupRef}
            onClickCapture={handlePopupClickCapture}
            onKeyDown={handlePopupKeyDown}
            initialFocus={resolvedInitialFocus}
            finalFocus={finalFocus}
            aria-label={ariaLabel}
            // With a bottom inset the sheet's top edge stays where it is without one (90dvh from the
            // screen bottom): the sheet gets shorter by the inset and its content scrolls. So the dim
            // strip above it stays tall enough to tap, also on short screens.
            style={
              hasBottomInset
                ? {
                    paddingBottom: 0,
                    ...(hasSnapPoints || fullHeight ? {} : { maxHeight: `calc(90dvh - ${bottomInsetPx}px)` }),
                  }
                : undefined
            }
            // The slide in and out uses the `translate` property (Tailwind 4's translate-y-full), so the
            // transition list names `translate` as well as `transform`; without it the sheet jumped.
            className={`group/drawer-popup relative w-full flex flex-col outline-none overflow-hidden rounded-t-3xl ${
              hasSnapPoints
                ? "max-h-[calc(100dvh-1rem)] min-h-0 overflow-visible [padding-bottom:max(0px,calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)))] [transform:translateY(calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)))_scale(calc(1-0.04*var(--nested-drawers,0)))] data-[starting-style]:[padding-bottom:0px] data-[ending-style]:[padding-bottom:0px]"
                : `${
                    fullHeight
                      ? "h-[calc(100dvh-env(safe-area-inset-top)-0.5rem)]"
                      : "max-h-[90dvh]"
                  } pb-[env(safe-area-inset-bottom)] [transform:translateY(var(--drawer-swipe-movement-y,0px))_scale(calc(1-0.04*var(--nested-drawers,0)))]`
            } origin-[50%_100%] transition-[transform,translate,opacity] duration-[400ms] ${SHEET_EASE} data-[ending-style]:duration-[250ms] data-[swipe-dismiss]:duration-[calc(var(--drawer-swipe-strength,1)*250ms)] data-[swiping]:duration-0 data-[swiping]:select-none data-[nested-drawer-swiping]:duration-0 data-[nested-drawer-open]:opacity-90 data-[starting-style]:translate-y-full data-[ending-style]:translate-y-full motion-reduce:transition-opacity motion-reduce:duration-[150ms] motion-reduce:ease-linear motion-reduce:data-[starting-style]:translate-y-0 motion-reduce:data-[ending-style]:translate-y-0 motion-reduce:data-[starting-style]:opacity-0 motion-reduce:data-[ending-style]:opacity-0 ${popupClassName}`}
          >
            {/* Header / Drag Handle */}
            <div className={`shrink-0 touch-none select-none ${hasSnapPoints ? "rounded-t-[calc(1.5rem-3px)] overflow-hidden" : ""} ${headerClassName}`}>
              {showHandle && (
                <div className="flex justify-center pb-2" aria-hidden="true">
                  <div className="w-10 h-1 rounded-full bg-[var(--color-muted)]" />
                </div>
              )}
              {renderHeader ? (
                renderHeader({
                  Title: Drawer.Title,
                  Close: Drawer.Close,
                  isDrawer: true,
                })
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <Drawer.Title className={titleClassName}>{title}</Drawer.Title>
                  {showCloseButton && (
                    <Drawer.Close
                      disabled={!dismissible}
                      aria-label={closeButtonAriaLabel}
                      className="mw-btn w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-white/80 border border-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)] disabled:opacity-50 shrink-0"
                    >
                      <CloseIcon size={16} />
                    </Drawer.Close>
                  )}
                </div>
              )}
              {description && (
                <Drawer.Description className="font-pixel text-caption text-[var(--color-text-muted)] mt-1">
                  {description}
                </Drawer.Description>
              )}
            </div>

            {toolbar && <div className="shrink-0">{toolbar}</div>}

            <Drawer.Content
              className={`flex-1 min-h-0 ${
                scrollableBody
                  ? "overflow-y-auto overscroll-contain custom-scrollbar touch-auto"
                  : "flex flex-col overflow-hidden"
              } ${bodyClassName}`}
            >
              {children}
            </Drawer.Content>

            {footer && (
              <div className={hasSnapPoints ? "shrink-0 pb-[env(safe-area-inset-bottom)]" : "shrink-0"}>
                {footer}
              </div>
            )}

            {hasSnapPoints && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-full h-[3rem] bg-[inherit]"
              />
            )}
          </Drawer.Popup>
    );
    const drawerContent = (
      <Drawer.Portal>
        <Drawer.Backdrop
          data-sheet-backdrop=""
          style={hasBottomInset ? { bottom: bottomInsetPx, minHeight: 0 } : undefined}
          className={`fixed inset-0 min-h-dvh touch-none ${zClass} ${backdropClassName} opacity-[calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-[400ms] ${SHEET_EASE} data-[ending-style]:duration-[250ms] data-[swipe-dismiss]:duration-[calc(var(--drawer-swipe-strength,1)*250ms)] data-[swiping]:duration-0 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 motion-reduce:duration-[150ms] motion-reduce:ease-linear`}
        />
        <Drawer.Viewport
          inert={isExiting || isLayerCovered ? true : undefined}
          style={hasBottomInset ? { paddingBottom: bottomInsetPx } : undefined}
          className={`fixed inset-0 ${zClass} flex items-end justify-center touch-none overscroll-none ${
            hasSnapPoints ? "[--bleed:3rem]" : ""
          }`}
        >
          {hasBottomInset ? (
            // The sheet slides out from behind the bar below it: this box clips it at the bar's top edge.
            <div className="relative w-full h-full flex items-end justify-center overflow-hidden">
              {drawerPopup}
            </div>
          ) : (
            drawerPopup
          )}
        </Drawer.Viewport>
      </Drawer.Portal>
    );

    return (
      <Drawer.Root
        open={open}
        modal="trap-focus"
        onOpenChange={handleDrawerOpenChange}
        onOpenChangeComplete={handleOpenChangeComplete}
        disablePointerDismissal={!dismissible}
        snapPoints={snapPoints}
        snapPoint={snapPoint}
        onSnapPointChange={handleSnapPointChange}
        snapToSequentialPoints={snapToSequentialPoints}
      >
        {trigger && <Drawer.Trigger render={trigger} />}
        {virtualKeyboard ? (
          <Drawer.VirtualKeyboardProvider>{drawerContent}</Drawer.VirtualKeyboardProvider>
        ) : (
          drawerContent
        )}
        {nestedOverlays}
      </Drawer.Root>
    );
  }

  return (
    <Dialog.Root
      open={open}
      modal="trap-focus"
      onOpenChange={handleDialogOpenChange}
      onOpenChangeComplete={handleOpenChangeComplete}
      disablePointerDismissal={!dismissible}
    >
      {trigger && <Dialog.Trigger render={trigger} />}
      <Dialog.Portal>
        <Dialog.Backdrop
          className={`fixed inset-0 min-h-dvh touch-none ${zClass} ${backdropClassName} transition-opacity duration-[250ms] ${SHEET_EASE} data-[ending-style]:duration-[200ms] data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 motion-reduce:duration-[150ms] motion-reduce:ease-linear`}
        />
        <Dialog.Viewport
          inert={isExiting || isLayerCovered ? true : undefined}
          className={`fixed inset-0 ${zClass} flex items-center justify-center p-4 overflow-y-auto`}
        >
          <Dialog.Popup
            ref={popupRef}
            onClickCapture={handlePopupClickCapture}
            onKeyDown={handlePopupKeyDown}
            initialFocus={resolvedInitialFocus as DialogPopup.Props["initialFocus"]}
            finalFocus={finalFocus as DialogPopup.Props["finalFocus"]}
            aria-label={ariaLabel}
            // The zoom in and out uses the `scale` property (Tailwind 4's scale-95), so the transition
            // list names `scale` as well as `transform`; without it the dialog only faded.
            className={`relative w-full max-h-[88dvh] flex flex-col outline-none overflow-hidden rounded-2xl [transform:translateY(calc(12px*var(--nested-dialogs,0)))_scale(calc(1-0.04*var(--nested-dialogs,0)))] transition-[transform,scale,opacity] duration-[280ms] ${SHEET_EASE} data-[ending-style]:duration-[200ms] data-[nested-dialog-open]:opacity-90 data-[starting-style]:opacity-0 data-[starting-style]:scale-95 data-[ending-style]:opacity-0 data-[ending-style]:scale-95 motion-reduce:transition-opacity motion-reduce:duration-[150ms] motion-reduce:ease-linear motion-reduce:data-[starting-style]:scale-100 motion-reduce:data-[ending-style]:scale-100 ${popupClassName}`}
          >
            {/* Header */}
            <div className={`shrink-0 ${headerClassName}`}>
              {renderHeader ? (
                renderHeader({
                  Title: Dialog.Title,
                  Close: Dialog.Close,
                  isDrawer: false,
                })
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <Dialog.Title className={titleClassName}>{title}</Dialog.Title>
                  {showCloseButton && (
                    <Dialog.Close
                      disabled={!dismissible}
                      aria-label={closeButtonAriaLabel}
                      className="mw-btn w-8 h-8 min-w-[32px] min-h-[32px] rounded-full bg-white/80 border border-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)] disabled:opacity-50 shrink-0"
                    >
                      <CloseIcon size={15} />
                    </Dialog.Close>
                  )}
                </div>
              )}
              {description && (
                <Dialog.Description className="font-pixel text-caption text-[var(--color-text-muted)] mt-1">
                  {description}
                </Dialog.Description>
              )}
            </div>

            {toolbar && <div className="shrink-0">{toolbar}</div>}

            <div
              className={`flex-1 min-h-0 ${
                scrollableBody
                  ? "overflow-y-auto overscroll-contain custom-scrollbar"
                  : "flex flex-col overflow-hidden"
              } ${bodyClassName}`}
            >
              {children}
            </div>

            {footer && (
              <div className={hasSnapPoints ? "shrink-0 pb-[env(safe-area-inset-bottom)]" : "shrink-0"}>
                {footer}
              </div>
            )}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
      {nestedOverlays}
    </Dialog.Root>
  );
}
