import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextSongTicket } from '../NextSongTicket';
import { isUnconfirmedEmpty, nextInSpotifyQueue } from '../useNextSong';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';

/** Each time the ticket reads Spotify's queue: may it ask Spotify? */
const asked: boolean[] = [];
vi.mock('@/hooks/useSpotify', async () => {
  const { useQuery } = await import('@tanstack/react-query');
  return {
    usePlayerQueue: ({ enabled }: { enabled: boolean }) => {
      asked.push(enabled);
      return useQuery({ queryKey: ['spotify', 'playerQueue'], queryFn: () => new Promise(() => {}), enabled });
    },
  };
});

const song = (id: string, name: string) => ({
  track: { id, uri: `spotify:track:${id}`, name, artists: [{ name: 'Paper Boats' }], album: { images: [{ url: `/${id}.webp`, width: 64 }] } },
});
const LIST = [song('a', 'Two Cats, One Moon'), song('b', 'Lake Day'), song('c', 'Swing Set')];

function setup(spotifyQueue?: unknown[] | null, isActive = true, isUnconfirmed = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (spotifyQueue !== undefined) client.setQueryData(['spotify', 'playerQueue'], spotifyQueue && { queue: spotifyQueue, isUnconfirmed });
  const onPlayNext = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <NextSongTicket onPlayNext={onPlayNext} isActive={isActive} />
    </QueryClientProvider>
  );
  return { onPlayNext, ticket: () => screen.getByTestId('np-next-ticket') };
}

describe('NextSongTicket', () => {
  beforeEach(() => {
    useSpotifyPlayerStore.setState({ queue: LIST, queueIndex: 0, repeatMode: 'off', currentTrack: LIST[0].track } as never);
  });

  it('shows the song after the current one, and a tap plays it', () => {
    const { onPlayNext, ticket } = setup();
    expect(ticket().getAttribute('aria-label')).toBe('Next: Lake Day by Paper Boats. Play it now');
    expect(ticket().querySelector('img')?.getAttribute('src')).toBe('/b.webp');
    fireEvent.click(ticket());
    expect(onPlayNext).toHaveBeenCalledTimes(1);
  });

  it('follows the queue when the song changes', () => {
    const { ticket } = setup();
    act(() => useSpotifyPlayerStore.setState({ queueIndex: 1 }));
    expect(ticket().textContent).toContain('Swing Set');
  });

  it('is not a button after the last song', () => {
    useSpotifyPlayerStore.setState({ queueIndex: 2 });
    const { onPlayNext, ticket } = setup();
    expect(ticket().textContent).toBe('NextNothing yet');
    expect(screen.queryByRole('button')).toBeNull();
    fireEvent.click(ticket());
    expect(onPlayNext).not.toHaveBeenCalled();
  });

  it('goes back to the first song when the list repeats, and says Again when one song repeats', () => {
    useSpotifyPlayerStore.setState({ queueIndex: 2, repeatMode: 'context' });
    const { ticket } = setup();
    expect(ticket().textContent).toBe('NextTwo Cats, One Moon');
    act(() => useSpotifyPlayerStore.setState({ queueIndex: 0, repeatMode: 'track' }));
    expect(ticket().textContent).toBe('AgainTwo Cats, One Moon');
  });

  it("shows the first song of Spotify's own queue when the app has no list", () => {
    useSpotifyPlayerStore.setState({ queue: [], queueIndex: -1 });
    const { ticket } = setup([LIST[2].track]);
    expect(ticket().textContent).toContain('Swing Set');
  });

  describe('without a list of the app', () => {
    beforeEach(() => {
      useSpotifyPlayerStore.setState({ queue: [], queueIndex: -1 });
      asked.length = 0;
    });

    it('asks Spotify once when the app opened again with the same song, and does not say that nothing comes', () => {
      const { ticket } = setup();
      expect(asked).toContain(true);
      expect(ticket().getAttribute('aria-busy')).toBe('true');
      expect(ticket().textContent).not.toContain('Nothing yet');
    });

    it('asks for nothing while the player is closed, and nothing when the list is known', () => {
      setup(undefined, false);
      setup([LIST[1].track]);
      expect(asked).not.toContain(true);
    });

    it('says that nothing comes only when Spotify said so', () => {
      const { ticket } = setup([]);
      expect(ticket().textContent).toBe('NextNothing yet');
    });

    it('does not say that nothing comes for the empty list that the web player sends at the start', () => {
      expect(isUnconfirmedEmpty({ queue: [], isUnconfirmed: true })).toBe(true);
      expect(isUnconfirmedEmpty({ queue: [LIST[1].track], isUnconfirmed: true })).toBe(false);
      expect(isUnconfirmedEmpty({ queue: [] })).toBe(false);
      expect(isUnconfirmedEmpty(null)).toBe(false);
      const { ticket } = setup([], true, true);
      expect(ticket().getAttribute('aria-busy')).toBe('true');
      expect(ticket().textContent).not.toContain('Nothing yet');
    });

    it('still plays the next song when Spotify did not answer', () => {
      const { ticket, onPlayNext } = setup(null);
      expect(ticket().textContent).toBe('NextA surprise');
      fireEvent.click(ticket());
      expect(onPlayNext).toHaveBeenCalledTimes(1);
      expect(asked).not.toContain(true);
    });
  });

  it('survives a late answer with the list of an older song', () => {
    const [a, b, c] = LIST.map((item) => item.track);
    const late = { currently_playing: a, queue: [b, c] };
    expect(nextInSpotifyQueue(late, 'a')).toBe(b);
    expect(nextInSpotifyQueue(late, 'b')).toBe(c);
    expect(nextInSpotifyQueue(late, 'c')).toBeNull();
    // A song that comes again later in the list is not a late answer.
    expect(nextInSpotifyQueue({ currently_playing: a, queue: [b, a, c] }, 'a')).toBe(b);
    expect(nextInSpotifyQueue(null, 'a')).toBeNull();
  });
});
