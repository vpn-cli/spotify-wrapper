import { useState } from "react";

/**
 * True once `value` has changed since the first draw. A picked item hops when somebody picks it, not when
 * the page opens on it.
 */
export function useHasChanged<T>(value: T): boolean {
  const [first] = useState(value);
  const [hasChanged, setHasChanged] = useState(false);
  if (!hasChanged && value !== first) setHasChanged(true);
  return hasChanged;
}

/** The last index that was in the list. The pill fades out where it is when no item is open (-1). */
export function useLastShownIndex(index: number): number {
  const [last, setLast] = useState(Math.max(0, index));
  if (index >= 0 && index !== last) setLast(index);
  return index >= 0 ? index : last;
}
