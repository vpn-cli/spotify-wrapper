"use client";

import { useEffect } from "react";
import { useToastStore } from "@/store/toastStore";

/** Says when the internet goes away while the app is open, and when it is back. */
export function ConnectionNotice() {
  useEffect(() => {
    const say = (message: string) => () => useToastStore.getState().showToast({ message });
    const onOffline = say("You're offline");
    const onOnline = say("Back online");
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  return null;
}
