import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FrequenciesSection } from '../FrequenciesSection';

const mockUsePrefersReducedMotion = vi.fn(() => false);

vi.mock('@/hooks/usePrefersReducedMotion', () => ({
  usePrefersReducedMotion: () => mockUsePrefersReducedMotion(),
}));

vi.mock('@/hooks/useSpotify', () => ({
  useTopTracks: () => ({
    data: [
      {
        id: 't1',
        uri: 'spotify:track:t1',
        name: 'Track 1',
        duration_ms: 180000,
        artists: [{ id: 'a1', name: 'Artist A' }],
        album: { images: [{ url: '/soundscape_ref/finalui.png' }] },
      },
      {
        id: 't2',
        uri: 'spotify:track:t2',
        name: 'Track 2',
        duration_ms: 200000,
        artists: [
          { id: 'a1', name: 'Artist A' },
          { id: 'a2', name: 'Artist B' },
        ],
        album: { images: [{ url: '/soundscape_ref/finalui.png' }] },
      },
    ],
    isLoading: false,
    isError: false,
    error: null,
  }),
  useTopArtists: () => ({
    data: [],
    isLoading: false,
    isError: false,
    error: null,
  }),
}));

describe('FrequenciesSection', () => {
  beforeEach(() => {
    mockUsePrefersReducedMotion.mockReturnValue(false);
  });

  it('renders stat numbers with NumberFlow and passes animated=true when motion is allowed', () => {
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

    expect(screen.getByText('Unique Artists')).toBeDefined();
    expect(screen.getByText('Collab Tracks')).toBeDefined();
    expect(screen.getByText('Most tracks in your top 20')).toBeDefined();

    const flows = Array.from(container.querySelectorAll('number-flow-react')) as Array<HTMLElement & { animated?: boolean; data?: { value: number } }>;
    expect(flows).toHaveLength(3);
    expect(flows.map((el) => el.data?.value)).toEqual([2, 1, 2]);
    expect(flows.every((el) => el.animated === true)).toBe(true);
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

    const flows = Array.from(container.querySelectorAll('number-flow-react')) as Array<HTMLElement & { animated?: boolean }>;
    expect(flows).toHaveLength(3);
    expect(flows.every((el) => el.animated === false)).toBe(true);
  });
});
