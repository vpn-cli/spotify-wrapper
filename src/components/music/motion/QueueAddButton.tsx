"use client";

import React, { useEffect, useRef, useState } from "react";
import { haptic } from "@/lib/haptics";
import { CheckIcon, PlusIcon } from "../icons";
import { IconSwap } from "./IconSwap";

const TICK_MS = 1200;

/** "+ Queue" on a row: the plus turns into a tick for a moment, so the press shows that it landed. */
export function QueueAddButton({ onAdd, className, title }: { onAdd: () => void; className: string; title: string }) {
  const [isAdded, setIsAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        haptic("success");
        onAdd();
        setIsAdded(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setIsAdded(false), TICK_MS);
      }}
      className={className}
      title={title}
    >
      <IconSwap isSecond={isAdded} first={<PlusIcon size={11} />} second={<CheckIcon size={11} />} /> Queue
    </button>
  );
}
