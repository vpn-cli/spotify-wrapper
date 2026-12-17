import React from 'react';

/**
 * PR-24 cushion cover shape: one closed path of cubic Béziers in 0–1 units.
 * Corners are about as round as --radius-card at 200px (r = 0.08), and the middle of each side
 * bulges outward by 3% of the side length (the sides end 0.03 inside the box, the middles touch it).
 * Generated once; every use (clip and frame) reads this constant.
 */
export const CUSHION_PATH =
  'M0.5,0C0.63,0 0.76,0.01 0.89,0.03C0.9283,0.0359 0.9641,0.0717 0.97,0.11' +
  'C0.99,0.24 1,0.37 1,0.5C1,0.63 0.99,0.76 0.97,0.89C0.9641,0.9283 0.9283,0.9641 0.89,0.97' +
  'C0.76,0.99 0.63,1 0.5,1C0.37,1 0.24,0.99 0.11,0.97C0.0717,0.9641 0.0359,0.9283 0.03,0.89' +
  'C0.01,0.76 0,0.63 0,0.5C0,0.37 0.01,0.24 0.03,0.11C0.0359,0.0717 0.0717,0.0359 0.11,0.03' +
  'C0.24,0.01 0.37,0 0.5,0Z';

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

/** The pink frame: the same outline drawn over the clipped cover, with a stroke that doesn't scale. */
export const CushionFrame = React.memo(function CushionFrame() {
  return (
    <svg
      data-cushion-frame=""
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
    >
      <path d={CUSHION_PATH} fill="none" stroke="var(--color-muted)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
    </svg>
  );
});

/**
 * Clips its children to the cushion and draws the frame on top. Fills its parent.
 * `className` goes on the clipped element, so backgrounds stay inside the shape.
 */
export function CushionCover({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="relative h-full w-full">
      <div data-cushion="" className={`mw-cushion h-full w-full overflow-hidden ${className}`}>
        {children}
      </div>
      <CushionFrame />
    </div>
  );
}
