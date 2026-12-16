"use client";

import { useCallback, useEffect, useRef } from "react";

interface PendingTap<K extends string> {
  key: K;
  element: HTMLElement;
  rect: DOMRect;
  handled: boolean;
  timerId: number | null;
}

export interface DelegatedTapRecoveryOptions<K extends string> {
  containerRef: React.RefObject<HTMLElement | null>;
  getKey: (target: HTMLElement | null) => { key: K; element: HTMLElement } | null;
  onRecover: (key: K, element: HTMLElement) => void;
}

/**
 * Recovers unhandled pointer taps when React 19 temporarily disables delegated
 * events during an async ViewTransition or WebKit retargets clicks mid-transition.
 * Guarantees one tap triggers at most one activation.
 */
export function useDelegatedTapRecovery<K extends string>({
  containerRef,
  getKey,
  onRecover,
}: DelegatedTapRecoveryOptions<K>) {
  const getKeyRef = useRef(getKey);
  getKeyRef.current = getKey;
  const onRecoverRef = useRef(onRecover);
  onRecoverRef.current = onRecover;

  const pendingTapRef = useRef<PendingTap<K> | null>(null);
  const lastRecoveredTapRef = useRef<{ key: K; ts: number } | null>(null);

  useEffect(() => {
    const containerEl = containerRef.current;
    if (!containerEl) return;

    const clearPendingTap = () => {
      if (pendingTapRef.current?.timerId != null) {
        window.clearTimeout(pendingTapRef.current.timerId);
      }
      pendingTapRef.current = null;
    };

    const flushUnhandledTap = () => {
      const pending = pendingTapRef.current;
      if (!pending || pending.handled) {
        clearPendingTap();
        return;
      }
      pending.handled = true;
      const { key, element } = pending;
      clearPendingTap();
      lastRecoveredTapRef.current = { key, ts: performance.now() };
      onRecoverRef.current(key, element);
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const match = getKeyRef.current(event.target as HTMLElement | null);
      if (!match) return;
      lastRecoveredTapRef.current = null;
      clearPendingTap();
      pendingTapRef.current = {
        key: match.key,
        element: match.element,
        rect: match.element.getBoundingClientRect(),
        handled: false,
        timerId: null,
      };
    };

    const handlePointerUp = (event: PointerEvent) => {
      const pending = pendingTapRef.current;
      if (!pending || pending.handled) return;
      const { left, right, top, bottom } = pending.rect;
      const insideButton =
        event.clientX >= left &&
        event.clientX <= right &&
        event.clientY >= top &&
        event.clientY <= bottom;
      if (!insideButton) {
        clearPendingTap();
        return;
      }
      if (pending.timerId != null) {
        window.clearTimeout(pending.timerId);
      }
      pending.timerId = window.setTimeout(flushUnhandledTap, 50);
    };

    const handleDocClick = () => {
      const pending = pendingTapRef.current;
      if (!pending) return;
      if (pending.handled) {
        clearPendingTap();
        return;
      }
      flushUnhandledTap();
    };

    containerEl.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("pointerup", handlePointerUp, true);
    document.addEventListener("pointercancel", clearPendingTap, true);
    document.addEventListener("click", handleDocClick);
    return () => {
      containerEl.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("pointerup", handlePointerUp, true);
      document.removeEventListener("pointercancel", clearPendingTap, true);
      document.removeEventListener("click", handleDocClick);
      clearPendingTap();
    };
  }, [containerRef]);

  const consumeClick = useCallback((key: K): boolean => {
    if (pendingTapRef.current?.key === key) {
      pendingTapRef.current.handled = true;
      if (pendingTapRef.current.timerId != null) {
        window.clearTimeout(pendingTapRef.current.timerId);
      }
      pendingTapRef.current = null;
      lastRecoveredTapRef.current = null;
      return true;
    }
    if (
      lastRecoveredTapRef.current?.key === key &&
      performance.now() - lastRecoveredTapRef.current.ts < 250
    ) {
      lastRecoveredTapRef.current = null;
      return false;
    }
    lastRecoveredTapRef.current = null;
    return true;
  }, []);

  return { consumeClick };
}

/**
 * Single-button tap recovery hook for Back buttons and detail-opening cards.
 */
export function useButtonTapRecovery<T extends HTMLElement = HTMLButtonElement>(
  onActivate: (element: T) => void
) {
  const buttonRef = useRef<T | null>(null);
  const onActivateRef = useRef(onActivate);
  onActivateRef.current = onActivate;

  const { consumeClick } = useDelegatedTapRecovery<"self">({
    containerRef: buttonRef,
    getKey: (target) => {
      const el = buttonRef.current;
      if (!el || (target && !el.contains(target))) return null;
      return { key: "self", element: el };
    },
    onRecover: (_key, element) => {
      onActivateRef.current(element as T);
    },
  });

  const handleClick = useCallback(
    (event: React.MouseEvent<T>) => {
      if (!consumeClick("self")) return;
      onActivateRef.current(event.currentTarget);
    },
    [consumeClick]
  );

  return { buttonRef, handleClick };
}
