import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NowPlayingLyricLine } from '../NowPlayingLyricLine';
import { clearCachedLyrics, setCachedLyrics, type LyricsData } from '../../lyrics/useLyrics';
import { seekSharedClock } from '../../playback/playbackClock';

const SYNCED: LyricsData = {
  status: 'found',
  synced: [
    { timeMs: 0, text: 'First line' },
    { timeMs: 5000, text: 'Second line' },
    { timeMs: 9000, text: 'Third line' },
  ],
  plain: null,
  instrumental: false,
  source: 'lrclib',
  notFound: false,
  offsetMs: 0,
} as unknown as LyricsData;

function renderLine(overrides: Partial<React.ComponentProps<typeof NowPlayingLyricLine>> = {}) {
  const props: React.ComponentProps<typeof NowPlayingLyricLine> = {
    trackId: 'track-lyrics',
    trackName: 'Song',
    artistName: 'Artist',
    getPositionMs: () => 0,
    isPaused: false,
    isActive: true,
    reducedMotion: true,
    onOpenLyrics: () => {},
    ...overrides,
  };
  return { props, ...render(<NowPlayingLyricLine {...props} />) };
}

describe('NowPlayingLyricLine (PR-30)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setCachedLyrics('track-lyrics', SYNCED);
  });

  afterEach(() => {
    vi.useRealTimers();
    clearCachedLyrics();
  });

  it('shows the line that plays now, with the same rule as LyricsView', () => {
    renderLine({ getPositionMs: () => 5200 });
    const line = screen.getByTestId('np-lyric-line');
    expect(line.textContent).toBe('Second line');
    expect(line.getAttribute('data-lyric-index')).toBe('1');
  });

  it('wakes when the next line starts, without a frame loop', () => {
    let position = 4000;
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    renderLine({ getPositionMs: () => position });
    expect(screen.getByTestId('np-lyric-line').textContent).toBe('First line');

    position = 5000;
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('np-lyric-line').getAttribute('data-lyric-index')).toBe('1');
    expect(raf).not.toHaveBeenCalled();
    raf.mockRestore();
  });

  it('reads the position again after a seek', () => {
    let position = 100;
    renderLine({ getPositionMs: () => position });
    expect(screen.getByTestId('np-lyric-line').getAttribute('data-lyric-index')).toBe('0');

    position = 9500;
    act(() => {
      seekSharedClock(9500);
    });
    expect(screen.getByTestId('np-lyric-line').getAttribute('data-lyric-index')).toBe('2');
  });

  it('does not update while Now Playing is closed', () => {
    let position = 100;
    const { rerender, props } = renderLine({ getPositionMs: () => position });
    rerender(<NowPlayingLyricLine {...props} isActive={false} />);

    position = 9500;
    act(() => {
      seekSharedClock(9500);
      vi.advanceTimersByTime(20_000);
    });
    expect(screen.getByTestId('np-lyric-line').getAttribute('data-lyric-index')).toBe('0');
  });

  it('sets no timer while the song is paused', () => {
    renderLine({ getPositionMs: () => 100, isPaused: true });
    expect(vi.getTimerCount()).toBe(0);
    expect(screen.getByTestId('np-lyric-line').textContent).toBe('First line');
  });

  it('keeps an empty slot of the same class when the song has no synced lyrics', () => {
    setCachedLyrics('track-plain', { ...SYNCED, synced: null } as unknown as LyricsData);
    renderLine({ trackId: 'track-plain' });
    const slot = screen.getByTestId('np-lyric-line');
    expect(slot.tagName).toBe('DIV');
    expect(slot.textContent).toBe('');
    expect(slot.className).toContain('mw-np-lyric-slot');
    expect(slot.getAttribute('aria-hidden')).toBe('true');
  });

  it('opens Lyrics on a tap', () => {
    const onOpenLyrics = vi.fn();
    renderLine({ onOpenLyrics });
    const button = screen.getByRole('button', { name: 'First line' });
    expect(button.getAttribute('title')).toBe('Open lyrics');
    fireEvent.click(button);
    expect(onOpenLyrics).toHaveBeenCalledTimes(1);
  });
});
