import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { VinylRecord, TRACK_CHANGE_SLIDE_IN_MS, TRACK_CHANGE_SLIDE_OUT_MS } from '../VinylRecord';

describe('VinylRecord interactions', () => {
  const mockTrack1 = {
    id: 'track1',
    uri: 'spotify:track:track1',
    name: 'Song One',
    album: { name: 'Album One', release_date: '2024-01-01', images: [{ url: 'https://example.com/cover1.jpg' }] },
  };

  const mockTrack2 = {
    id: 'track2',
    uri: 'spotify:track:track2',
    name: 'Song Two',
    album: { name: 'Album Two', release_date: '2025-05-01', images: [{ url: 'https://example.com/cover2.jpg' }] },
  };

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('flips between side A and side B and manages inert/aria-hidden', () => {
    const { container } = render(<VinylRecord currentTrack={mockTrack1} isPaused={false} />);
    const flipper = container.querySelector('.vinyl-flipper');
    const sideA = screen.getByRole('button', { name: /flip record to side b/i });
    const sideB = container.querySelector('.vinyl-back') as HTMLElement;

    expect(flipper?.classList.contains('vinyl-flipped')).toBe(false);
    expect(sideA.hasAttribute('inert')).toBe(false);
    expect(sideB.hasAttribute('inert')).toBe(true);
    expect(sideB.getAttribute('aria-hidden')).toBe('true');

    act(() => {
      fireEvent.click(sideA);
    });

    expect(flipper?.classList.contains('vinyl-flipped')).toBe(true);
    expect(sideA.hasAttribute('inert')).toBe(true);
    expect(sideB.hasAttribute('inert')).toBe(false);
    expect(screen.getByText('Album One')).toBeDefined();
    expect(screen.getByText('2024')).toBeDefined();
  });

  it('transitions sleeve and updates display cover on track change', () => {
    const { rerender } = render(<VinylRecord currentTrack={mockTrack1} isPaused={false} />);
    expect((screen.getByAltText('Album Cover') as HTMLImageElement).src).toContain('cover1.jpg');

    rerender(<VinylRecord currentTrack={mockTrack2} isPaused={false} />);

    act(() => {
      vi.advanceTimersByTime(TRACK_CHANGE_SLIDE_IN_MS + TRACK_CHANGE_SLIDE_OUT_MS + 10);
    });

    expect((screen.getByAltText('Album Cover') as HTMLImageElement).src).toContain('cover2.jpg');
  });
});
