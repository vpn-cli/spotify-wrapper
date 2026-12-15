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
  appShellInertIds: readonly string[];
  contentInertIds: readonly string[];
  chromeInertIds: readonly string[];
  chromeHiddenIds: readonly string[];
  nowPlayingInertIds: readonly string[];
  nowPlayingHiddenIds: readonly string[];
}

interface OverlayStackActionsValue {
  pushLayer: (id: string) => void;
  removeLayer: (id: string) => void;
  isTopLayer: (id: string) => boolean;
  setLayerLock: (id: string, locked: boolean) => void;
  setAppShellHidden: (id: string, hidden: boolean) => void;
  setAppShellInert: (id: string, inert: boolean) => void;
  setContentInert: (id: string, inert: boolean) => void;
  setChromeInert: (id: string, inert: boolean) => void;
  setChromeHidden: (id: string, hidden: boolean) => void;
  setNowPlayingInert: (id: string, inert: boolean) => void;
  setNowPlayingHidden: (id: string, hidden: boolean) => void;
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
  appShellInertIds: [],
  contentInertIds: [],
  chromeInertIds: [],
  chromeHiddenIds: [],
  nowPlayingInertIds: [],
  nowPlayingHiddenIds: [],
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
  setAppShellInert: () => {},
  setContentInert: () => {},
  setChromeInert: () => {},
  setChromeHidden: () => {},
  setNowPlayingInert: () => {},
  setNowPlayingHidden: () => {},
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

