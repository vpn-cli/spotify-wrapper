import type { Transition } from "motion/react";

export const spring = {
  snappy: { type: "spring", visualDuration: 0.22, bounce: 0.12 }, // pills, toggles, small UI
  sheet: { type: "spring", visualDuration: 0.38, bounce: 0.06 }, // sheets, full-screen panels
  playful: { type: "spring", visualDuration: 0.5, bounce: 0.28 }, // stickers, likes, kawaii accents
  entrance: { type: "spring", visualDuration: 0.6, bounce: 0.2 }, // MusicWorld mount entrance
} satisfies Record<"snappy" | "sheet" | "playful" | "entrance", Transition>;

export const exitTween: Transition = {
  type: "tween",
  duration: 0.2,
  ease: [0.32, 0.72, 0, 1],
};

export const sheetFade: Transition = {
  type: "tween",
  duration: 0.15,
  ease: [0.2, 0.8, 0.2, 1],
};

export const reducedFade: Transition = {
  type: "tween",
  duration: 0.15,
  ease: "linear",
};

export const morphCrossfade: Transition = {
  type: "tween",
  duration: 0.1,
  ease: "easeOut",
};

export const popoverIn: Transition = {
  type: "tween",
  duration: 0.14,
  ease: [0.2, 0.8, 0.2, 1],
};

export const popoverOut: Transition = {
  type: "tween",
  duration: 0.12,
  ease: [0.32, 0.72, 0, 1],
};

export const stagger = { each: 0.04, maxItems: 8, sheetInitialDelay: 0.08 } as const;

// The tide waves behind the record (a canvas: see tideWaves.ts). Times are in ms. A rate is how much
// of the way to its goal a value goes in one second (as an exponent).
export const tide = {
  frameMs: 33, // about 30 pictures a second
  fadeMs: 100, // one character melts into the next
  pulseMs: 700, // the tall wave of a like
  levelRate: 4.5, // the wave height follows the level
  speedRate: 4, // the water starts and comes to rest
} as const;
