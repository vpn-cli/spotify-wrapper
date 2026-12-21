import React from 'react';

/**
 * PR-24 cushion cover shape: the superellipse |x|^2.9 + |y|^2.9 = 1, as 4 cubic Béziers in 0–1 units
 * (at most 0.6% off the true curve). This exact path is set by MOTION_PLAN Phase 8c.1 task 1 (v25).
 * Every use reads this constant.
 */
export const CUSHION_PATH =
  'M1,0.5 C1,0.883 0.883,1 0.5,1 C0.117,1 0,0.883 0,0.5 C0,0.117 0.117,0 0.5,0 C0.883,0 1,0.117 1,0.5 Z';

export const CUSHION_CLIP_ID = 'mw-cushion';

/**
 * Mounts the shared <clipPath> once. objectBoundingBox units make the clip scale with its element,
 * including during the cover morph. Not display:none, so WebKit keeps resolving the reference.
 */
export const CushionClipDefs = React.memo(function CushionClipDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}>
      <defs>
        <clipPath id={CUSHION_CLIP_ID} clipPathUnits="objectBoundingBox">
          <path d={CUSHION_PATH} />
        </clipPath>
      </defs>
    </svg>
  );
});

/**
 * Clips its children to the cushion and frames them, without a stroke. Fills its parent.
 * The frame is a pink layer clipped by the same shape; the cover sits 1px inside it, clipped by the
 * same shape, so a ring of about 1px shows. `className` goes on the clipped cover, so backgrounds
 * stay inside the shape.
 */
export function CushionCover({
  children,
  className = '',
  sticker = false,
}: {
  children: React.ReactNode;
  className?: string;
  /**
   * A die-cut sticker edge around the ring: white paper and a thicker lower lip (styles below lg only).
   * The ring and the cover keep their 1px relation, 4px further in (PR-24).
   * Behind them lies the hover shadow, in the box of the lip, so it has the outline of the sticker
   * and not of the card (PR-42). It is inside the sticker, so it moves with the cover in a morph.
   */
  sticker?: boolean;
}) {
  const ringAndCover = (
    <>
      <div data-cushion-frame="" aria-hidden="true" className="mw-cushion mw-cushion-ring absolute inset-0" />
      <div data-cushion="" className={`mw-cushion absolute inset-px overflow-hidden ${className}`}>
        {children}
      </div>
    </>
  );
  if (!sticker) return <div className="relative h-full w-full">{ringAndCover}</div>;
  return (
    <div className="relative h-full w-full">
      <div aria-hidden="true" data-sticker-shadow="" className="mw-sticker-shadow absolute -inset-px">
        <div className="mw-cushion mw-sticker-shadow-shape h-full w-full" />
      </div>
      <div aria-hidden="true" className="mw-cushion mw-cushion-lip absolute -inset-px" />
      <div aria-hidden="true" className="mw-cushion mw-cushion-paper absolute inset-0" />
      <div className="absolute inset-1">{ringAndCover}</div>
    </div>
  );
}
