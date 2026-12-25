import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';

const page = vi.hoisted(() => ({ draws: 0 }));

vi.mock('@/hooks/useIsMobile', () => ({ useIsMobile: () => true }));
// Not React.memo, so each draw of the parent counts.
vi.mock('../home/HomeTab', () => ({
  HomeTab: () => {
    page.draws += 1;
    return <p>Home</p>;
  },
}));
vi.mock('@/hooks/useSpotify', () => ({
  useSpotifySession: () => ({ data: { accessToken: 'live-token' }, isError: false }),
  usePlaylists: () => ({ data: [], error: null }),
  useBirthdayMix: () => ({ data: [], error: null }),
  useTrackSavedStatus: () => ({ data: false }),
  useRecentlyPlayed: () => ({ data: [], error: null }),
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

const originalFetch = global.fetch;

beforeEach(() => {
  global.fetch = vi.fn().mockImplementation(() => Promise.resolve(new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })));
  localStorage.clear();
  useSpotifyPlayerStore.setState({
    currentTrack: { id: 'song-1', uri: 'spotify:track:song-1', name: 'Swing Set', duration_ms: 200000, artists: [{ name: 'The Quiet Corner' }], album: { images: [] } },
    duration: 200000,
    queue: [],
    queueIndex: -1,
    isPaused: true,
  });
});

afterEach(() => {
  cleanup();
  global.fetch = originalFetch;
});

describe('Now Playing on a phone', () => {
  it('opens and closes without a new draw of the page behind it', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SpotifyPlayerUI />
      </QueryClientProvider>,
    );
    const mini = screen.getByTestId('mobile-mini-player').querySelector('button')!;
    // The press gets the player ready; only the open and the close count here.
    fireEvent.pointerDown(mini);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });
    const before = page.draws;

    fireEvent.click(mini);
    const panel = document.querySelector('.mw-now-playing-panel')!;
    await waitFor(() => expect(panel).toHaveAttribute('data-sheet-state', 'open'), { timeout: 3000 });
    expect(page.draws).toBe(before);

    fireEvent.click(screen.getByRole('button', { name: 'Minimize Now Playing' }));
    await waitFor(() => expect(panel).toHaveAttribute('data-sheet-state', 'closed'), { timeout: 3000 });
    expect(page.draws).toBe(before);
  });

  it('says so while it moves, so the snow and the lights can rest', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SpotifyPlayerUI />
      </QueryClientProvider>,
    );
    const mini = screen.getByTestId('mobile-mini-player').querySelector('button')!;
    fireEvent.pointerDown(mini);
    fireEvent.click(mini);
    const html = document.documentElement;
    expect(html).toHaveAttribute('data-sheet-moving');
    const panel = document.querySelector('.mw-now-playing-panel')!;
    await waitFor(() => expect(panel).toHaveAttribute('data-sheet-state', 'open'), { timeout: 3000 });
    expect(html).not.toHaveAttribute('data-sheet-moving');
  });
});
