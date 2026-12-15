import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockUseTopTracks = vi.fn();
const mockUseTopArtists = vi.fn();
const mockUsePrefersReducedMotion = vi.fn(() => false);

vi.mock('@/hooks/useSpotify', () => ({
  useTopTracks: (...args: unknown[]) => mockUseTopTracks(...args),
  useTopArtists: (...args: unknown[]) => mockUseTopArtists(...args),
}));

vi.mock('@/hooks/usePrefersReducedMotion', () => ({
  usePrefersReducedMotion: () => mockUsePrefersReducedMotion(),
}));

import { FrequenciesSection } from '../FrequenciesSection';

const MEDIUM_TRACKS = [
  {
    id: 't1',
    name: 'Song One',
    uri: 'spotify:track:t1',
    duration_ms: 180000,
    artists: [{ id: 'a1', name: 'Artist A' }],
    album: { images: [] },
  },
  {
    id: 't2',
    name: 'Song Two',
    uri: 'spotify:track:t2',
    duration_ms: 200000,
    artists: [
      { id: 'a1', name: 'Artist A' },
      { id: 'a2', name: 'Artist B' },
    ],
    album: { images: [] },
  },
];

const SHORT_TRACKS = [
  {
    id: 't3',
    name: 'Song Three',
    uri: 'spotify:track:t3',
    duration_ms: 210000,
    artists: [{ id: 'a3', name: 'Artist C' }],
    album: { images: [] },
  },
];

describe('FrequenciesSection', () => {
  beforeEach(() => {
    mockUsePrefersReducedMotion.mockReturnValue(false);
    mockUseTopTracks.mockImplementation((range: string) => ({
      data: range === 'short_term' ? SHORT_TRACKS : MEDIUM_TRACKS,
      isLoading: false,
      isError: false,
      error: null,
    }));
    mockUseTopArtists.mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      error: null,
    });
  });

  it('renders NumberFlow stat elements and updates when switching time range', () => {
    const { container } = render(
      <FrequenciesSection
        onPlayTrack={vi.fn()}
        onPlayTracks={vi.fn()}
        onAddToQueue={vi.fn()}
        onAddToPlaylist={vi.fn()}
        onClickArtist={vi.fn()}
        onAddMemory={vi.fn()}
        rateLimitTimer={null}
      />
    );

    const flowEls = Array.from(container.querySelectorAll('number-flow-react')) as Array<
      HTMLElement & { animated?: boolean; respectMotionPreference?: boolean; data?: { valueAsString?: string } }
    >;
    expect(flowEls).toHaveLength(3);
    expect(flowEls.map((el) => el.data?.valueAsString)).toEqual(['2', '1', '2']);
    expect(flowEls.every((el) => el.animated === true && el.respectMotionPreference === true)).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Short Term/i }));

    const updatedFlowEls = Array.from(container.querySelectorAll('number-flow-react')) as Array<
      HTMLElement & { data?: { valueAsString?: string } }
    >;
    expect(updatedFlowEls.map((el) => el.data?.valueAsString)).toEqual(['1', '0', '1']);
  });

  it('disables NumberFlow animation when prefers-reduced-motion is active', () => {
    mockUsePrefersReducedMotion.mockReturnValue(true);

    const { container } = render(
      <FrequenciesSection
        onPlayTrack={vi.fn()}
        onPlayTracks={vi.fn()}
        onAddToQueue={vi.fn()}
        onAddToPlaylist={vi.fn()}
        onClickArtist={vi.fn()}
        onAddMemory={vi.fn()}
        rateLimitTimer={null}
      />
    );

    const flowEls = Array.from(container.querySelectorAll('number-flow-react')) as Array<
      HTMLElement & { animated?: boolean; respectMotionPreference?: boolean }
    >;
    expect(flowEls).toHaveLength(3);
    expect(flowEls.every((el) => el.animated === false && el.respectMotionPreference === true)).toBe(true);
  });
});
