import React from 'react';
import { render, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SoundWaves } from '../SoundWaves';
import { usePlayerVolumeStore } from '@/providers/volumeStore';

describe('SoundWaves', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    usePlayerVolumeStore.setState({ volume: 0.8 });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders 14 soundwave bars as rounded pills with clear gaps', () => {
    const { container } = render(
      <SoundWaves currentTrack={{ id: 't1' }} isPaused={false} />
    );

    const bars = container.querySelectorAll('.soundwave-bar');
    expect(bars.length).toBe(14);
    expect(bars[0].className).toContain('rounded-full');
  });

  it('drives container --wave-level higher when playing and sinks low (0.15) when paused', () => {
    const { container, rerender } = render(
      <SoundWaves currentTrack={{ id: 't1' }} isPaused={false} />
    );

    const waveContainer = container.querySelector('.soundwave-bar')?.parentElement as HTMLElement;
    expect(waveContainer).not.toBeNull();
    const playingLevel = parseFloat(waveContainer.style.getPropertyValue('--wave-level'));
    expect(playingLevel).toBeGreaterThan(0.5);

    rerender(<SoundWaves currentTrack={{ id: 't1' }} isPaused={true} />);
    const pausedLevel = parseFloat(waveContainer.style.getPropertyValue('--wave-level'));
    expect(pausedLevel).toBe(0.15);
  });

  it('triggers ripple on bars when likeTrigger fires', () => {
    const { container, rerender } = render(
      <SoundWaves currentTrack={{ id: 't1' }} isPaused={false} likeTrigger={0} />
    );

    expect(container.querySelectorAll('.is-rippling').length).toBe(0);

    rerender(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} likeTrigger={1} />);
    expect(container.querySelectorAll('.is-rippling').length).toBe(14);

    act(() => {
      vi.advanceTimersByTime(650);
    });
    expect(container.querySelectorAll('.is-rippling').length).toBe(0);
  });

  it('configures equalizer bars with keyframes, durations divided by --wave-speed, and negative delays', () => {
    const { container } = render(
      <SoundWaves currentTrack={{ id: 't1' }} isPaused={false} />
    );

    const waveContainer = container.querySelector('.soundwave-bar')?.parentElement as HTMLElement;
    expect(waveContainer.style.getPropertyValue('--wave-speed')).toBe('1');

    const bars = container.querySelectorAll<HTMLElement>('.soundwave-bar');
    expect(bars.length).toBe(14);

    for (let i = 0; i < bars.length; i++) {
      const animName = bars[i].style.animationName;
      const animDur = bars[i].style.animationDuration;
      const animDelay = bars[i].style.animationDelay;

      expect(animName).toMatch(/^eq-bar-[1-4]$/);
      expect(animDur).toMatch(/^calc\(\d+ms \/ var\(--wave-speed, 1\)\)$/);
      expect(animDelay).toMatch(/^-\d+ms$/);

      if (i > 0) {
        const prevAnimName = bars[i - 1].style.animationName;
        const prevAnimDur = bars[i - 1].style.animationDuration;
        expect(animName).not.toBe(prevAnimName);
        expect(animDur).not.toBe(prevAnimDur);
      }
    }
  });
});
