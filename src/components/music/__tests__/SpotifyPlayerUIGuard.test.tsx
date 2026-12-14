import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';

const mockRecentTracks = { current: [] as any[] };

vi.mock('@/hooks/useSpotify', () => ({
  useSpotifySession: () => ({ data: { accessToken: 'live-token' }, isError: false }),
  usePlaylists: () => ({ data: [], error: null }),
  useBirthdayMix: () => ({ data: [], error: null }),
  useTrackSavedStatus: () => ({ data: false }),
  useRecentlyPlayed: () => ({ data: mockRecentTracks.current, error: null }),
  usePlayerQueue: () => ({ data: null }),
  useSpotifyMutations: () => ({
    play: { mutateAsync: vi.fn() },
    toggleSave: { mutateAsync: vi.fn() },
    toggleShuffle: { mutateAsync: vi.fn() },
    toggleRepeat: { mutateAsync: vi.fn() },
  }),
}));

vi.mock('@/hooks/useLikedTracks', () => ({
  useLikedTracks: () => ({ data: { tracks: [] }, error: null }),
}));

vi.mock('@/hooks/usePlaylistMutations', () => ({
  usePlaylistMutations: () => ({ removeItems: { mutateAsync: vi.fn() }, reorderItems: { mutateAsync: vi.fn() } }),
}));

vi.mock('@/providers/SpotifyPlayerProvider', () => ({
  useSpotifyPlayer: () => ({
    player: null,
    deviceIdRef: { current: null },
    latestStateRef: { current: null },
    subscribe: () => () => {},
  }),
}));

import SpotifyPlayerUI from '../SpotifyPlayerUI';

describe('SpotifyPlayerUI setCurrentTrack live-mode guard', () => {
  const originalSpotifyLive = process.env.SPOTIFY_LIVE;
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env.SPOTIFY_LIVE = '1';
    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    localStorage.clear();
    useSpotifyPlayerStore.setState({
      currentTrack: null,
      duration: 0,
      queue: [],
      queueIndex: -1,
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    if (originalSpotifyLive === undefined) {
      delete process.env.SPOTIFY_LIVE;
    } else {
      process.env.SPOTIFY_LIVE = originalSpotifyLive;
    }
  });

  it('does not loop when recentTracks contains track_mock_* IDs in live mode', async () => {
    mockRecentTracks.current = [
      {
        track: {
          id: 'track_mock_1',
          name: 'Karma Police',
          uri: 'spotify:track:track_mock_1',
          duration_ms: 261000,
          artists: [{ name: 'Radiohead' }],
          album: { images: [{ url: '/soundscape_ref/finalui.png' }] },
        },
      },
    ];
    useSpotifyPlayerStore.setState({
      currentTrack: mockRecentTracks.current[0].track,
    });

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <SpotifyPlayerUI />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(useSpotifyPlayerStore.getState().currentTrack).toBeNull();
    });
  });

  it('handles local files (id: null) and unavailable tracks without looping in live mode', async () => {
    mockRecentTracks.current = [
      {
        track: {
          id: null,
          is_local: true,
          name: 'Local Demo',
          uri: 'spotify:local:Artist:Album:Local+Demo:180',
          duration_ms: 180000,
          artists: [{ name: 'Artist' }],
          album: { images: [] },
        },
      },
    ];

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <SpotifyPlayerUI />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(useSpotifyPlayerStore.getState().currentTrack?.name).toBe('Local Demo');
    });
  });
});
