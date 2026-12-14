"use client";

import { useCallback, useRef, useState } from "react";

/**
 * Retains the last non-null value while a sheet/modal runs its exit animation,
 * clearing it only after `onOpenChangeComplete(false)` fires.
 */
export function useRetainedValue<T>(value: T | null | undefined) {
  const [retained, setRetained] = useState<T | null>(value ?? null);
  const latestValueRef = useRef<T | null | undefined>(value);
  latestValueRef.current = value;

  if (value != null && !Object.is(value, retained)) {
    setRetained(value);
  }

  const onOpenChangeComplete = useCallback((isOpen: boolean) => {
    if (!isOpen && latestValueRef.current == null) {
      setRetained(null);
    }
  }, []);

  return {
    open: value != null,
    value: value ?? retained,
    onOpenChangeComplete,
  };
}

export default useRetainedValue;
