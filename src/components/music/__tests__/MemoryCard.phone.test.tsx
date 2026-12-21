import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryCard } from '../MemoryCard';
import { getMemoryDecor, type MemoryDecor } from '../memoryDecor';
import type { Memory } from '@/store/useMemoriesStore';

// The phone card renders below lg.
vi.mock('@/hooks/useIsBelowBreakpoint', () => ({
  useIsBelowBreakpoint: () => true,
  default: () => true,
}));

const memory: Memory = {
  id: 'mem-1',
  spotifyUri: 'spotify:track:t1',
  entityType: 'track',
  note: 'Late night train ride home.',
  createdAt: '2025-10-14T09:30:00.000Z',
  updatedAt: '2025-10-14T09:30:00.000Z',
  category: 'LATE NIGHT',
  dateLabel: 'OCT 2025',
};
const track = { id: 't1', uri: 'spotify:track:t1', name: 'Karma Police', artists: [{ name: 'Radiohead' }], album: { images: [{ url: '/cover.png' }] } };

function decor(overrides: Partial<MemoryDecor>): MemoryDecor {
  return { ...getMemoryDecor(memory.id), ...overrides };
}

function renderCard(props: Partial<React.ComponentProps<typeof MemoryCard>> = {}) {
  const handlers = {
    onPlayTrack: vi.fn(),
    onClickArtist: vi.fn(),
    onClickPlaylist: vi.fn(),
    onEditMemory: vi.fn(),
    onDeleteMemory: vi.fn(),
  };
  render(
    <MemoryCard
      memory={memory}
      entity={track}
      isLoading={false}
      decor={decor({ dateStamp: 'dashed-rectangle' })}
      {...handlers}
      {...props}
    />
  );
  return handlers;
}

describe('MemoryCard on phones', () => {
  it('shows the date as day, month and year, not as an ISO string', () => {
    renderCard();
    expect(screen.getByText('14 Oct 2025')).toBeDefined();
    expect(screen.queryByText('2025-10-14')).toBeNull();
  });

  it('splits the date on the round postmark', () => {
    renderCard({ decor: decor({ dateStamp: 'round-postmark' }) });
    expect(screen.getByText('14 Oct')).toBeDefined();
    expect(screen.getByText('2025')).toBeDefined();
  });

  it('has Edit and Delete as labelled icon buttons', () => {
    const handlers = renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Edit memory' }));
    expect(handlers.onEditMemory).toHaveBeenCalledWith(track, 'track', 'mem-1');
    fireEvent.click(screen.getByRole('button', { name: 'Delete memory' }));
    expect(handlers.onDeleteMemory).toHaveBeenCalledWith('mem-1');
  });

  it('plays the song from the polaroid', () => {
    const handlers = renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Play Karma Police' }));
    expect(handlers.onPlayTrack).toHaveBeenCalledWith('spotify:track:t1');
  });

  it('says that the item did not load, without a guess at the cause', () => {
    renderCard({ entity: null });
    expect(screen.getByText('Can’t load this from Spotify')).toBeDefined();
  });

  it('keeps the paper clip clear of the icon buttons', () => {
    const { container } = render(
      <MemoryCard
        memory={memory}
        entity={track}
        isLoading={false}
        decor={decor({ fastener: 'paper-clip' })}
        onPlayTrack={vi.fn()}
        onClickArtist={vi.fn()}
        onClickPlaylist={vi.fn()}
        onEditMemory={vi.fn()}
        onDeleteMemory={vi.fn()}
      />
    );
    const clip = container.querySelector('svg[viewBox="0 0 20 36"]');
    expect(clip?.getAttribute('class')).toContain('left-6');
    expect(clip?.getAttribute('class')).not.toContain('right-6');
  });
});
