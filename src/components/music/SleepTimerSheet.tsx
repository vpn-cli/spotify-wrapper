"use client";

import React, { useEffect, useState } from "react";
import { ResponsiveSheet } from "@/components/ui/ResponsiveSheet";
import { useSleepTimerStore, type SleepTimer } from "@/store/sleepTimerStore";
import { useToastStore } from "@/store/toastStore";
import { StickerIcon } from "./StickerIcon";

const MINUTES = [15, 30, 45, 60];
const CHOICE =
  "min-h-[48px] rounded-2xl border border-[var(--color-muted)] bg-[var(--color-surface)] px-4 font-pixel text-[length:var(--text-mobile-base)] font-semibold text-[var(--color-dark)] transition-[background-color,scale] hover:bg-[var(--color-light)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)]";

/** "in 24 minutes" or "after this song". */
function stopsWhen(timer: SleepTimer, now: number): string {
  if (timer.kind === "song") return "after this song";
  const minutes = Math.max(1, Math.ceil((timer.endsAt - now) / 60_000));
  return minutes === 1 ? "in 1 minute" : `in ${minutes} minutes`;
}

export function SleepTimerSheet() {
  const open = useSleepTimerStore((s) => s.isSheetOpen);
  const closeSheet = useSleepTimerStore((s) => s.closeSheet);
  const timer = useSleepTimerStore((s) => s.timer);
  const [now, setNow] = useState(0);

  // The minutes that are left, while the sheet is open.
  useEffect(() => {
    if (!open || timer?.kind !== "time") return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 5_000);
    return () => clearInterval(id);
  }, [open, timer]);

  const choose = (next: SleepTimer | null) => {
    const { timer: before, setTimer } = useSleepTimerStore.getState();
    setTimer(next);
    closeSheet();
    useToastStore.getState().showToast({
      message: next ? `Music stops ${stopsWhen(next, Date.now())}` : "Sleep timer is off",
      onUndo: () => setTimer(before),
    });
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) closeSheet();
      }}
      title="Sleep timer"
      popupClassName="bg-[var(--color-light)] border-2 border-[var(--color-muted)] sm:max-w-sm shadow-xl"
      headerClassName="p-4 border-b border-[var(--color-muted)]/30 bg-white/50"
      titleClassName="font-pixel text-title font-bold text-[var(--color-dark)]"
      bodyClassName="p-4 flex flex-col gap-3"
    >
      <div className="flex items-center gap-3">
        <StickerIcon name="restingWave" size={64} />
        <p className="font-pixel text-[length:var(--text-mobile-base)] font-medium text-[var(--color-dark)]">
          {timer && (timer.kind === "song" || now > 0) ? `Music stops ${stopsWhen(timer, now)}.` : "Stop the music in:"}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {MINUTES.map((minutes) => (
          <button
            key={minutes}
            type="button"
            className={CHOICE}
            onClick={() => choose({ kind: "time", endsAt: Date.now() + minutes * 60_000 })}
          >
            {minutes === 60 ? "1 hour" : `${minutes} minutes`}
          </button>
        ))}
      </div>
      <button type="button" className={CHOICE} onClick={() => choose({ kind: "song" })}>
        At the end of this song
      </button>
      {timer && (
        <button type="button" className={CHOICE} onClick={() => choose(null)}>
          Turn off the timer
        </button>
      )}
    </ResponsiveSheet>
  );
}
