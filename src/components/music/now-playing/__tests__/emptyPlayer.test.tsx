import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { NowPlayingPanel } from '../NowPlayingPanel';

const SONG = {
  id: 'track-1',
  name: 'Lake Day',
  artists: [{ id: 'artist-1', name: 'Paper Boats' }],
  album: { id: 'album-1', name: 'Little Lamps', images: [{ url: 'https://example.com/cover.jpg' }] },
  duration_ms: 228_000,
};
const nothing = () => {};
const later = async () => {};

function openPlayer(currentTrack: typeof SONG | null) {
  useSpotifyPlayerStore.setState({ currentTrack, duration: currentTrack?.duration_ms ?? 0, isPaused: true, accountTier: 'premium', isReady: true });
  const { container } = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NowPlayingPanel
        showLyrics={false}
        onToggleLyrics={nothing}
        toggleSaveTrack={later}
        getPositionMs={() => 0}
        onSeek={nothing}
        onDragSeek={nothing}
        token="mock-token"
        togglePlay={later}
        prevTrack={nothing}
        nextTrack={nothing}
        toggleShuffle={later}
        toggleRepeat={later}
        onExpandQueue={nothing}
        playQueueItem={later}
        playTrack={later}
        playContextTrack={later}
        handleAddToQueue={later}
      />
    </QueryClientProvider>
  );
  return container;
}

describe('Now Playing without a song', () => {
  beforeEach(() => useSpotifyPlayerStore.setState({ currentTrack: null, duration: 0, queue: [], queueIndex: -1 }));

  // A second drawing for "no song" was forgotten once: it kept the look of the first version.
  it.each([
    ['a song', SONG],
    ['no song', null],
  ])('has the paper box, the road and the strip of controls with %s', (_, song) => {
    const container = openPlayer(song);
    expect(container.querySelector('.mw-np-stage .mw-np-stage-tape')).not.toBeNull();
    expect(container.querySelector('.mw-np-stage .vinyl-tonearm')).not.toBeNull();
    expect(container.querySelector('.mw-np-song')).not.toBeNull();
    expect(screen.getByTestId('np-road')).toBeTruthy();
    expect(screen.getByTestId('np-main-controls').className).toContain('mw-deck');
  });

  it('shows a sleeping record, and its buttons rest', () => {
    const container = openPlayer(null);
    expect(screen.getByText('Nothing playing yet')).toBeTruthy();
    expect(screen.getByTestId('np-resting-record').querySelector('[data-state="asleep"]')).not.toBeNull();
    const buttons = within(screen.getByTestId('np-main-controls')).getAllByRole<HTMLButtonElement>('button', { hidden: true });
    expect(buttons).toHaveLength(5);
    expect(buttons.every((button) => button.disabled)).toBe(true);

    const bar = screen.getByRole('slider', { name: 'Playback progress', hidden: true });
    expect(bar.getAttribute('aria-disabled')).toBe('true');
    expect(container.querySelector<HTMLElement>('.progress-fill')?.style.transform).toBe('scaleX(0)');
  });

  it('with a song the buttons and the bar work', () => {
    openPlayer(SONG);
    expect(screen.queryByTestId('np-resting-record')).toBeNull();
    const buttons = within(screen.getByTestId('np-main-controls')).getAllByRole<HTMLButtonElement>('button', { hidden: true });
    expect(buttons.some((button) => button.disabled)).toBe(false);
    expect(screen.getByRole('slider', { name: 'Playback progress', hidden: true }).hasAttribute('aria-disabled')).toBe(false);
  });
});
