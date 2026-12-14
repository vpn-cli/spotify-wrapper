import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { ProgressBar } from '../ProgressBar';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';

describe('ProgressBar', () => {
  beforeEach(() => {
    useSpotifyPlayerStore.setState({
      player: { seek: vi.fn() } as any,
      duration: 180000,
      isPaused: false,
    });
  });

  it('renders progress track and circular thumb handle', () => {
    const { container } = render(
      <ProgressBar
        getPositionMs={() => 0}
        onSeek={vi.fn()}
        onDragSeek={vi.fn()}
      />
    );

    const thumb = container.querySelector('.progress-thumb > div') as HTMLDivElement | null;
    expect(thumb).not.toBeNull();
    expect(thumb?.className).toContain('rounded-full');
    expect(thumb?.classList.contains('scale-125')).toBe(false);

    const track = container.querySelector('.progress-track') as HTMLDivElement | null;
    expect(track).not.toBeNull();
    expect(track?.className).toContain('origin-bottom');
  });

  it('applies scale 1.25 while dragging and reverts when drag ends', () => {
    const { container, getByRole } = render(
      <ProgressBar
        getPositionMs={() => 0}
        onSeek={vi.fn()}
        onDragSeek={vi.fn()}
      />
    );

    const slider = getByRole('slider');
    const thumb = container.querySelector('.progress-thumb > div');

    fireEvent.pointerDown(slider, { clientX: 50, pointerId: 1 });
    expect(thumb?.classList.contains('scale-125')).toBe(true);

    fireEvent.pointerUp(slider, { clientX: 100, pointerId: 1 });
    expect(thumb?.classList.contains('scale-125')).toBe(false);
  });
});
