"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createCloseWatcherRegistry, type CloseWatcherOptions } from "@/lib/closeWatcher";

interface OverlayStackContextValue {
  stack: readonly string[];
  pushLayer: (id: string) => void;
  removeLayer: (id: string) => void;
  isTopLayer: (id: string) => boolean;
  setLayerLock: (id: string, locked: boolean) => void;
  isBackgroundLocked: boolean;
  setAppShellHidden: (id: string, hidden: boolean) => void;
  isAppShellHidden: boolean;
  registerCloseWatcher: (id: string, onClose: () => void, options?: CloseWatcherOptions) => void;
  unregisterCloseWatcher: (id: string) => void;
  updateCloseWatcher: (
    id: string,
    options: { onClose?: () => void; dismissible?: boolean }
  ) => void;
}

const fallbackCloseWatchers = createCloseWatcherRegistry();

const NOOP_CONTEXT: OverlayStackContextValue = {
  stack: [],
  pushLayer: () => {},
  removeLayer: () => {},
  isTopLayer: () => true,
  setLayerLock: () => {},
  isBackgroundLocked: false,
  setAppShellHidden: () => {},
  isAppShellHidden: false,
  registerCloseWatcher: (id, onClose, options) =>
    fallbackCloseWatchers.register(id, onClose, options),
  unregisterCloseWatcher: (id) => fallbackCloseWatchers.unregister(id),
  updateCloseWatcher: (id, options) => fallbackCloseWatchers.update(id, options),
};

const OverlayStackContext = createContext<OverlayStackContextValue>(NOOP_CONTEXT);

export function OverlayStackProvider({ children }: { children: React.ReactNode }) {
  const [stack, setStack] = useState<string[]>([]);
  const stackRef = useRef<string[]>(stack);
  stackRef.current = stack;

  const [lockedIds, setLockedIds] = useState<string[]>([]);
  const [appShellHiddenIds, setAppShellHiddenIds] = useState<string[]>([]);
  const closeWatchersRef = useRef<ReturnType<typeof createCloseWatcherRegistry> | null>(null);
  if (!closeWatchersRef.current) {
    closeWatchersRef.current = createCloseWatcherRegistry();
  }

  useEffect(() => {
    const registry = closeWatchersRef.current;
    return () => {
      registry?.clear();
    };
  }, []);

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

  const setAppShellHidden = useCallback((id: string, hidden: boolean) => {
    setAppShellHiddenIds((prev) => {
      const has = prev.includes(id);
      if (hidden && !has) return [...prev, id];
      if (!hidden && has) return prev.filter((item) => item !== id);
      return prev;
    });
  }, []);

  const registerCloseWatcher = useCallback(
    (id: string, onClose: () => void, options?: CloseWatcherOptions) => {
      closeWatchersRef.current?.register(id, onClose, options);
    },
    []
  );

  const unregisterCloseWatcher = useCallback((id: string) => {
    closeWatchersRef.current?.unregister(id);
  }, []);

  const updateCloseWatcher = useCallback(
    (id: string, options: { onClose?: () => void; dismissible?: boolean }) => {
      closeWatchersRef.current?.update(id, options);
    },
    []
  );

  const isBackgroundLocked = lockedIds.length > 0;
  const isAppShellHidden = appShellHiddenIds.length > 0;

  const value = useMemo<OverlayStackContextValue>(
    () => ({
      stack,
      pushLayer,
      removeLayer,
      isTopLayer,
      setLayerLock,
      isBackgroundLocked,
      setAppShellHidden,
      isAppShellHidden,
      registerCloseWatcher,
      unregisterCloseWatcher,
      updateCloseWatcher,
    }),
    [
      stack,
      pushLayer,
      removeLayer,
      isTopLayer,
      setLayerLock,
      isBackgroundLocked,
      setAppShellHidden,
      isAppShellHidden,
      registerCloseWatcher,
      unregisterCloseWatcher,
      updateCloseWatcher,
    ]
  );

  return <OverlayStackContext.Provider value={value}>{children}</OverlayStackContext.Provider>;
}

export function useOverlayStack(): OverlayStackContextValue {
  return useContext(OverlayStackContext);
}

export interface UseOverlayLayerOptions {
  /** Whether this layer should lock background scrolling / inertness. Defaults to `active`. */
  lockBackground?: boolean;
  /** Whether this layer lives in an external portal and should set `aria-hidden` on the app shell wrapper. */
  hideAppShell?: boolean;
  /** Whether to register a CloseWatcher while `active` (where supported). */
  useCloseWatcher?: boolean;
  /** Callback invoked when the layer's CloseWatcher fires `close`. */
  onClose?: () => void;
  /** Whether the layer can currently be dismissed by CloseWatcher. Defaults to `true`. */
  dismissible?: boolean;
}

/**
 * Registers an open overlay layer in the shared stack for Escape ordering,
 * optional `.mw-content-column` background lock, and optional CloseWatcher dismissal.
 */
export function useOverlayLayer(
  id: string,
  active: boolean,
  options?: UseOverlayLayerOptions
) {
  const {
    pushLayer,
    removeLayer,
    isTopLayer,
    setLayerLock,
    setAppShellHidden,
    registerCloseWatcher,
    unregisterCloseWatcher,
    updateCloseWatcher,
  } = useOverlayStack();
  const lockBackground = options?.lockBackground ?? active;
  const hideAppShell = options?.hideAppShell ?? false;
  const useCloseWatcher = options?.useCloseWatcher ?? false;
  const dismissible = options?.dismissible ?? true;
  const onCloseRef = useRef(options?.onClose);
  onCloseRef.current = options?.onClose;
  const dismissibleRef = useRef(dismissible);
  dismissibleRef.current = dismissible;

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

  useEffect(() => {
    setAppShellHidden(id, hideAppShell);
    return () => {
      setAppShellHidden(id, false);
    };
  }, [id, hideAppShell, setAppShellHidden]);

  useLayoutEffect(() => {
    if (!active || !useCloseWatcher) {
      unregisterCloseWatcher(id);
      return;
    }
    registerCloseWatcher(
      id,
      () => {
        onCloseRef.current?.();
      },
      { dismissible: dismissibleRef.current }
    );
    return () => {
      unregisterCloseWatcher(id);
    };
  }, [id, active, useCloseWatcher, registerCloseWatcher, unregisterCloseWatcher]);

  useEffect(() => {
    if (active && useCloseWatcher) {
      updateCloseWatcher(id, { dismissible });
    }
  }, [id, active, useCloseWatcher, dismissible, updateCloseWatcher]);

  return {
    isTopLayer: useCallback(() => isTopLayer(id), [isTopLayer, id]),
  };
}
