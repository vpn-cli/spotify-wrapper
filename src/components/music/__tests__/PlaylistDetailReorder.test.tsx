import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizePlaylistItems } from '@/lib/spotify/library';
import { PlaylistDetail } from '../PlaylistDetail';

const song = (id: string) => ({
  track: { id, name: id, type: 'track', uri: `spotify:track:${id}`, duration_ms: 1000, artists: [{ name: 'Artist' }] },
});
const podcast = (id: string) => ({ track: { id, name: id, type: 'episode', uri: `spotify:episode:${id}` } });

// Spotify counts the podcast and the removed song; the list on the screen leaves them out.
const RAW = [song('A'), podcast('P'), song('B'), { track: null, is_local: false, removed: true }, song('C')];

vi.mock('@/hooks/usePlaylist', () => ({
  usePlaylist: () => ({ data: { id: 'pl', uri: 'spotify:playlist:pl', tracks: { items: [], total: 5 } } }),
  usePlaylistItems: () => ({ data: { total: 5, items: normalizePlaylistItems(RAW) } }),
}));
vi.mock('../PlaylistHeader', () => ({ PlaylistHeader: () => null }));
vi.mock('../TrackRow', () => ({ TrackRow: ({ track }: { track: { name: string } }) => <span>{track.name}</span> }));

describe('PlaylistDetail: moving a song in a playlist that also has podcasts', () => {
  const onReorder = vi.fn();

  const drag = (from: string, to: string) => {
    const row = (name: string) => screen.getByText(name).closest('[draggable="true"]') as HTMLElement;
    const dataTransfer = { setData: vi.fn(), setDragImage: vi.fn(), effectAllowed: '' };
    fireEvent.dragStart(row(from), { dataTransfer });
    fireEvent.dragOver(row(to), { dataTransfer });
    fireEvent.drop(row(to), { dataTransfer });
  };

  beforeEach(() => {
    onReorder.mockClear();
    render(
      <PlaylistDetail playlistId="pl" onBack={vi.fn()} onPlayPlaylist={vi.fn()} onPlayTrack={vi.fn()} onReorder={onReorder} />
    );
  });

  it('moves a song up: names the places Spotify counts, not the rows on the screen', () => {
    drag('C', 'B');
    expect(onReorder).toHaveBeenCalledWith(4, 2);
  });

  it('moves a song down: puts it right after the song it was dropped on', () => {
    drag('A', 'B');
    expect(onReorder).toHaveBeenCalledWith(0, 3);
  });

  it('asks for nothing when a song is dropped on itself', () => {
    drag('B', 'B');
    expect(onReorder).not.toHaveBeenCalled();
  });
});
