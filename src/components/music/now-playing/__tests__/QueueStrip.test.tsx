import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { QueueStrip } from '../QueueStrip';

const known = vi.hoisted(() => ({ live: undefined as unknown, recent: undefined as unknown, asked: [] as unknown[] }));
vi.mock('@/hooks/useSpotify', () => ({
  usePlayerQueue: (options: unknown) => (known.asked.push(options), { data: known.live }),
  useRecentlyPlayed: (options: unknown) => (known.asked.push(options), { data: known.recent }),
}));

const song = (n: number) => ({ id: `t${n}`, uri: `spotify:track:${n}`, name: `Song ${n}`, artists: [{ name: 'A' }], album: { images: [{ url: `https://example.com/${n}.jpg` }] } });

/** Queue and Recent under the computer player are doors to the full view (Vipin, 25 and 27 Dec 2026). */
describe('QueueStrip', () => {
  beforeEach(() => {
    Object.assign(known, { live: undefined, recent: undefined, asked: [] });
    useSpotifyPlayerStore.setState({ queue: [0, 1, 2, 3, 4].map((n) => ({ track: song(n) })) as never, queueIndex: 2 });
  });

  it('counts the songs after the one that plays, and shows no list', () => {
    const { container } = render(<QueueStrip onExpand={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Queue 2 songs' })).toBeTruthy();
    expect(screen.queryByText('Song 3')).toBeNull();
    // The covers of the next two songs, the nearest one on top.
    expect([...container.querySelectorAll('img.mw-np-door-cover')].map((img) => img.getAttribute('src'))).toEqual(['https://example.com/4.jpg', 'https://example.com/3.jpg']);
  });

  it('each button opens its own part of the full view, and none looks picked', () => {
    known.recent = [{ track: song(9) }];
    const onExpand = vi.fn();
    render(<QueueStrip onExpand={onExpand} />);
    fireEvent.click(screen.getByRole('button', { name: 'Queue 2 songs' }));
    fireEvent.click(screen.getByRole('button', { name: 'Recent Song 9' }));
    expect(onExpand.mock.calls).toEqual([['queue'], ['recent']]);
    for (const button of screen.getAllByRole('button')) {
      expect(button.getAttribute('aria-haspopup')).toBe('dialog');
      expect(button.hasAttribute('aria-pressed')).toBe(false);
    }
  });

  it('says Empty only when that is sure', () => {
    useSpotifyPlayerStore.setState({ queue: [], queueIndex: -1 });
    const { rerender } = render(<QueueStrip onExpand={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Queue Up next' })).toBeTruthy();
    const look = (live: unknown, name: string) => {
      known.live = live;
      rerender(<QueueStrip onExpand={() => {}} />);
      expect(screen.getByRole('button', { name })).toBeTruthy();
    };
    look({ queue: [], isUnconfirmed: true }, 'Queue Up next');
    look({ queue: [] }, 'Queue Empty');
    look({ queue: [song(5)] }, 'Queue 1 song');
  });

  it('asks Spotify nothing', () => {
    render(<QueueStrip onExpand={vi.fn()} />);
    expect(known.asked).toEqual([{ enabled: false }, { enabled: false }]);
  });
});
