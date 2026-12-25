/* eslint-disable @next/next/no-img-element */
"use client";

import React from "react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { haptic } from "@/lib/haptics";
import { createSpinner, turnBetween, type Spinner } from "./spin";

/** 33 turns a minute, as on a real player. */
const PLAY_SPEED = 198;
/** One tap turns the record about a turn and a quarter. */
const TAP_SPEED = 720;
/** The record rolls in from the right, so it turns to the left on its way. */
const ARRIVAL_SPEED = -640;
/** The pointer brushes the record on its way in. */
const BRUSH_SPEED = 60;
/** A finger that moves less than this has tapped, not turned. */
const DRAG_START_PX = 6;

/** Confetti pressed into the wax: hearts, sparkles and dots. It is what shows that the record turns. */
const CONFETTI = Array.from({ length: 48 }, (_, i) => ({
  // The golden angle spreads them evenly, with no pattern that the eye can find.
  angle: i * 137.5,
  distance: 82 + Math.sqrt(((i * 31) % 48) / 48) * 106,
  tilt: (i * 83) % 360,
  size: 0.62 + ((i * 7) % 5) * 0.16,
  shape: (["heart", "dot", "sparkle", "dot"] as const)[i % 4],
  tint: (i * 5) % 3,
}));
const HEART = "M0 8C-9 1.5-9.5-6-4.6-7.2C-2-7.8-.5-6 0-4.4C.5-6 2-7.8 4.6-7.2C9.5-6 9 1.5 0 8Z";
const SMALL_SPARKLE = "M0-9C.7-3 3-.7 9 0C3 .7.7 3 0 9C-.7 3-3 .7-9 0C-3-.7-.7-3 0-9Z";

const SPARKLE = "M10 1C10.7 6.4 13.6 9.3 19 10C13.6 10.7 10.7 13.6 10 19C9.3 13.6 6.4 10.7 1 10C6.4 9.3 9.3 6.4 10 1Z";

export interface StartRecordProps {
  /** The needle goes down and the record plays: the listener is on the way to Spotify. */
  isPlaying: boolean;
  /** Hello Kitty looks over the edge; Snoopy has fallen asleep on it (the login ran out). */
  guest: "kitty" | "snoopy";
}

/**
 * The record of the start screen. It sleeps until somebody touches it: a tap or a flick turns it, and it
 * wakes up. Decoration that can be played with; the buttons beside it do the work.
 */
