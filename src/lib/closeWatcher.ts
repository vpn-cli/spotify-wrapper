"use client";

export interface CloseWatcherLike extends EventTarget {
  destroy(): void;
  close(): void;
  oncancel: ((this: CloseWatcherLike, ev: Event) => unknown) | null;
  onclose: ((this: CloseWatcherLike, ev: Event) => unknown) | null;
}

export type CloseWatcherConstructor = new () => CloseWatcherLike;

export interface CloseWatcherOptions {
  dismissible?: boolean;
}

export interface CloseWatcherRegistry {
  register: (id: string, onClose: () => void, options?: CloseWatcherOptions) => void;
  unregister: (id: string) => void;
  update: (id: string, options: { onClose?: () => void; dismissible?: boolean }) => void;
  clear: () => void;
}

function getCloseWatcherCtor(): CloseWatcherConstructor | null {
  if (typeof window === "undefined") return null;
  const ctor = (window as unknown as { CloseWatcher?: CloseWatcherConstructor }).CloseWatcher;
  return typeof ctor === "function" ? ctor : null;
}

/**
 * Creates a registry of CloseWatcher instances keyed by overlay layer ID.
 * Feature-detects `window.CloseWatcher` and guards against duplicate creation
 * so callers can create a watcher synchronously inside the opening tap and
 * reconcile it inside layout effects.
 */
export function createCloseWatcherRegistry(): CloseWatcherRegistry {
  const entries = new Map<
    string,
    { watcher: CloseWatcherLike; onClose: () => void; dismissible: boolean }
  >();

  const attachWatcher = (id: string, onClose: () => void, dismissible: boolean) => {
    const Ctor = getCloseWatcherCtor();
    if (!Ctor) return;

    try {
      const watcher = new Ctor();
      const entry = { watcher, onClose, dismissible };
      entries.set(id, entry);

      watcher.addEventListener("cancel", (event) => {
        if (!entry.dismissible) {
          event.preventDefault();
        }
      });

      watcher.addEventListener("close", () => {
        const current = entries.get(id);
        if (!current || current.watcher !== watcher) return;
        if (!current.dismissible) {
          entries.delete(id);
          attachWatcher(id, current.onClose, false);
          return;
        }
        entries.delete(id);
        current.onClose();
      });
    } catch {
      // Ignore environments where CloseWatcher construction fails.
    }
  };

  return {
    register(id, onClose, options) {
      const dismissible = options?.dismissible ?? true;
      const existing = entries.get(id);
      if (existing) {
        existing.onClose = onClose;
        existing.dismissible = dismissible;
        return;
      }
      attachWatcher(id, onClose, dismissible);
    },
    unregister(id) {
      const existing = entries.get(id);
      if (!existing) return;
      entries.delete(id);
      try {
        existing.watcher.destroy();
      } catch {
        // Ignore if already destroyed.
      }
    },
    update(id, options) {
      const existing = entries.get(id);
      if (!existing) return;
      if (options.onClose !== undefined) existing.onClose = options.onClose;
      if (options.dismissible !== undefined) existing.dismissible = options.dismissible;
    },
    clear() {
      for (const [id, entry] of entries) {
        entries.delete(id);
        try {
          entry.watcher.destroy();
        } catch {
          // Ignore if already destroyed.
        }
      }
    },
  };
}
