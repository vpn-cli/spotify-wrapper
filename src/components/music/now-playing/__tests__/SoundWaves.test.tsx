import React from 'react';
import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SoundWaves } from '../SoundWaves';
import { usePlayerVolumeStore } from '@/providers/volumeStore';

// The canvas engine has its own tests (tideWaves.test.ts). Here it is a recorder.
const waves = vi.hoisted(() => ({ create: vi.fn(), set: vi.fn(), pulse: vi.fn(), destroy: vi.fn() }));

vi.mock('../tideWaves', () => ({
  createTideWaves: (canvas: HTMLCanvasElement) => {
    waves.create(canvas);
    return { set: waves.set, pulse: waves.pulse, destroy: waves.destroy };
  },
}));

/** What the component last told the canvas. */
const lastInput = () => waves.set.mock.calls.at(-1)?.[0] as { level: number; playing: boolean; still: boolean };

describe('SoundWaves', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    usePlayerVolumeStore.setState({ volume: 0.8 });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('draws the waves on one canvas that screen readers and taps ignore, with no bars', () => {
    const { container } = render(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} />);

    const canvases = container.querySelectorAll('canvas.soundwave-tide');
    expect(canvases.length).toBe(1);
    expect(canvases[0].getAttribute('aria-hidden')).toBe('true');
    expect(canvases[0].className).toContain('pointer-events-none');
    expect(container.querySelectorAll('.soundwave-bar').length).toBe(0);
    expect(waves.create).toHaveBeenCalledTimes(1);
    expect(waves.create).toHaveBeenCalledWith(canvases[0]);
  });

  it('runs the waves at a higher level while a song plays and sinks them low (0.15) when it is paused', () => {
    const { rerender } = render(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} />);

    expect(lastInput().level).toBeGreaterThan(0.5);
    expect(lastInput().playing).toBe(true);
    expect(lastInput().still).toBe(false);

    rerender(<SoundWaves currentTrack={{ id: 't1' }} isPaused={true} />);
    expect(lastInput()).toEqual({ level: 0.15, playing: false, still: false });
  });

  it('makes the waves taller when the volume is higher', () => {
    usePlayerVolumeStore.setState({ volume: 0.2 });
    const { unmount } = render(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} />);
    const quiet = lastInput().level;
    unmount();

    usePlayerVolumeStore.setState({ volume: 1 });
    render(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} />);
    expect(lastInput().level).toBeGreaterThan(quiet);
  });

  it('displays resting sticker r5c3 after being paused for 10 seconds and hides when playing', () => {
    const { rerender } = render(
      <SoundWaves currentTrack={{ id: 't1' }} isPaused={true} />
    );

    const stickerContainer = screen.getByTestId('resting-wave-sticker');
    expect(stickerContainer.className).toContain('opacity-0');

    // Advance 5 seconds (not yet)
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(stickerContainer.className).toContain('opacity-0');

    // Advance remaining 5 seconds (10 seconds total)
    act(() => {
      vi.advanceTimersByTime(5050);
    });
    expect(stickerContainer.className).toContain('opacity-100');

    // Resume playing -> fades out immediately
    rerender(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} />);
    expect(stickerContainer.className).toContain('opacity-0');
  });

  it('sends one tall wave when likeTrigger fires', () => {
    const { rerender } = render(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} likeTrigger={0} />);
    expect(waves.pulse).not.toHaveBeenCalled();

    rerender(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} likeTrigger={1} />);
    expect(waves.pulse).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(650);
    });
    expect(waves.pulse).toHaveBeenCalledTimes(1);
  });

  it('dips the waves for a moment at a track change', () => {
    const { rerender } = render(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} />);
    expect(lastInput().level).toBeGreaterThan(0.5);

    rerender(<SoundWaves currentTrack={{ id: 't2' }} isPaused={false} />);
    expect(lastInput().level).toBe(0.15);
    expect(lastInput().playing).toBe(true);

    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(lastInput().level).toBeGreaterThan(0.5);
  });

  it('shows one still picture when the panel is not active', () => {
    render(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} isPanelInactive />);
    expect(lastInput()).toEqual({ level: 0.15, playing: false, still: true });
  });

  it('shows one still picture when the page is hidden and runs again when it shows', () => {
    render(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} />);
    expect(lastInput().playing).toBe(true);

    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    try {
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(lastInput().playing).toBe(false);
      expect(lastInput().still).toBe(true);
    } finally {
      delete (document as unknown as Record<string, unknown>).hidden;
    }
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(lastInput().playing).toBe(true);
    expect(lastInput().still).toBe(false);
  });

  it('shows one still picture for reduced motion, and a like sends no wave', () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    try {
      const { rerender } = render(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} likeTrigger={0} />);
      expect(lastInput().playing).toBe(false);
      expect(lastInput().still).toBe(true);

      rerender(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} likeTrigger={1} />);
      expect(waves.pulse).not.toHaveBeenCalled();
    } finally {
      window.matchMedia = original;
    }
  });

  it('stops the canvas when it leaves the page', () => {
    const { unmount } = render(<SoundWaves currentTrack={{ id: 't1' }} isPaused={false} />);
    expect(waves.destroy).not.toHaveBeenCalled();
    unmount();
    expect(waves.destroy).toHaveBeenCalledTimes(1);
  });
});
