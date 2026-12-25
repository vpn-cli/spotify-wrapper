import React from 'react';

/** A cut paper snowflake: white paper with the ring of the other stickers. */
export function Snowflake({ size, ring = true }: { size: number; ring?: boolean }) {
  const arms = [0, 60, 120].map((turn) => (
    <path key={turn} d="M12 2v20M8.6 4.2 12 7.4l3.4-3.2M8.6 19.8 12 16.6l3.4 3.2" transform={`rotate(${turn} 12 12)`} />
  ));
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {ring && <g stroke="color-mix(in srgb, var(--color-vibrant) 42%, var(--color-paper))" strokeWidth="4.2">{arms}</g>}
      <g stroke="var(--color-paper)" strokeWidth="2.2">{arms}</g>
    </svg>
  );
}
