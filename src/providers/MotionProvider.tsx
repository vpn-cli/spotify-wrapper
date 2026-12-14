"use client";

import React from "react";
import { LazyMotion, MotionConfig } from "motion/react";

const loadFeatures = () => import("motion/react").then((mod) => mod.domMax);

/**
 * Provides Motion LazyMotion (domMax loaded asynchronously, strict mode)
 * and respects the user's reduced-motion preference globally.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={loadFeatures} strict>
        {children}
      </LazyMotion>
    </MotionConfig>
  );
}

export default MotionProvider;
