import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSleepTimer } from '../useSleepTimer';
import { getSharedPositionMs, seekSharedClock, setSharedPaused, updateSharedPlaybackState } from '../../playback/playbackClock';
import { useSleepTimerStore } from '@/store/sleepTimerStore';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';

const pause = vi.fn();
let reads = 0;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
}
const setPaused = (paused: boolean) =>
  act(() => {
    setSharedPaused(paused);
    useSpotifyPlayerStore.setState({ isPaused: paused });
  });

describe('sleep timer with the screen off', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pause.mockClear();
    useSleepTimerStore.setState({ timer: null });
    useSpotifyPlayerStore.setState({ player: { pause } as never, isPaused: false, duration: 200_000 });
    updateSharedPlaybackState(0, false, 200_000);
    renderHook(() =>
      useSleepTimer(() => {
        reads += 1;
        return getSharedPositionMs();
      })
    );
    setHidden(true);
    reads = 0;
  });
  afterEach(() => {
    setHidden(false);
    vi.useRealTimers();
  });

  it('end of the song: a look every 30 seconds, and it stops on time', async () => {
    act(() => useSleepTimerStore.getState().setTimer({ kind: 'song' }));
    await wait(190_000);
    expect(reads).toBeLessThanOrEqual(10);
    expect(pause).not.toHaveBeenCalled();
    await wait(8_300);
    expect(pause).not.toHaveBeenCalled();
    await wait(300);
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('a time: it wakes for the end, not twice a second', async () => {
    const timersSet = vi.spyOn(globalThis, 'setTimeout');
    act(() => useSleepTimerStore.getState().setTimer({ kind: 'time', endsAt: Date.now() + 15 * 60_000 }));
    await wait(15 * 60_000 - 50);
    expect(pause).not.toHaveBeenCalled();
    expect(timersSet.mock.calls.length).toBeLessThanOrEqual(32);
    timersSet.mockRestore();
    await wait(100);
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('a jump in the song moves the end', async () => {
    act(() => useSleepTimerStore.getState().setTimer({ kind: 'song' }));
    await wait(5_000);
    seekSharedClock(190_000);
    await wait(8_400);
    expect(pause).not.toHaveBeenCalled();
    await wait(200);
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('a pause and a start again move the end, and a pause alone wakes nothing', async () => {
    updateSharedPlaybackState(190_000, false, 200_000);
    act(() => useSleepTimerStore.getState().setTimer({ kind: 'song' }));
    await wait(5_000);
    setPaused(true);
    await wait(20);
    reads = 0;
    await wait(20_000);
    expect(reads).toBe(0);
    expect(pause).not.toHaveBeenCalled();
    setPaused(false);
    await wait(3_300);
    expect(pause).not.toHaveBeenCalled();
    await wait(300);
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('a page that comes back checks at once', async () => {
    act(() => useSleepTimerStore.getState().setTimer({ kind: 'time', endsAt: Date.now() + 20_000 }));
    // The phone slept: the clock went on, the timers did not.
    vi.setSystemTime(Date.now() + 25_000);
    setHidden(false);
    await wait(10);
    expect(pause).toHaveBeenCalledTimes(1);
  });
});
