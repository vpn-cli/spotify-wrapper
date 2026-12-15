"use client";

import { useEffect } from "react";

const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    let isDisposed = false;
    let registration: ServiceWorkerRegistration | null = null;
    let lastUpdateCheck = 0;

    const checkForUpdate = (reg: ServiceWorkerRegistration) => {
      lastUpdateCheck = Date.now();
      void reg.update().catch(() => {});
    };

    const registerSw = () => {
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((reg) => {
          if (!reg || isDisposed) return;
          registration = reg;
          checkForUpdate(reg);
        })
        .catch((err) => {
          console.warn("[PWA] Service worker registration failed:", err);
        });
    };

    const onLoad = () => {
      registerSw();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible" || !registration) return;
      if (Date.now() - lastUpdateCheck < UPDATE_CHECK_INTERVAL_MS) return;
      checkForUpdate(registration);
    };

    if (document.readyState === "complete") {
      registerSw();
    } else {
      window.addEventListener("load", onLoad, { once: true });
    }

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      isDisposed = true;
      window.removeEventListener("load", onLoad);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return null;
}
