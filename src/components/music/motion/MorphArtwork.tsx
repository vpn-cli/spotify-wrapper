"use client";

import React, {
  ViewTransition,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { morphStore, type MorphKind } from "@/lib/motion/morphStore";

const SERVER_NULL = () => null;

function isVisibleInContentColumn(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;

  const column = el.closest(".mw-content-column");
  if (!column) return true;
  const colRect = column.getBoundingClientRect();
  if (colRect.width <= 0 || colRect.height <= 0) return false;

  return (
    rect.bottom > colRect.top &&
    rect.top < colRect.bottom &&
    rect.right > colRect.left &&
    rect.left < colRect.right
  );
}

export interface MorphArtworkProps {
  kind: MorphKind;
  entityId: string;
  /** Required on source cards (`kind:id:origin[:index]`). Omit on detail headers (`isTarget`). */
  morphId?: string;
  isTarget?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

/**
 * Wraps only the artwork slot of a card or detail header in React `<ViewTransition>`
 * when it is the active morph source/target, keeping all other cards unnamed.
 */
export function MorphArtwork({
  kind,
  entityId,
  morphId,
  isTarget = false,
  className,
  style,
  children,
}: MorphArtworkProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const hostRef = useRef<HTMLDivElement>(null);
  const [suppressedForOffscreen, setSuppressedForOffscreen] = useState(false);

  const activeSnapshot = useSyncExternalStore(
    morphStore.subscribe,
    useCallback(() => {
      const current = morphStore.getSnapshot();
      if (!current) return null;
      if (isTarget) {
        return current.kind === kind && current.entityId === entityId ? current.vtName : null;
      }
      return morphId && current.morphId === morphId ? current.vtName : null;
    }, [isTarget, kind, entityId, morphId]),
    SERVER_NULL
  );

  useLayoutEffect(() => {
    if (!activeSnapshot || isTarget || prefersReducedMotion) {
      if (suppressedForOffscreen) setSuppressedForOffscreen(false);
      return;
    }
    const el = hostRef.current;
    if (el && !isVisibleInContentColumn(el)) {
      setSuppressedForOffscreen(true);
    } else if (suppressedForOffscreen) {
      setSuppressedForOffscreen(false);
    }
  }, [activeSnapshot, isTarget, prefersReducedMotion, suppressedForOffscreen]);

  const activeName =
    !prefersReducedMotion && activeSnapshot && !suppressedForOffscreen
      ? activeSnapshot
      : undefined;

  return (
    <ViewTransition
      name={activeName}
      share={activeName ? "mw-vt-morph" : undefined}
      default="none"
    >
      <div
        ref={hostRef}
        data-morph-id={!isTarget ? morphId : undefined}
        className={className}
        style={style}
      >
        {children}
      </div>
    </ViewTransition>
  );
}
