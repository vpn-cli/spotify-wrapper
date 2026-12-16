"use client";

import React, { useEffect, useMemo } from "react";
import { m } from "motion/react";
import { useConfettiStore } from "@/store/confettiStore";
import { spring } from "@/lib/motion/presets";

const PIECE_COUNT = 16;

interface PieceSpec {
  dx: number;
  dy: number;
  rotate: number;
  scale: number;
  kind: "star" | "heart";
  colorVar: string;
}

const COLORS = [
  "var(--color-vibrant)",
  "var(--color-pink, #FF8FB3)",
  "var(--color-muted)",
  "var(--color-dark)",
];

export default function LikeConfetti() {
  const burst = useConfettiStore((s) => s.burst);
  const clearConfetti = useConfettiStore((s) => s.clearConfetti);

  useEffect(() => {
    if (!burst) return;
    const timer = setTimeout(() => {
      clearConfetti(burst.id);
    }, 950);
    return () => clearTimeout(timer);
  }, [burst, clearConfetti]);

  const pieces = useMemo<PieceSpec[]>(() => {
    if (!burst) return [];
    return Array.from({ length: PIECE_COUNT }, (_, i) => {
      const angle = (i / PIECE_COUNT) * Math.PI * 2 + (i % 2 === 0 ? 0.15 : -0.15);
      const dist = 36 + (i % 4) * 14;
      return {
        dx: Math.round(Math.cos(angle) * dist),
        dy: Math.round(Math.sin(angle) * dist - 14),
        rotate: (i % 2 === 0 ? 1 : -1) * (45 + (i % 5) * 28),
        scale: 0.75 + (i % 3) * 0.2,
        kind: i % 2 === 0 ? "star" : "heart",
        colorVar: COLORS[i % COLORS.length],
      };
    });
  }, [burst]);

  if (!burst) return null;

  return (
    <div
      data-testid="like-confetti"
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-(--z-toast,90) overflow-hidden"
    >
      <div
        key={burst.id}
        className="absolute"
        style={{ left: burst.x, top: burst.y }}
      >
        {pieces.map((p, idx) => (
          <m.span
            key={idx}
            initial={{ x: 0, y: 0, scale: 0.3, opacity: 1, rotate: 0 }}
            animate={{
              x: p.dx,
              y: p.dy,
              scale: p.scale,
              opacity: 0,
              rotate: p.rotate,
            }}
            transition={{
              default: spring.playful,
              opacity: { duration: 0.85, ease: "easeIn" },
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ color: p.colorVar }}
          >
            {p.kind === "star" ? (
              <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor">
                <path d="M8 0L10.2 5.4L16 6.1L11.6 9.9L12.9 15.6L8 12.6L3.1 15.6L4.4 9.9L0 6.1L5.8 5.4L8 0Z" />
              </svg>
            ) : (
              <svg width="11" height="11" viewBox="0 0 16 16" fill="currentColor">
                <path d="M8 14.2L2.1 8.5C0.6 7 0.6 4.5 2.2 3C3.6 1.6 5.9 1.7 7.2 3.2L8 4.1L8.8 3.2C10.1 1.7 12.4 1.6 13.8 3C15.4 4.5 15.4 7 13.9 8.5L8 14.2Z" />
              </svg>
            )}
          </m.span>
        ))}
      </div>
    </div>
  );
}
