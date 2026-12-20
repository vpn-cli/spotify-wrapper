"use client";

import React, { Suspense, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DrawerPopup, DrawerRoot } from "@base-ui/react/drawer";
import type { SheetBreakpoint } from "@/hooks/useIsBelowBreakpoint";
import {
  SheetLoadingContext,
  SheetLoadingShell,
  type SheetLoadingSlotState,
} from "./SheetLoadingShell";
import type { TapOrigin } from "./tapOrigin";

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
  /** Drawer only: the sheet opens at full height (to 8px under the top safe area), with no snap points. */
  fullHeight?: boolean;
  /**
   * Drawer only: the sheet and its dim layer end this many px above the bottom of the screen, so a bar
   * below them (the bottom navigation) stays in view. A tap on that strip closes the sheet.
   */
  bottomInsetPx?: number;
}

const DRAWER_CSS_PROPERTIES = [
  { name: "--drawer-swipe-movement-x", syntax: "<length>", inherits: false, initialValue: "0px" },
  { name: "--drawer-swipe-movement-y", syntax: "<length>", inherits: false, initialValue: "0px" },
  { name: "--drawer-snap-point-offset", syntax: "<length>", inherits: false, initialValue: "0px" },
  { name: "--drawer-swipe-progress", syntax: "<number>", inherits: false, initialValue: "0" },
  { name: "--drawer-swipe-strength", syntax: "<number>", inherits: false, initialValue: "1" },
] as const;

let drawerPropsRegistered = false;

function preRegisterDrawerProperties(): void {
  if (drawerPropsRegistered || typeof CSS === "undefined" || !("registerProperty" in CSS)) {
    return;
  }
  drawerPropsRegistered = true;
  for (const prop of DRAWER_CSS_PROPERTIES) {
    try {
      CSS.registerProperty(prop);
    } catch {
      /* ignore already-registered */
    }
  }
}

export interface ResponsiveSheetInternalProps extends ResponsiveSheetProps {
  /** True when SheetLoadingShell was already settled open before takeover. */
  initialSettled?: boolean;
  initialTapOrigin?: TapOrigin | null;
  initialOpenedAt?: number;
}

let loadedImpl: React.ComponentType<ResponsiveSheetInternalProps> | null = null;
let preloadPromise: Promise<void> | null = null;

/**
 * Preloads the dynamically split Base UI sheet implementation chunk after first paint
 * and pre-registers Base UI's --drawer-* properties so first open has no chunk delay
 * or document-wide PropertyRegistration style invalidation on tap.
 */
export function preloadResponsiveSheet(): Promise<void> {
  if (loadedImpl) {
    preRegisterDrawerProperties();
    return Promise.resolve();
  }
  if (!preloadPromise) {
    preloadPromise = import("./ResponsiveSheetImpl").then((mod) => {
      loadedImpl = mod.ResponsiveSheetImpl;
      preRegisterDrawerProperties();
    });
  }
  return preloadPromise;
}

const LazyResponsiveSheetImpl = React.lazy(() =>
  import("./ResponsiveSheetImpl").then((mod) => {
    loadedImpl = mod.ResponsiveSheetImpl;
    return { default: mod.ResponsiveSheetImpl };
  })
);

function PreloadedResponsiveSheet({
  Impl,
  props,
  slotState,
}: {
  Impl: React.ComponentType<ResponsiveSheetInternalProps>;
  props: ResponsiveSheetProps;
  slotState: SheetLoadingSlotState;
}) {
  // Snapshot on mount whether SheetLoadingShell was already shown for this open cycle.
  const [enteredFromFallback] = useState(() => slotState.wasShown);
  const [initialSettled] = useState(() => slotState.wasSettled);
  const [initialTapOrigin] = useState(() => slotState.tapOrigin ?? null);
  const [initialOpenedAt] = useState(() => slotState.openedAt);
  // Post-preload first open starts false -> flips true in useLayoutEffect so Base UI
  // applies data-starting-style and plays the enter transition once.
  // When taking over from SheetLoadingShell, mount open={true} directly so Base UI's
  // animateInitialOpen=false skips data-starting-style and avoids a double enter animation.
  const [enteredOpen, setEnteredOpen] = useState(
    () => !props.open || enteredFromFallback
  );

  useLayoutEffect(() => {
    if (!enteredOpen && props.open) {
      setEnteredOpen(true);
    }
  }, [enteredOpen, props.open]);

  useEffect(() => {
    if (!props.open) {
      slotState.wasShown = false;
      slotState.wasSettled = false;
      slotState.tapOrigin = null;
      slotState.openedAt = undefined;
    }
  }, [props.open, slotState]);

  const effectiveOpen = enteredOpen ? props.open : false;

  return (
    <Impl
      {...props}
      open={effectiveOpen}
      initialSettled={enteredFromFallback ? initialSettled : false}
      initialTapOrigin={enteredFromFallback ? initialTapOrigin : undefined}
      initialOpenedAt={enteredFromFallback ? initialOpenedAt : undefined}
    />
  );
}

/**
 * Thin shell around Base UI Drawer/Dialog that keeps Base UI out of the initial
 * `/` bundle and renders an instant plain-CSS loading shell while chunks download.
 */
export function ResponsiveSheet(props: ResponsiveSheetProps) {
  const parentSlot = useContext(SheetLoadingContext);
  const localSlotRef = useRef<SheetLoadingSlotState>({ wasShown: false, wasSettled: false });
  const slotState = parentSlot ?? localSlotRef.current;

  const [hasOpened, setHasOpened] = useState(props.open);

  if (props.open && !hasOpened) {
    setHasOpened(true);
  }

  if (!props.open && !loadedImpl) {
    slotState.wasShown = false;
    slotState.wasSettled = false;
    return null;
  }

  if (!hasOpened) {
    return null;
  }

  if (loadedImpl) {
    return (
      <PreloadedResponsiveSheet
        Impl={loadedImpl}
        props={props}
        slotState={slotState}
      />
    );
  }

  return (
    <SheetLoadingContext.Provider value={slotState}>
      <Suspense
        fallback={
          <SheetLoadingShell
            open={props.open}
            onClose={() => props.onOpenChange(false)}
            title={props.title}
            breakpoint={props.breakpoint}
            zToken={props.zToken}
            showHandle={props.showHandle}
            closeButtonAriaLabel={props.closeButtonAriaLabel}
            ariaLabel={props.ariaLabel}
            backdropClassName={props.backdropClassName}
            popupClassName={props.popupClassName}
            headerClassName={props.headerClassName}
            titleClassName={props.titleClassName}
            halfHeight={Boolean(props.snapPoints && props.snapPoints.length > 0)}
            fullHeight={props.fullHeight}
          />
        }
      >
        <LazyResponsiveSheetImpl
          {...props}
          initialSettled={slotState.wasSettled}
          initialTapOrigin={slotState.tapOrigin ?? undefined}
          initialOpenedAt={slotState.openedAt}
        />
      </Suspense>
    </SheetLoadingContext.Provider>
  );
}
