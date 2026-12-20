"use client";

import React, { useId, useRef } from 'react';
import { m } from 'motion/react';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { spring } from '@/lib/motion/presets';
import { useDelegatedTapRecovery } from '@/lib/motion/tapRecovery';

export interface SegmentedControlOption<T extends string = string> {
  value: T;
  label: string;
}

export const TIME_RANGE_OPTIONS: SegmentedControlOption<'short_term' | 'medium_term' | 'long_term'>[] = [
  { value: 'short_term', label: '4 weeks' },
  { value: 'medium_term', label: '6 months' },
  { value: 'long_term', label: 'All time' },
];

export interface SegmentedControlProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options?: readonly SegmentedControlOption<T>[] | SegmentedControlOption<T>[];
  ariaLabel?: string;
  className?: string;
}

export const SegmentedControl = React.memo(function SegmentedControl<T extends string = string>({
  value,
  onChange,
  options = TIME_RANGE_OPTIONS as unknown as SegmentedControlOption<T>[],
  ariaLabel = 'Time range filter',
  className = '',
}: SegmentedControlProps<T>) {
  const pillLayoutId = `segmented-pill-${useId()}`;
  const prefersReducedMotion = usePrefersReducedMotion();
  const groupRef = useRef<HTMLDivElement>(null);

  const { consumeClick } = useDelegatedTapRecovery<string>({
    containerRef: groupRef,
    getKey: (target) => {
      const btn = target?.closest<HTMLButtonElement>('button[data-segment-value]');
      const val = btn?.dataset.segmentValue;
      return btn && val !== undefined ? { key: val, element: btn } : null;
    },
    onRecover: (val) => {
      onChange(val as T);
    },
  });

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={ariaLabel}
      className={`inline-flex items-center bg-[var(--color-light)] p-1 rounded-full lg:rounded-xl border border-[var(--color-light)] shrink-0 gap-1 ${className}`}
    >
      {options.map((option) => {
        const isSelected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            data-segment-value={option.value}
            onClick={() => {
              if (!consumeClick(option.value)) return;
              onChange(option.value);
            }}
            className={`relative font-pixel text-meta min-h-[44px] lg:min-h-[32px] px-3.5 py-1.5 rounded-full lg:rounded-lg font-bold transition-[color,background-color,border-color,scale] flex items-center justify-center cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)] active:scale-95 ${
              isSelected
                ? 'text-[var(--on-vibrant)]'
                : 'text-[var(--color-dark)] hover:text-[var(--color-dark)] hover:bg-white/60'
            }`}
          >
            {isSelected && (
              <m.span
                layoutId={pillLayoutId}
                aria-hidden="true"
                transition={prefersReducedMotion ? { duration: 0 } : spring.snappy}
                className="absolute inset-0 rounded-full lg:rounded-lg bg-[var(--color-vibrant)] shadow-xs pointer-events-none"
              />
            )}
            <span className="relative z-10">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}) as <T extends string = string>(props: SegmentedControlProps<T>) => React.ReactElement;
