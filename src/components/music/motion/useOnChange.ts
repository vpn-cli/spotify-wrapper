import { useLayoutEffect, useRef } from "react";

/** Runs when `value` has changed, before the next paint, and never for the first value. */
export function useOnChange<T>(value: T, onChange: (now: T, before: T) => void): void {
  const last = useRef(value);
  const callback = useRef(onChange);
  useLayoutEffect(() => {
    callback.current = onChange;
  });
  useLayoutEffect(() => {
    const before = last.current;
    if (Object.is(before, value)) return;
    last.current = value;
    callback.current(value, before);
  }, [value]);
}
