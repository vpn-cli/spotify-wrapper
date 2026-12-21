import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { VinylRecord } from '../VinylRecord';
import { TRACK_CHANGE_TOTAL_MS, VINYL_SPIN_DOWN_MS, VINYL_SPIN_UP_MS } from '../vinylConstants';
import { useMemoriesStore } from '@/store/useMemoriesStore';

const screenSize = vi.hoisted(() => ({ isPhone: true }));

vi.mock('@/hooks/useIsBelowBreakpoint', () => ({
  useIsBelowBreakpoint: () => screenSize.isPhone,
  default: () => screenSize.isPhone,
}));

vi.mock('@/lib/memoriesClient', () => ({
  memoriesFetch: vi.fn().mockResolvedValue({ ok: true, json: async () => [] }),
}));

const trackWithMemory = {
  id: 'track1',
  uri: 'spotify:track:track1',
  name: 'Song One',
  album: { images: [{ url: 'https://example.com/cover1.jpg' }] },
};

const trackWithoutMemory = {
  id: 'track2',
  uri: 'spotify:track:track2',
  name: 'Song Two',
  album: { images: [{ url: 'https://example.com/cover2.jpg' }] },
};

/** A stand-in for the browser's spin animation: it records what the component tells it. */
function makeSpin() {
  const spin = {
    animationName: 'vinyl-spin',
    playState: 'running',
    playbackRate: 1,
    play: vi.fn(() => {
      spin.playState = 'running';
    }),
    pause: vi.fn(() => {
      spin.playState = 'paused';
    }),
    updatePlaybackRate: vi.fn((rate: number) => {
      spin.playbackRate = rate;
    }),
  };
  return spin;
}

type ImagePrototype = { getAnimations?: () => unknown[] };

