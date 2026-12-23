import React from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LyricsView } from '../LyricsView';
import { setCachedLyrics } from '../useLyrics';
import { seekSharedClock, setSharedPaused, updateSharedPlaybackState } from '../../playback/playbackClock';
import * as clock from '../../playback/playbackClock';

const SONG = 'wakes-song';
const line = (timeMs: number, text: string) => ({ timeMs, text });
const SYNCED = [line(1_000, 'one'), line(5_000, 'two'), line(9_000, 'three'), line(30_000, 'four'), line(60_000, 'five')];

let reads = 0;
const getPositionMs = () => {
  reads += 1;
  return clock.getSharedPositionMs();
};
const activeLine = () => document.querySelector('.lyric-line-active')?.textContent ?? null;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function view(props: Partial<React.ComponentProps<typeof LyricsView>> = {}) {
  return (
    <LyricsView
      trackId={SONG}
      trackDisplay={{ name: 'Song', artists: 'Artist' }}
      isPaused={false}
      getPositionMs={getPositionMs}
      onSeek={() => {}}
      onClose={() => {}}
      {...props}
    />
  );
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' });
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
}

describe('LyricsView: it sleeps until the next line', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout', 'Date'] });
    setCachedLyrics(SONG, { synced: SYNCED, plain: null } as never);
    updateSharedPlaybackState(0, false, 200_000);
    reads = 0;
  });
  afterEach(() => {
    setHidden(false);
    vi.useRealTimers();
  });

  it('reads the position a few times in ten seconds, not in each frame', async () => {
    updateSharedPlaybackState(10_000, false, 200_000);
    render(view());
    await wait(100);
    reads = 0;
    await wait(10_000);
    expect(activeLine()).toBe('three');
    expect(reads).toBeLessThanOrEqual(12);
  });

  it('a new song after a hand scroll glides again: the mark of the scroll is gone', async () => {
    setCachedLyrics('next-song', { synced: SYNCED, plain: null } as never);
    const { rerender } = render(view());
    await wait(100);
    const box = document.querySelector('.lyrics-container')!;
    act(() => void box.dispatchEvent(new WheelEvent('wheel', { deltaY: 80, bubbles: true, cancelable: true })));
    expect(document.querySelector('[data-browsing]')).not.toBeNull();
    rerender(view({ trackId: 'next-song' }));
    await wait(50);
    expect(document.querySelector('[data-browsing]')).toBeNull();
  });

  it('shows each line within a frame of its time', async () => {
    render(view());
    await wait(990);
    expect(activeLine()).toBeNull();
    await wait(30);
    expect(activeLine()).toBe('one');
    await wait(3_970);
    expect(activeLine()).toBe('one');
    await wait(30);
    expect(activeLine()).toBe('two');
    await wait(4_000);
    expect(activeLine()).toBe('three');
  });

  it('a jump of the clock wakes it at once, forward and back', async () => {
    updateSharedPlaybackState(10_000, false, 200_000);
    render(view());
    await wait(100);
    act(() => seekSharedClock(31_000));
    await wait(20);
    expect(activeLine()).toBe('four');
    act(() => seekSharedClock(4_900));
    await wait(20);
    expect(activeLine()).toBe('one');
    await wait(110);
    expect(activeLine()).toBe('two');
  });

  it('rests while the song is paused and goes on from the same place', async () => {
    updateSharedPlaybackState(3_000, false, 200_000);
    const { rerender } = render(view());
    await wait(1_000);
    setSharedPaused(true);
    rerender(view({ isPaused: true }));
    await wait(50);
    reads = 0;
    await wait(20_000);
    expect(reads).toBe(0);
    expect(activeLine()).toBe('one');

    setSharedPaused(false);
    rerender(view({ isPaused: false }));
    await wait(900);
    expect(activeLine()).toBe('one');
    await wait(150);
    expect(activeLine()).toBe('two');
  });

  it('follows a new song and edited times', async () => {
    updateSharedPlaybackState(10_000, false, 200_000);
    const { rerender } = render(view());
    await wait(100);
    expect(activeLine()).toBe('three');

    setCachedLyrics('wakes-next', { synced: [line(500, 'new one'), line(2_000, 'new two')], plain: null } as never);
    updateSharedPlaybackState(0, false, 200_000);
    rerender(view({ trackId: 'wakes-next' }));
    await wait(520);
    expect(activeLine()).toBe('new one');
    await wait(1_500);
    expect(activeLine()).toBe('new two');

    // The timing of a song moved by 3 s: its second line is not sung yet.
    setCachedLyrics('wakes-moved', { synced: [line(500, 'new one'), line(2_000, 'new two')], plain: null, offsetMs: 3_000 } as never);
    rerender(view({ trackId: 'wakes-moved' }));
    await wait(20);
    expect(activeLine()).toBeNull();
    await wait(1_500);
    expect(activeLine()).toBe('new one');
  });

  it('a clock that runs faster than expected is never more than a second behind', async () => {
    updateSharedPlaybackState(10_000, false, 200_000);
    const start = Date.now();
    const twiceAsFast = () => 10_000 + (Date.now() - start) * 2;
    render(view({ getPositionMs: twiceAsFast }));
    await wait(11_050);
    expect(activeLine()).toBe('four');
  });

  it('does nothing while the page is hidden, and is right again when the page comes back', async () => {
    updateSharedPlaybackState(0, false, 200_000);
    render(view());
    await wait(1_100);
    setHidden(true);
    reads = 0;
    // A real browser gives no frames to a hidden page. The timers here still run.
    await wait(30_000);
    expect(reads).toBe(0);
    setHidden(false);
    await wait(20);
    expect(activeLine()).toBe('four');
  });
});
