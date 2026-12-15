"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Drawer, type DrawerPopup, type DrawerRoot } from "@base-ui/react/drawer";
import { Dialog, type DialogPopup, type DialogRoot } from "@base-ui/react/dialog";
import { useIsBelowBreakpoint, type SheetBreakpoint } from "@/hooks/useIsBelowBreakpoint";
import { useOverlayLayer } from "@/context/OverlayStackContext";
import { CloseIcon } from "@/components/music/icons";

export interface ResponsiveSheetHeaderProps {
  Title: React.ComponentType<{ className?: string; children?: React.ReactNode }>;
  Close: React.ComponentType<{
    className?: string;
    disabled?: boolean;
    "aria-label"?: string;
    title?: string;
    children?: React.ReactNode;
  }>;
  isDrawer: boolean;
}

export interface ResponsiveSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenChangeComplete?: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  trigger?: React.ReactElement;
  breakpoint?: SheetBreakpoint;
  snapPoints?: DrawerRoot.Props["snapPoints"];
  snapPoint?: DrawerRoot.Props["snapPoint"];
  onSnapPointChange?: DrawerRoot.Props["onSnapPointChange"];
  snapToSequentialPoints?: boolean;
  initialFocus?: DrawerPopup.Props["initialFocus"];
  /** Focuses this element on mouse/keyboard/pen open, while keeping focus on the popup on touch. */
  initialFocusNonTouch?: React.RefObject<HTMLElement | null>;
  finalFocus?: DrawerPopup.Props["finalFocus"];
  dismissible?: boolean;
  virtualKeyboard?: boolean;
  zToken?: "modal" | "overlay";
  showHandle?: boolean;
  showCloseButton?: boolean;
  closeButtonAriaLabel?: string;
  ariaLabel?: string;
  backdropClassName?: string;
  popupClassName?: string;
  headerClassName?: string;
  titleClassName?: string;
  bodyClassName?: string;
  /** Optional custom header renderer inside the non-scrolling header area. Must render `Title`. */
  renderHeader?: (parts: ResponsiveSheetHeaderProps) => React.ReactNode;
  /** Optional toolbar rendered below the header and above the scrollable body. */
  toolbar?: React.ReactNode;
  /** Whether ResponsiveSheet's body container handles scrolling. Set false when children provide their own inner scroll container. */
  scrollableBody?: boolean;
  /** Optional nested overlays (e.g. child ResponsiveSheet) rendered inside the root for Base UI nesting. */
  nestedOverlays?: React.ReactNode;
}

const SHEET_EASE = "ease-(--ease-sheet)";

const Z_CLASSES: Record<"modal" | "overlay", string> = {
  modal: "z-(--z-modal)",
  overlay: "z-(--z-overlay)",
};

