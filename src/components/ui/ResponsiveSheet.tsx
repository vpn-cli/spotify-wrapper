"use client";

import React, { Suspense, useState } from "react";
import type { DrawerPopup, DrawerRoot } from "@base-ui/react/drawer";
import type { SheetBreakpoint } from "@/hooks/useIsBelowBreakpoint";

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

let loadedImpl: React.ComponentType<ResponsiveSheetProps> | null = null;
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

/**
 * Thin shell around Base UI Drawer/Dialog that keeps Base UI out of the initial
 * `/` bundle and avoids mounting closed sheet trees until their first open.
 */
export function ResponsiveSheet(props: ResponsiveSheetProps) {
  const [hasOpened, setHasOpened] = useState(props.open);

  if (props.open && !hasOpened) {
    setHasOpened(true);
  }

  if (!hasOpened) {
    return null;
  }

  if (loadedImpl) {
    const Impl = loadedImpl;
    return <Impl {...props} />;
  }

  return (
    <Suspense fallback={null}>
      <LazyResponsiveSheetImpl {...props} />
    </Suspense>
  );
}