    const toggleIdIn = (
      key: keyof Omit<OverlayStackSnapshot, "stack">,
      id: string,
      active: boolean
    ) => {
      const prev = snapshotRef.current;
      const list = prev[key];
      const has = list.includes(id);
      if (active && !has) {
        snapshotRef.current = {
          ...prev,
          [key]: [...list, id],
        };
        emit();
      } else if (!active && has) {
        snapshotRef.current = {
          ...prev,
          [key]: list.filter((item) => item !== id),
        };
        emit();
      }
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
      setLayerLock: (id: string, locked: boolean) => toggleIdIn("lockedIds", id, locked),
      setAppShellHidden: (id: string, hidden: boolean) =>
        toggleIdIn("appShellHiddenIds", id, hidden),
      setAppShellInert: (id: string, inert: boolean) =>
        toggleIdIn("appShellInertIds", id, inert),
      setContentInert: (id: string, inert: boolean) =>
        toggleIdIn("contentInertIds", id, inert),
      setChromeInert: (id: string, inert: boolean) =>
        toggleIdIn("chromeInertIds", id, inert),
      setChromeHidden: (id: string, hidden: boolean) =>
        toggleIdIn("chromeHiddenIds", id, hidden),
      setNowPlayingInert: (id: string, inert: boolean) =>
        toggleIdIn("nowPlayingInertIds", id, inert),
      setNowPlayingHidden: (id: string, hidden: boolean) =>
        toggleIdIn("nowPlayingHiddenIds", id, hidden),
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

/** Subscribes only to whether a portal overlay has settled open and requires `inert` on the app shell. */
export function useIsAppShellInert(): boolean {
  const { subscribe, getSnapshot } = useContext(OverlayStackActionsContext);
  return useSyncExternalStore(
    subscribe,
    () => getSnapshot().appShellInertIds.length > 0,
    SERVER_FALSE
  );
}

/** Subscribes only to whether `.mw-content-column` should be `inert`. */
export function useIsContentInert(): boolean {
  const { subscribe, getSnapshot } = useContext(OverlayStackActionsContext);
  return useSyncExternalStore(
    subscribe,
    () => getSnapshot().contentInertIds.length > 0,
    SERVER_FALSE
  );
}

/** Subscribes only to whether mobile chrome bars should be `inert`. */
export function useIsChromeInert(): boolean {
  const { subscribe, getSnapshot } = useContext(OverlayStackActionsContext);
  return useSyncExternalStore(
    subscribe,
    () => getSnapshot().chromeInertIds.length > 0,
    SERVER_FALSE
  );
}

/** Subscribes only to whether mobile chrome bars should be `aria-hidden`. */
export function useIsChromeHidden(): boolean {
  const { subscribe, getSnapshot } = useContext(OverlayStackActionsContext);
  return useSyncExternalStore(
    subscribe,
    () => getSnapshot().chromeHiddenIds.length > 0,
    SERVER_FALSE
  );
}

/** Subscribes only to whether `NowPlayingPanel` should be `inert` (e.g. mobile Lyrics over Now Playing). */
export function useIsNowPlayingInert(): boolean {
  const { subscribe, getSnapshot } = useContext(OverlayStackActionsContext);
  return useSyncExternalStore(
    subscribe,
    () => getSnapshot().nowPlayingInertIds.length > 0,
    SERVER_FALSE
  );
}

/** Subscribes only to whether `NowPlayingPanel` should be `aria-hidden` (e.g. mobile Lyrics over Now Playing). */
export function useIsNowPlayingHidden(): boolean {
  const { subscribe, getSnapshot } = useContext(OverlayStackActionsContext);
  return useSyncExternalStore(
    subscribe,
    () => getSnapshot().nowPlayingHiddenIds.length > 0,
    SERVER_FALSE
  );
}

/**
 * Subscribes to whether a specific overlay layer is underneath another settled overlay.
 * Used by portal sheets (e.g. QueueModal under nested AddToPlaylistModal) so underneath
 * dialogs become `inert` once the child sheet settles open.
 */
export function useIsLayerCovered(id: string): boolean {
  const { subscribe, getSnapshot } = useContext(OverlayStackActionsContext);
  return useSyncExternalStore(
    subscribe,
    () => {
      const snap = getSnapshot();
      if (!snap.stack.includes(id)) return false;
      const topId = snap.stack[snap.stack.length - 1];
      if (!topId || topId === id) return false;
      return (
        snap.appShellInertIds.includes(topId) ||
        snap.contentInertIds.includes(topId) ||
        snap.nowPlayingInertIds.includes(topId)
      );
    },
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
  /** Whether this layer should lock background scrolling / aria-hidden. Defaults to `active`. */
  lockBackground?: boolean;
  /** Whether this layer lives in an external portal and should set `aria-hidden` on the app shell wrapper. */
  hideAppShell?: boolean;
  /** Whether this layer lives in an external portal and has settled open, requiring `inert` on the app shell wrapper. */
  inertAppShell?: boolean;
  /** Whether this in-shell layer has settled open, requiring `inert` on `.mw-content-column`. */
  inertContent?: boolean;
  /** Whether this in-shell mobile layer has settled open, requiring `inert` on header/mini-player/bottom-nav/overlays. */
  inertChrome?: boolean;
  /** Whether this in-shell mobile layer should set `aria-hidden` on header/mini-player/bottom-nav/overlays. */
  hideChrome?: boolean;
  /** Whether this mobile layer sits above Now Playing and has settled open, requiring `inert` on `NowPlayingPanel`. */
  inertNowPlaying?: boolean;
  /** Whether this mobile layer sits above Now Playing and should set `aria-hidden` on `NowPlayingPanel`. */
  hideNowPlaying?: boolean;
  /** Whether to register a CloseWatcher while `active` (where supported). */
  useCloseWatcher?: boolean;
  /** Callback invoked when the layer's CloseWatcher fires `close`. */
  onClose?: () => void;
  /** Whether the layer can currently be dismissed by CloseWatcher. Defaults to `true`. */
  dismissible?: boolean;
}

/**
 * Registers an open overlay layer in the shared stack for Escape ordering,
 * optional `.mw-content-column` background lock, settled `inert` containment,
 * and optional CloseWatcher dismissal.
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
    setAppShellInert,
    setContentInert,
    setChromeInert,
    setChromeHidden,
    setNowPlayingInert,
    setNowPlayingHidden,
    registerCloseWatcher,
    unregisterCloseWatcher,
    updateCloseWatcher,
  } = useOverlayActions();
  const lockBackground = options?.lockBackground ?? active;
  const hideAppShell = options?.hideAppShell ?? false;
  const inertAppShell = options?.inertAppShell ?? false;
  const inertContent = options?.inertContent ?? false;
  const inertChrome = options?.inertChrome ?? false;
  const hideChrome = options?.hideChrome ?? false;
  const inertNowPlaying = options?.inertNowPlaying ?? false;
  const hideNowPlaying = options?.hideNowPlaying ?? false;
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
    setAppShellInert(id, inertAppShell);
    return () => {
      setAppShellInert(id, false);
    };
  }, [id, inertAppShell, setAppShellInert]);

  useLayoutEffect(() => {
    setContentInert(id, inertContent);
    return () => {
      setContentInert(id, false);
    };
  }, [id, inertContent, setContentInert]);

  useLayoutEffect(() => {
    setChromeInert(id, inertChrome);
    return () => {
      setChromeInert(id, false);
    };
  }, [id, inertChrome, setChromeInert]);

  useEffect(() => {
    setChromeHidden(id, hideChrome);
    return () => {
      setChromeHidden(id, false);
    };
  }, [id, hideChrome, setChromeHidden]);

  useLayoutEffect(() => {
    setNowPlayingInert(id, inertNowPlaying);
    return () => {
      setNowPlayingInert(id, false);
    };
  }, [id, inertNowPlaying, setNowPlayingInert]);

  useEffect(() => {
    setNowPlayingHidden(id, hideNowPlaying);
    return () => {
      setNowPlayingHidden(id, false);
    };
  }, [id, hideNowPlaying, setNowPlayingHidden]);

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
