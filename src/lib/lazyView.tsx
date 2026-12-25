"use client";

import React, { useState } from "react";

export interface LazyView<P extends object> {
  (props: P): React.ReactElement;
  /** Loads the code, so that the next mount draws the view at once. */
  preload: () => Promise<void>;
}

/**
 * A `next/dynamic` view shows its placeholder on every first mount, even when its code is already here.
 * A cover then has nothing to fly to, and the page blinks. This one goes straight to the view after `preload`.
 */
export function lazyView<P extends object>(
  Dynamic: React.ComponentType<P>,
  load: () => Promise<React.ComponentType<P>>
): LazyView<P> {
  let Loaded: React.ComponentType<P> | null = null;

  function View(props: P) {
    // Fixed per mount: a change from one to the other would throw away the page's state.
    const [Component] = useState<React.ComponentType<P>>(() => Loaded ?? Dynamic);
    return <Component {...props} />;
  }

  return Object.assign(View, {
    preload: async () => {
      Loaded = await load();
    },
  });
}
