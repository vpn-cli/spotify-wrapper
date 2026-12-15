"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { createCloseWatcherRegistry, type CloseWatcherOptions } from "@/lib/closeWatcher";

interface OverlayStackSnapshot {
  stack: readonly string[];
  lockedIds: readonly string[];
  appShellHiddenIds: readonly string[];
}

interface OverlayStackActionsValue {
  pushLayer: (id: string) => void;
  removeLayer: (id: string) => void;
  isTopLayer: (id: string) => boolean;
  setLayerLock: (id: string, locked: boolean) => void;
  setAppShellHidden: (id: string, hidden: boolean) => void;
  registerCloseWatcher: (id: string, onClose: () => void, options?: CloseWatcherOptions) => void;
  unregisterCloseWatcher: (id: string) => void;
  updateCloseWatcher: (
    id: string,
    options: { onClose?: () => void; dismissible?: boolean }
  ) => void;
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => OverlayStackSnapshot;
}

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

const EMPTY_SNAPSHOT: OverlayStackSnapshot = {
  stack: [],
  lockedIds: [],
  appShellHiddenIds: [],
};

const NOOP_UNSUBSCRIBE = () => {};
const SERVER_EMPTY_SNAPSHOT = () => EMPTY_SNAPSHOT;
const SERVER_FALSE = () => false;

const fallbackCloseWatchers = createCloseWatcherRegistry();

const NOOP_ACTIONS: OverlayStackActionsValue = {
  pushLayer: () => {},
  removeLayer: () => {},
  isTopLayer: () => true,
  setLayerLock: () => {},
  setAppShellHidden: () => {},
  registerCloseWatcher: (id, onClose, options) =>
    fallbackCloseWatchers.register(id, onClose, options),
  unregisterCloseWatcher: (id) => fallbackCloseWatchers.unregister(id),
  updateCloseWatcher: (id, options) => fallbackCloseWatchers.update(id, options),
  subscribe: () => NOOP_UNSUBSCRIBE,
  getSnapshot: SERVER_EMPTY_SNAPSHOT,
};

const OverlayStackActionsContext = createContext<OverlayStackActionsValue>(NOOP_ACTIONS);

export function OverlayStackProvider({ children }: { children: React.ReactNode }) {
  const snapshotRef = useRef<OverlayStackSnapshot>(EMPTY_SNAPSHOT);
  const listenersRef = useRef<Set<() => void> | null>(null);
  if (!listenersRef.current) {
    listenersRef.current = new Set();
  }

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

  const value = useMemo<OverlayStackActionsValue>(() => {
    const emit = () => {
      listenersRef.current?.forEach((listener) => listener());
    };

    return {
      pushLayer: (id: string) => {
        const prev = snapshotRef.current;
        if (prev.stack[prev.stack.length - 1] === id) return;
        const filtered = prev.stack.filter((item) => item !== id);
        snapshotRef.current = {
          ...prev,
          stack: [...filtered, id],
        };
        emit();
      },
      removeLayer: (id: string) => {
        const prev = snapshotRef.current;
        if (!prev.stack.includes(id)) return;
        snapshotRef.current = {
          ...prev,
          stack: prev.stack.filter((item) => item !== id),
        };
        emit();
      },
      isTopLayer: (id: string) => {
        const current = snapshotRef.current.stack;
        return current.length === 0 || current[current.length - 1] === id;
      },
      setLayerLock: (id: string, locked: boolean) => {
        const prev = snapshotRef.current;
        const has = prev.lockedIds.includes(id);
        if (locked && !has) {
          snapshotRef.current = {
            ...prev,
            lockedIds: [...prev.lockedIds, id],
          };
          emit();
        } else if (!locked && has) {
          snapshotRef.current = {
            ...prev,
            lockedIds: prev.lockedIds.filter((item) => item !== id),
          };
          emit();
        }
      },
      setAppShellHidden: (id: string, hidden: boolean) => {
        const prev = snapshotRef.current;
        const has = prev.appShellHiddenIds.includes(id);
        if (hidden && !has) {
          snapshotRef.current = {
            ...prev,
            appShellHiddenIds: [...prev.appShellHiddenIds, id],
          };
          emit();
        } else if (!hidden && has) {
          snapshotRef.current = {
            ...prev,
            appShellHiddenIds: prev.appShellHiddenIds.filter((item) => item !== id),
          };
          emit();
        }
      },
      registerCloseWatcher: (id: string, onClose: () => void, options?: CloseWatcherOptions) => {
        closeWatchersRef.current?.register(id, onClose, options);
      },
      unregisterCloseWatcher: (id: string) => {
        closeWatchersRef.current?.unregister(id);
      },
      updateCloseWatcher: (
        id: string,
        options: { onClose?: () => void; dismissible?: boolean }
      ) => {
        closeWatchersRef.current?.update(id, options);
      },
      subscribe: (listener: () => void) => {
        const listeners = listenersRef.current;
        listeners?.add(listener);
        return () => {
          listeners?.delete(listener);
        };
      },
      getSnapshot: () => snapshotRef.current,
    };
  }, []);

  return (
    <OverlayStackActionsContext.Provider value={value}>
      {children}
    </OverlayStackActionsContext.Provider>
  );
}

/** Stable overlay stack actions that never trigger re-renders on stack changes. */
export function useOverlayActions(): OverlayStackActionsValue {
  return useContext(OverlayStackActionsContext);
}

/** Subscribes only to whether any overlay layer currently locks background scrolling/hiddenness. */
export function useIsBackgroundLocked(): boolean {
  const { subscribe, getSnapshot } = useContext(OverlayStackActionsContext);
  return useSyncExternalStore(
    subscribe,
    () => getSnapshot().lockedIds.length > 0,
    SERVER_FALSE
  );
}

/** Subscribes only to whether a portal overlay is currently open above the app shell. */
export function useIsAppShellHidden(): boolean {
  const { subscribe, getSnapshot } = useContext(OverlayStackActionsContext);
  return useSyncExternalStore(
    subscribe,
    () => getSnapshot().appShellHiddenIds.length > 0,
    SERVER_FALSE
  );
}

export function useOverlayStack(): OverlayStackContextValue {
  const actions = useContext(OverlayStackActionsContext);
  const snapshot = useSyncExternalStore(
    actions.subscribe,
    actions.getSnapshot,
    SERVER_EMPTY_SNAPSHOT
  );

  return useMemo<OverlayStackContextValue>(
    () => ({
      stack: snapshot.stack,
      pushLayer: actions.pushLayer,
      removeLayer: actions.removeLayer,
      isTopLayer: actions.isTopLayer,
      setLayerLock: actions.setLayerLock,
      isBackgroundLocked: snapshot.lockedIds.length > 0,
      setAppShellHidden: actions.setAppShellHidden,
      isAppShellHidden: snapshot.appShellHiddenIds.length > 0,
      registerCloseWatcher: actions.registerCloseWatcher,
      unregisterCloseWatcher: actions.unregisterCloseWatcher,
      updateCloseWatcher: actions.updateCloseWatcher,
    }),
    [actions, snapshot]
  );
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
  } = useOverlayActions();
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