export function ResponsiveSheet({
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
}: ResponsiveSheetProps) {
  const isDrawer = useIsBelowBreakpoint(breakpoint);
  const sheetId = useId();
  const popupRef = useRef<HTMLDivElement>(null);

  const [isExiting, setIsExiting] = useState(false);
  const wasOpenRef = useRef(open);

  useEffect(() => {
    if (wasOpenRef.current && !open) {
      setIsExiting(true);
    } else if (open) {
      setIsExiting(false);
    }
    wasOpenRef.current = open;
  }, [open]);

  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  useOverlayLayer(sheetId, open, {
    lockBackground: open || isExiting,
    useCloseWatcher: open && !isDrawer,
    dismissible,
    onClose: () => onOpenChangeRef.current(false),
  });

  const handleDrawerOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: DrawerRoot.ChangeEventDetails) => {
      if (!nextOpen && !dismissible) {
        eventDetails.cancel();
        return;
      }
      onOpenChange(nextOpen);
    },
    [dismissible, onOpenChange]
  );

  const handleDialogOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: DialogRoot.ChangeEventDetails) => {
      if (!nextOpen && !dismissible) {
        eventDetails.cancel();
        return;
      }
      onOpenChange(nextOpen);
    },
    [dismissible, onOpenChange]
  );

  const handleOpenChangeComplete = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        setIsExiting(false);
      }
      onOpenChangeComplete?.(nextOpen);
    },
    [onOpenChangeComplete]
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
    const drawerContent = (
      <Drawer.Portal>
        <Drawer.Backdrop
          className={`fixed inset-0 min-h-dvh touch-none ${zClass} ${backdropClassName} opacity-[calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-[400ms] ${SHEET_EASE} data-[ending-style]:duration-[250ms] data-[swipe-dismiss]:duration-[calc(var(--drawer-swipe-strength,1)*250ms)] data-[swiping]:duration-0 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 motion-reduce:duration-[150ms] motion-reduce:ease-linear`}
        />
        <Drawer.Viewport
          className={`fixed inset-0 ${zClass} flex items-end justify-center ${
            hasSnapPoints ? "touch-none [--bleed:3rem]" : ""
          }`}
        >
          <Drawer.Popup
            ref={popupRef}
            initialFocus={resolvedInitialFocus}
            finalFocus={finalFocus}
            aria-label={ariaLabel}
            className={`group/drawer-popup relative w-full flex flex-col outline-none overflow-hidden rounded-t-3xl ${
              hasSnapPoints
                ? "max-h-[calc(100dvh-1rem)] min-h-0 overflow-visible [padding-bottom:max(0px,calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)))] [transform:translateY(calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)))_scale(calc(1-0.04*var(--nested-drawers,0)))] data-[starting-style]:[padding-bottom:0px] data-[ending-style]:[padding-bottom:0px]"
                : "max-h-[90dvh] pb-[env(safe-area-inset-bottom)] [transform:translateY(var(--drawer-swipe-movement-y,0px))_scale(calc(1-0.04*var(--nested-drawers,0)))]"
            } origin-[50%_100%] transition-[transform,opacity] duration-[400ms] ${SHEET_EASE} data-[ending-style]:duration-[250ms] data-[swipe-dismiss]:duration-[calc(var(--drawer-swipe-strength,1)*250ms)] data-[swiping]:duration-0 data-[swiping]:select-none data-[nested-drawer-swiping]:duration-0 data-[nested-drawer-open]:opacity-90 data-[starting-style]:translate-y-full data-[ending-style]:translate-y-full motion-reduce:transition-opacity motion-reduce:duration-[150ms] motion-reduce:ease-linear motion-reduce:data-[starting-style]:translate-y-0 motion-reduce:data-[ending-style]:translate-y-0 motion-reduce:data-[starting-style]:opacity-0 motion-reduce:data-[ending-style]:opacity-0 ${popupClassName}`}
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
                      className="mw-btn w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-white/80 border border-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)] disabled:opacity-50 shrink-0"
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
        </Drawer.Viewport>
      </Drawer.Portal>
    );

    return (
      <Drawer.Root
        open={open}
        onOpenChange={handleDrawerOpenChange}
        onOpenChangeComplete={handleOpenChangeComplete}
        disablePointerDismissal={!dismissible}
        snapPoints={snapPoints}
        snapPoint={snapPoint}
        onSnapPointChange={onSnapPointChange}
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
      onOpenChange={handleDialogOpenChange}
      onOpenChangeComplete={handleOpenChangeComplete}
      disablePointerDismissal={!dismissible}
    >
      {trigger && <Dialog.Trigger render={trigger} />}
      <Dialog.Portal>
        <Dialog.Backdrop
          className={`fixed inset-0 min-h-dvh touch-none ${zClass} ${backdropClassName} transition-opacity duration-[250ms] ${SHEET_EASE} data-[ending-style]:duration-[200ms] data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 motion-reduce:duration-[150ms] motion-reduce:ease-linear`}
        />
        <Dialog.Viewport className={`fixed inset-0 ${zClass} flex items-center justify-center p-4 overflow-y-auto`}>
          <Dialog.Popup
            ref={popupRef}
            initialFocus={resolvedInitialFocus as DialogPopup.Props["initialFocus"]}
            finalFocus={finalFocus as DialogPopup.Props["finalFocus"]}
            aria-label={ariaLabel}
            className={`relative w-full max-h-[88dvh] flex flex-col outline-none overflow-hidden rounded-2xl [transform:translateY(calc(12px*var(--nested-dialogs,0)))_scale(calc(1-0.04*var(--nested-dialogs,0)))] transition-[transform,opacity] duration-[280ms] ${SHEET_EASE} data-[ending-style]:duration-[200ms] data-[nested-dialog-open]:opacity-90 data-[starting-style]:opacity-0 data-[starting-style]:scale-95 data-[ending-style]:opacity-0 data-[ending-style]:scale-95 motion-reduce:transition-opacity motion-reduce:duration-[150ms] motion-reduce:ease-linear motion-reduce:data-[starting-style]:scale-100 motion-reduce:data-[ending-style]:scale-100 ${popupClassName}`}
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
