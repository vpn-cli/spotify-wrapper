"use client";

import React, { useState } from "react";

/**
 * The count in a tab label, with its brackets ("Up Next (4)"), that pops once each time it changes. It does not pop on
 * first show, so opening a sheet stays still. The key is the value, so each change mounts a new span
 * and the CSS animation plays again. Transform only; none under reduced motion (globals.css).
 */
export function CountPop({ value }: { value: number }) {
  const [initial] = useState(value);
  const [hasChanged, setHasChanged] = useState(false);
  if (!hasChanged && value !== initial) setHasChanged(true);
  return (
    <span key={value} data-testid="count-pop" className={`inline-block tabular-nums${hasChanged ? " mw-count-pop" : ""}`}>
      ({value})
    </span>
  );
}
