import React, { memo } from 'react';
import { useSeason } from '@/lib/season';

const Tulip = ({ at, size }: { at: string; size: number }) => (
  <svg className="absolute bottom-[4px] -translate-x-1/2" style={{ left: at }} width={size} height={size * 2} viewBox="0 0 10 20" fill="none">
    <path d="M5 19V8" stroke="var(--color-dark)" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M1 1l2 3 2-4 2 4 2-3v5a4 4 0 0 1-8 0z" fill="var(--color-vibrant)" />
  </svg>
);

/** On the holidays the tulips sleep, and pines with snow stand there. */
const Pine = ({ at, size }: { at: string; size: number }) => (
  <svg className="absolute bottom-[3px] -translate-x-1/2" style={{ left: at }} width={size * 1.7} height={size * 2.3} viewBox="0 0 20 27" fill="none">
    <path d="M10 23v4" stroke="var(--color-dark)" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M10 1 4 10h3L2.5 17H6L1 24h18l-5-7h3.500L13 10h3z" fill="color-mix(in srgb, var(--color-vibrant) 70%, var(--color-dark))" />
    <path d="M10 1 6.600 6 10 7.400 13.400 6zM4.300 14.300 2.500 17H6l2.200 1.300zM15.700 14.300l1.800 2.700H14l-2.200 1.300z" fill="var(--color-paper)" />
  </svg>
);

const Cloud = ({ at, top, width }: { at: string; top: string; width: number }) => (
  <svg className="absolute" style={{ left: at, top }} width={width} height={width / 2} viewBox="0 0 24 12" fill="var(--color-paper)">
    <path d="M4 12a4 4 0 0 1-.6-8A6 6 0 0 1 14 2.6 5 5 0 0 1 20 5.2 3.5 3.5 0 0 1 20 12z" />
  </svg>
);

/**
 * The road of the scooter Snoopy: hills, tulips and clouds behind the progress bar, and the moon where the song ends
 * (Vipin, 24 Dec 2026). Decoration only, in the album's colors, and it stands still.
 */
export const SnoopyRoad = memo(function SnoopyRoad() {
  const isWinter = useSeason() !== null;
  const Plant = isWinter ? Pine : Tulip;
  return (
    <div aria-hidden="true" data-testid="np-road" className="mw-np-road">
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 332 44" preserveAspectRatio="none">
        <path
          d="M0 44V40C4 30 22 26 44 25 78 24 84 34 118 32 158 29 170 13 212 12 252 11 262 26 292 25 314 24 328 30 332 40V44Z"
          fill="color-mix(in srgb, var(--color-vibrant) 16%, var(--color-light))"
        />
        <path
          d="M0 44V40C8 36 30 32 62 33 104 34 120 39 160 38 206 36 226 31 268 32 306 33 324 36 332 40V44Z"
          fill={isWinter ? 'var(--color-paper)' : 'color-mix(in srgb, var(--color-vibrant) 30%, var(--color-light))'}
        />
      </svg>
      <div className="mw-np-road-sky">
        <Cloud at="31%" top="6%" width={24} />
        <Cloud at="57%" top="-6%" width={19} />
        <svg className="absolute right-[4%] -top-[6%]" width="17" height="17" viewBox="0 0 24 24" fill="var(--color-vibrant)">
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />
        </svg>
      </div>
      <Plant at="43%" size={10} />
      <Plant at="46.5%" size={7.5} />
      <Plant at="70%" size={10} />
    </div>
  );
});