export function StartRecord({ isPlaying, guest }: StartRecordProps) {
  const isStill = usePrefersReducedMotion();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const discRef = React.useRef<HTMLDivElement>(null);
  const spinnerRef = React.useRef<Spinner | null>(null);
  const dragRef = React.useRef<{ angle: number; x: number; y: number; moved: boolean } | null>(null);
  // 0 = at rest. Odd and even use two animation names, so a second tap starts again.
  const [ducks, setDucks] = React.useState(0);

  React.useEffect(() => {
    if (!discRef.current) return;
    const spinner = createSpinner(discRef.current, (turning) => {
      if (rootRef.current) rootRef.current.dataset.awake = turning ? "true" : "false";
    });
    spinnerRef.current = spinner;
    return () => {
      spinner.dispose();
      spinnerRef.current = null;
    };
  }, []);

  React.useEffect(() => {
    if (!isStill) spinnerRef.current?.push(ARRIVAL_SPEED);
  }, [isStill]);

  React.useEffect(() => {
    if (isPlaying && !isStill) spinnerRef.current?.drive(PLAY_SPEED);
    else spinnerRef.current?.drive(null);
  }, [isPlaying, isStill]);

  const angleOf = (event: React.PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    return (Math.atan2(event.clientY - (box.top + box.height / 2), event.clientX - (box.left + box.width / 2)) * 180) / Math.PI;
  };

  const startDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || isPlaying) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = { angle: angleOf(event), x: event.clientX, y: event.clientY, moved: false };
  };
  const drag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const grip = dragRef.current;
    if (!grip) return;
    if (!grip.moved) {
      if (Math.hypot(event.clientX - grip.x, event.clientY - grip.y) < DRAG_START_PX) return;
      grip.moved = true;
      grip.angle = angleOf(event);
      haptic("grip");
      spinnerRef.current?.hold();
      return;
    }
    const angle = angleOf(event);
    spinnerRef.current?.turn(turnBetween(grip.angle, angle));
    grip.angle = angle;
  };
  const endDrag = () => {
    if (!dragRef.current?.moved) {
      dragRef.current = null;
      return;
    }
    if (isStill) spinnerRef.current?.hold();
    spinnerRef.current?.release();
    // The click that follows a drag is part of the drag.
    window.setTimeout(() => {
      dragRef.current = null;
    }, 0);
  };
  const tap = () => {
    if (dragRef.current?.moved || isPlaying || isStill) return;
    spinnerRef.current?.push(TAP_SPEED);
  };
  const brush = (event: React.PointerEvent) => {
    if (event.pointerType === "mouse" && !isPlaying && !isStill) spinnerRef.current?.push(BRUSH_SPEED);
  };

  const duckClass = ducks === 0 ? "" : ducks % 2 === 1 ? "mw-start-duck-a" : "mw-start-duck-b";

  return (
    <div ref={rootRef} className="mw-start-player" data-awake="false" data-playing={isPlaying} data-guest={guest}>
      <span aria-hidden="true" className="mw-start-platter" />

      {guest === "kitty" && (
        <div aria-hidden="true" className="mw-start-guest" onClick={() => setDucks((n) => n + 1)}>
          <span className={`mw-start-kitty ${duckClass}`} onAnimationEnd={(e) => e.animationName.startsWith("mw-start-duck") && setDucks(0)}>
            <img src="/stickers/hello-kitty/hello-kitty-peeking.webp" alt="" width={275} height={214} draggable={false} />
          </span>
        </div>
      )}

      <button
        type="button"
        aria-label="Spin the record"
        data-cursor="music"
        className="mw-start-disc"
        onPointerDown={startDrag}
        onPointerMove={drag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerEnter={brush}
        onClick={tap}
      >
        <div ref={discRef} className="mw-start-pressing" aria-hidden="true">
          <svg viewBox="0 0 400 400" focusable="false">
            <circle className="mw-start-wax" cx="200" cy="200" r="200" />
            {CONFETTI.map(({ angle, distance, tilt, size, shape, tint }, i) => (
              <g
                key={i}
                className={`mw-start-bit-${tint}`}
                transform={`rotate(${angle} 200 200) translate(${(200 + distance).toFixed(1)} 200) rotate(${tilt}) scale(${size})`}
              >
                {shape === "dot" ? <circle r="3.4" /> : <path d={shape === "heart" ? HEART : SMALL_SPARKLE} />}
              </g>
            ))}
            <circle className="mw-start-label-ring" cx="200" cy="200" r="66" />
            <path id="mw-start-label-line" d="M200 146.5a53.5 53.5 0 1 1 -0.01 0" fill="none" />
            <text className="mw-start-label-text">
              <textPath href="#mw-start-label-line" textLength="330">
                punkrose.fm • side A • punkrose.fm • side A •
              </textPath>
            </text>
          </svg>
        </div>
        {/* The light and the face stay where they are; the picture turns under them. */}
        <span aria-hidden="true" className="mw-start-grooves" />
        <span aria-hidden="true" className="mw-start-face">
          <svg viewBox="0 0 32 32" focusable="false">
            <ellipse className="mw-start-blush" cx="7.6" cy="19.4" rx="2.7" ry="1.6" />
            <ellipse className="mw-start-blush" cx="24.4" cy="19.4" rx="2.7" ry="1.6" />
            <g className="mw-start-eyes-open">
              <circle cx="11" cy="15" r="1.9" />
              <circle cx="21" cy="15" r="1.9" />
            </g>
            <g className="mw-start-eyes-shut">
              <path d="M8.8 15.2q2.2 2 4.4 0" />
              <path d="M18.8 15.2q2.2 2 4.4 0" />
            </g>
            <path className="mw-start-mouth" d="M13.4 19.3q2.6 2.6 5.2 0" />
          </svg>
        </span>
      </button>

      {guest === "kitty" ? (
        <div aria-hidden="true" className="mw-start-guest mw-start-guest-front">
          <span className="mw-start-paws">
            <img className="mw-start-paw-left" src="/stickers/hello-kitty/hello-kitty-peeking.webp" alt="" width={275} height={214} draggable={false} />
            <img className="mw-start-paw-right" src="/stickers/hello-kitty/hello-kitty-peeking.webp" alt="" width={275} height={214} draggable={false} />
          </span>
        </div>
      ) : (
        <div aria-hidden="true" className="mw-start-guest mw-start-guest-front" onClick={() => setDucks((n) => n + 1)}>
          <span className={`mw-start-snoopy ${duckClass}`} onAnimationEnd={(e) => e.animationName.startsWith("mw-start-duck") && setDucks(0)}>
            <img src="/stickers/snoopy/snoopy-sleeping.webp" alt="" width={282} height={111} draggable={false} />
          </span>
        </div>
      )}

      {/* The arm rests beside the record. It comes down when the listener connects. */}
      <div aria-hidden="true" className="mw-start-arm">
        <span className="mw-start-arm-base" />
        <svg className="mw-start-arm-tube" viewBox="0 0 40 104" focusable="false">
          <rect className="mw-start-ink-line" x="12.5" y="0.5" width="15" height="13" rx="5.5" />
          <rect className="mw-start-arm-weight" x="14" y="2" width="12" height="10" rx="4" />
          <path className="mw-start-arm-edge" d="M20 20V66L15.5 82" />
          <path className="mw-start-arm-core" d="M20 20V66L15.5 82" />
          <g transform="rotate(15.7 13.3 89.7)">
            <rect className="mw-start-ink-line" x="5.3" y="78.2" width="16" height="23" rx="6.5" />
            <rect className="mw-start-arm-paper" x="6.3" y="79.2" width="14" height="21" rx="5.5" />
            <rect className="mw-start-arm-head" x="8.3" y="81.2" width="10" height="17" rx="3.8" />
          </g>
        </svg>
        <span className="mw-start-arm-cap" />
        <svg className="mw-start-spark" viewBox="0 0 20 20" focusable="false"><path d={SPARKLE} /></svg>
        <svg className="mw-start-spark mw-start-spark-small" viewBox="0 0 20 20" focusable="false"><path d={SPARKLE} /></svg>
      </div>
    </div>
  );
}
