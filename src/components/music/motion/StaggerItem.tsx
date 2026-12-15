"use client";

import React, { useEffect, useRef, useState } from "react";
import { m } from "motion/react";
import { useIsMobile } from "@/hooks/useIsMobile";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { spring, stagger } from "@/lib/motion/presets";

/**
 * Returns true only on the first non-empty commit of a list/grid so subsequent
 * TanStack Query refetches, filter re-renders, or cached tab re-shows do not replay stagger.
 */
export function useFirstMountStagger(itemCount: number): boolean {
  const hasPlayedRef = useRef(false);

  useEffect(() => {
    if (itemCount > 0) {
      hasPlayedRef.current = true;
    }
  }, [itemCount]);

  return !hasPlayedRef.current && itemCount > 0;
}

export interface StaggerItemProps {
  index: number;
  enabled: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Animates the first `stagger.maxItems` items with a short rise + fade on mobile
 * when reduced motion is off; renders a plain wrapper otherwise.
 */
export function StaggerItem({
  index,
  enabled,
  className,
  children,
}: StaggerItemProps) {
  const isMobile = useIsMobile();
  const prefersReducedMotion = usePrefersReducedMotion();
  const shouldAnimate =
    enabled && isMobile && !prefersReducedMotion && index < stagger.maxItems;

  const [mountShouldAnimate] = useState(shouldAnimate);

  if (!mountShouldAnimate) {
    return className ? <div className={className}>{children}</div> : <>{children}</>;
  }

  return (
    <m.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...spring.snappy, delay: index * stagger.each }}
      className={className}
    >
      {children}
    </m.div>
  );
}
