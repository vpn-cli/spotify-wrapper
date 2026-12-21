import React from 'react';
import { render } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SoundWaves } from '../SoundWaves';
import { usePlayerVolumeStore } from '@/providers/volumeStore';

const screenSize = vi.hoisted(() => ({ isPhone: true }));

vi.mock('@/hooks/useIsBelowBreakpoint', () => ({
  useIsBelowBreakpoint: () => screenSize.isPhone,
  default: () => screenSize.isPhone,
}));

interface BarTiming {
  name: string;
  durationMs: number;
  delayMs: number;
}

function readBars(container: HTMLElement): BarTiming[] {
  return Array.from(container.querySelectorAll<HTMLElement>('.soundwave-bar')).map((bar) => ({
    name: bar.style.animationName,
    durationMs: Number(/^calc\((\d+)ms/.exec(bar.style.animationDuration)?.[1]),
    delayMs: Number(/^(-\d+)ms$/.exec(bar.style.animationDelay)?.[1]),
  }));
}

/** Where a bar is in its cycle when the animation starts: 0 is the low point, 0.5 is the crest. */
const startPoint = (bar: BarTiming) => ((-bar.delayMs % bar.durationMs) + bar.durationMs) % bar.durationMs / bar.durationMs;

/** How much later (as a part of one cycle) each bar is than the bar before it in the same train. */
function lagSteps(train: BarTiming[]): number[] {
  const steps: number[] = [];
  for (let i = 1; i < train.length; i++) {
    steps.push((((startPoint(train[i - 1]) - startPoint(train[i])) % 1) + 1) % 1);
  }
  return steps;
}

describe('SoundWaves wave trains', () => {
  beforeEach(() => {
    usePlayerVolumeStore.setState({ volume: 0.8 });
  });

  describe('on phones', () => {
    beforeEach(() => {
      screenSize.isPhone = true;
    });

    it('keeps 14 bars with the eq-bar names, a duration and a negative delay', () => {
      const { container } = render(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} />);
      const bars = readBars(container);
      expect(bars).toHaveLength(14);
      for (const bar of bars) {
        expect(bar.name).toMatch(/^eq-bar-[1-4]$/);
        expect(bar.durationMs).toBeGreaterThan(0);
        expect(bar.delayMs).toBeLessThan(0);
      }
    });

    it('gives the even bars one cycle and the odd bars a different cycle (two wave trains)', () => {
      const { container } = render(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} />);
      const bars = readBars(container);
      const swell = bars.filter((_, i) => i % 2 === 0);
      const ripple = bars.filter((_, i) => i % 2 === 1);
      expect(new Set(swell.map((bar) => bar.durationMs)).size).toBe(1);
      expect(new Set(ripple.map((bar) => bar.durationMs)).size).toBe(1);
      expect(swell[0].durationMs).not.toBe(ripple[0].durationMs);
      // The tall keyframes are on the swell and the small ones are on the ripple.
      for (const bar of swell) expect(bar.name).toMatch(/^eq-bar-[12]$/);
      for (const bar of ripple) expect(bar.name).toMatch(/^eq-bar-[34]$/);
    });

    it('starts each bar a constant part of a cycle after the bar on its left, so each crest moves left to right', () => {
      const { container } = render(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} />);
      const bars = readBars(container);
      for (const train of [bars.filter((_, i) => i % 2 === 0), bars.filter((_, i) => i % 2 === 1)]) {
        const steps = lagSteps(train);
        expect(steps).toHaveLength(6);
        for (const step of steps) {
          expect(step).toBeGreaterThan(0.05);
          expect(step).toBeLessThan(0.3);
          expect(Math.abs(step - steps[0])).toBeLessThan(0.01);
        }
      }
    });
  });

  describe('on desktop (rule 3: unchanged)', () => {
    beforeEach(() => {
      screenSize.isPhone = false;
    });

    it('keeps the equalizer timing', () => {
      const { container } = render(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} />);
      const bars = readBars(container);
      expect(bars).toHaveLength(14);
      expect(bars.slice(0, 4)).toEqual([
        { name: 'eq-bar-1', durationMs: 820, delayMs: -650 },
        { name: 'eq-bar-3', durationMs: 1140, delayMs: -1900 },
        { name: 'eq-bar-2', durationMs: 740, delayMs: -450 },
        { name: 'eq-bar-4', durationMs: 1260, delayMs: -2800 },
      ]);
      expect(new Set(bars.map((bar) => bar.durationMs)).size).toBe(14);
    });
  });
});
