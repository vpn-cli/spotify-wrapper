"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

interface OverlayStackContextValue {
  stack: readonly string[];
  pushLayer: (id: string) => void;
  removeLayer: (id: string) => void;
  isTopLayer: (id: string) => boolean;
  setLayerLock: (id: string, locked: boolean) => void;
  isBackgroundLocked: boolean;
}

const NOOP_CONTEXT: OverlayStackContextValue = {
  stack: [],
  pushLayer: () => {},
  removeLayer: () => {},
  isTopLayer: () => true,
  setLayerLock: () => {},
  isBackgroundLocked: false,
};

const OverlayStackContext = createContext<OverlayStackContextValue>(NOOP_CONTEXT);

export function OverlayStackProvider({ children }: { children: React.ReactNode }) {
  const [stack, setStack] = useState<string[]>([]);
  const stackRef = useRef<string[]>(stack);
  stackRef.current = stack;

  const [lockedIds, setLockedIds] = useState<string[]>([]);

  const pushLayer = useCallback((id: string) => {
    setStack((prev) => {
      if (prev[prev.length - 1] === id) return prev;
      const filtered = prev.filter((item) => item !== id);
      return [...filtered, id];
    });
  }, []);

  const removeLayer = useCallback((id: string) => {
    setStack((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : prev));
  }, []);

  const isTopLayer = useCallback((id: string) => {
    const current = stackRef.current;
    return current.length === 0 || current[current.length - 1] === id;
  }, []);

  const setLayerLock = useCallback((id: string, locked: boolean) => {
    setLockedIds((prev) => {
      const has = prev.includes(id);
      if (locked && !has) return [...prev, id];
      if (!locked && has) return prev.filter((item) => item !== id);
      return prev;
    });
  }, []);

  const isBackgroundLocked = lockedIds.length > 0;

  const value = useMemo<OverlayStackContextValue>(
    () => ({
      stack,
      pushLayer,
      removeLayer,
      isTopLayer,
      setLayerLock,
      isBackgroundLocked,
    }),
    [stack, pushLayer, removeLayer, isTopLayer, setLayerLock, isBackgroundLocked]
  );

  return <OverlayStackContext.Provider value={value}>{children}</OverlayStackContext.Provider>;
}

export function useOverlayStack(): OverlayStackContextValue {
  return useContext(OverlayStackContext);
}

export interface UseOverlayLayerOptions {
  /** Whether this layer should lock background scrolling / inertness. Defaults to `active`. */
  lockBackground?: boolean;
}

/**
 * Registers an open overlay layer in the shared stack for Escape ordering
 * and optional `.mw-content-column` background lock.
 */
export function useOverlayLayer(
  id: string,
  active: boolean,
  options?: UseOverlayLayerOptions
) {
  const { pushLayer, removeLayer, isTopLayer, setLayerLock } = useOverlayStack();
  const lockBackground = options?.lockBackground ?? active;

  useEffect(() => {
    if (!active) return;
    pushLayer(id);
    return () => {
      removeLayer(id);
    };
  }, [id, active, pushLayer, removeLayer]);

  useEffect(() => {
    setLayerLock(id, lockBackground);
    return () => {
      setLayerLock(id, false);
    };
  }, [id, lockBackground, setLayerLock]);

  return {
    isTopLayer: useCallback(() => isTopLayer(id), [isTopLayer, id]),
  };
}
