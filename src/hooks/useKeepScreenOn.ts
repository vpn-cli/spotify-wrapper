import { useEffect } from 'react';

/**
 * Keeps the screen on while `active`, so the lyrics or the record stay in view. The browser takes the
 * lock away when the page is hidden, so the hook asks again when the page comes back.
 */
export function useKeepScreenOn(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let ended = false;

    const ask = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (lock && !lock.released) void lock.release();
        lock = next;
        if (ended) void next.release();
      } catch {
        // Not allowed, for example with a low battery. The screen then goes off as usual.
      }
    };

    void ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      ended = true;
      document.removeEventListener('visibilitychange', ask);
      if (lock && !lock.released) void lock.release();
    };
  }, [active]);
}