describe('VinylRecord toy record player', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    screenSize.isPhone = true;
    useMemoriesStore.setState({
      memories: [
        {
          id: 'mem-1',
          spotifyUri: 'spotify:track:track1',
          entityType: 'track',
          note: 'Summer road trip memory',
          category: 'ROAD TRIP',
          dateLabel: 'Aug 2024',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      isLoading: false,
      error: null,
    });
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    delete (HTMLImageElement.prototype as ImagePrototype).getAnimations;
  });

  describe('on phones', () => {
    it('shows the platter, the grooves, the tonearm and a larger label', () => {
      const { container } = render(<VinylRecord currentTrack={trackWithoutMemory} isPaused={false} />);
      expect(container.querySelector('.vinyl-platter')).not.toBeNull();
      expect(container.querySelector('.vinyl-grooves')).not.toBeNull();
      expect(container.querySelector('.vinyl-tonearm')).not.toBeNull();
      expect(container.querySelector('.vinyl-label')).not.toBeNull();
      const root = container.firstElementChild as HTMLElement;
      expect(root.style.getPropertyValue('--vinyl-label-size')).toBe('30%');
    });

    it('hides the tonearm and the face from assistive technology', () => {
      const { container } = render(<VinylRecord currentTrack={trackWithoutMemory} isPaused={false} />);
      expect(container.querySelector('.vinyl-tonearm')?.getAttribute('aria-hidden')).toBe('true');
      expect(container.querySelector('.vinyl-label-face')?.getAttribute('aria-hidden')).toBe('true');
    });

    it('puts the tonearm down while the song plays and parks it on pause', () => {
      const { container, rerender } = render(<VinylRecord currentTrack={trackWithoutMemory} isPaused={false} />);
      const arm = container.querySelector('.vinyl-tonearm') as HTMLElement;
      expect(arm.dataset.state).toBe('playing');

      rerender(<VinylRecord currentTrack={trackWithoutMemory} isPaused={true} />);
      expect(arm.dataset.state).toBe('parked');

      rerender(<VinylRecord currentTrack={trackWithoutMemory} isPaused={false} />);
      expect(arm.dataset.state).toBe('playing');
    });

    it('parks the tonearm while the record shows side B', () => {
      const { container } = render(<VinylRecord currentTrack={trackWithoutMemory} isPaused={false} />);
      const arm = container.querySelector('.vinyl-tonearm') as HTMLElement;

      fireEvent.click(screen.getByRole('button', { name: /flip record to side b/i }));
      expect(arm.dataset.state).toBe('parked');

      fireEvent.click(screen.getByRole('button', { name: /flip record to front/i }));
      expect(arm.dataset.state).toBe('playing');
    });

    it('parks the tonearm while the record changes, then puts it down again', () => {
      const { container, rerender } = render(<VinylRecord currentTrack={trackWithMemory} isPaused={false} />);
      const arm = container.querySelector('.vinyl-tonearm') as HTMLElement;
      expect(arm.dataset.state).toBe('playing');

      rerender(<VinylRecord currentTrack={trackWithoutMemory} isPaused={false} />);
      expect(arm.dataset.state).toBe('parked');

      act(() => {
        vi.advanceTimersByTime(TRACK_CHANGE_TOTAL_MS + 50);
      });
      expect(arm.dataset.state).toBe('playing');
    });

    it('parks the tonearm when the Now Playing sheet is closed', () => {
      const { container } = render(
        <VinylRecord currentTrack={trackWithoutMemory} isPaused={false} isPanelInactive />
      );
      expect((container.querySelector('.vinyl-tonearm') as HTMLElement).dataset.state).toBe('parked');
    });

    it('shows the face awake while the song plays and asleep on pause', () => {
      const { container, rerender } = render(<VinylRecord currentTrack={trackWithoutMemory} isPaused={false} />);
      const face = container.querySelector('.vinyl-label-face') as SVGElement;
      expect(face.dataset.state).toBe('awake');

      rerender(<VinylRecord currentTrack={trackWithoutMemory} isPaused={true} />);
      expect(face.dataset.state).toBe('asleep');
    });

    it('keeps the "memory saved" mark, and shows it together with the face', () => {
      const { container } = render(<VinylRecord currentTrack={trackWithMemory} isPaused={false} />);
      const mark = screen.getByTitle('Memory saved');
      expect(mark.className).toContain('vinyl-label-mark');
      expect(mark.querySelector('path')?.getAttribute('d')).toContain('M17 3H7');
      expect(container.querySelector('.vinyl-label-face')).not.toBeNull();
    });

    it('slows the record to a stop on pause and keeps its angle (no class swap on the picture)', () => {
      const spin = makeSpin();
      (HTMLImageElement.prototype as ImagePrototype).getAnimations = () => [spin];
      const { rerender } = render(<VinylRecord currentTrack={trackWithoutMemory} isPaused={false} />);
      const picture = screen.getByAltText('Album Cover');
      expect(picture.className).toContain('vinyl-spin');
      expect(spin.pause).not.toHaveBeenCalled();

      rerender(<VinylRecord currentTrack={trackWithoutMemory} isPaused={true} />);
      // The spin class stays: the animation is paused, not removed, so the angle does not jump to zero.
      expect(picture.className).toContain('vinyl-spin');
      expect(spin.pause).not.toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(VINYL_SPIN_DOWN_MS / 2);
      });
      expect(spin.playbackRate).toBeGreaterThan(0);
      expect(spin.playbackRate).toBeLessThan(1);

      act(() => {
        vi.advanceTimersByTime(VINYL_SPIN_DOWN_MS / 2 + 100);
      });
      expect(spin.playbackRate).toBe(0);
      expect(spin.pause).toHaveBeenCalledTimes(1);
    });

    it('brings the record back up to speed on play', () => {
      const spin = makeSpin();
      (HTMLImageElement.prototype as ImagePrototype).getAnimations = () => [spin];
      const { rerender } = render(<VinylRecord currentTrack={trackWithoutMemory} isPaused={true} />);
      // A record that starts paused does not turn at all.
      expect(spin.pause).toHaveBeenCalledTimes(1);

      rerender(<VinylRecord currentTrack={trackWithoutMemory} isPaused={false} />);
      expect(spin.play).toHaveBeenCalledTimes(1);
      act(() => {
        vi.advanceTimersByTime(VINYL_SPIN_UP_MS + 100);
      });
      expect(spin.playbackRate).toBe(1);
      expect(spin.playState).toBe('running');
    });

    it('stops the record at once when the sheet closes', () => {
      const spin = makeSpin();
      (HTMLImageElement.prototype as ImagePrototype).getAnimations = () => [spin];
      const { rerender } = render(<VinylRecord currentTrack={trackWithoutMemory} isPaused={false} />);
      expect(spin.pause).not.toHaveBeenCalled();

      rerender(<VinylRecord currentTrack={trackWithoutMemory} isPaused={false} isPanelInactive />);
      expect(spin.pause).toHaveBeenCalledTimes(1);
    });
  });

  // Vipin, 21 Dec 2026: every UI change goes on desktop too. The record does not read the screen size.
  describe('on desktop (the same record player)', () => {
    beforeEach(() => {
      screenSize.isPhone = false;
    });

    it('renders the platter, the grooves, the tonearm, the face and the 30% label', () => {
      const { container } = render(<VinylRecord currentTrack={trackWithMemory} isPaused={false} />);
      expect(container.querySelector('.vinyl-platter')).not.toBeNull();
      expect(container.querySelector('.vinyl-grooves')).not.toBeNull();
      expect(container.querySelector('.vinyl-tonearm')?.getAttribute('data-state')).toBe('playing');
      expect(container.querySelector('.vinyl-label-face')?.getAttribute('data-state')).toBe('awake');
      expect(container.querySelector('.vinyl-label')).not.toBeNull();
      const root = container.firstElementChild as HTMLElement;
      expect(root.style.getPropertyValue('--vinyl-label-size')).toBe('30%');
      expect(screen.getByTitle('Memory saved').className).toContain('vinyl-label-mark');
    });

    it('spins with one class and slows the record down from script on pause', () => {
      const spin = makeSpin();
      (HTMLImageElement.prototype as ImagePrototype).getAnimations = () => [spin];
      const { rerender } = render(<VinylRecord currentTrack={trackWithoutMemory} isPaused={false} />);
      const picture = screen.getByAltText('Album Cover');
      expect(picture.className).toMatch(/vinyl-spin(\s|$)/);
      expect(picture.className).not.toContain('vinyl-spin-running');

      rerender(<VinylRecord currentTrack={trackWithoutMemory} isPaused={true} />);
      expect(picture.className).toMatch(/vinyl-spin(\s|$)/);
      act(() => {
        vi.advanceTimersByTime(VINYL_SPIN_DOWN_MS + 100);
      });
      expect(spin.pause).toHaveBeenCalledTimes(1);
    });
  });
});
