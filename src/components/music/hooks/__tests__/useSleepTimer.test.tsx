import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSleepTimer } from '../useSleepTimer';
import { seekSharedClock } from '../../playback/playbackClock';
import { pausedByPerson } from '../../playback/playbackHelpers';
import { useSleepTimerStore } from '@/store/sleepTimerStore';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';

const pause = vi.fn();
let position = 0;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('sleep timer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pause.mockClear();
    position = 0;
    pausedByPerson.current = false;
    useSleepTimerStore.setState({ timer: null });
    useSpotifyPlayerStore.setState({ player: { pause } as never, isPaused: false, duration: 200_000 });
    renderHook(() => useSleepTimer(() => position));
  });
  afterEach(() => vi.useRealTimers());

  it('pauses the music when the time is up, once', async () => {
    act(() => useSleepTimerStore.getState().setTimer({ kind: 'time', endsAt: Date.now() + 60_000 }));
    await wait(59_000);
    expect(pause).not.toHaveBeenCalled();
    await wait(10_000);
    expect(pause).toHaveBeenCalledTimes(1);
    expect(useSleepTimerStore.getState().timer).toBeNull();
  });

  it('at the end of the song: stops before the next one, and the app does not go on by itself', async () => {
    act(() => useSleepTimerStore.getState().setTimer({ kind: 'song' }));
    position = 150_000;
    await wait(2_000);
    expect(pause).not.toHaveBeenCalled();
    position = 198_800;
    await wait(500);
    expect(pause).toHaveBeenCalledTimes(1);
    expect(pausedByPerson.current).toBe(true);
  });

  it('a jump to the very end of the song stops the music at once', async () => {
    act(() => useSleepTimerStore.getState().setTimer({ kind: 'song' }));
    await wait(100);
    position = 200_000;
    seekSharedClock(position);
    await wait(50);
    expect(pause).toHaveBeenCalledTimes(1);
    await wait(2_000);
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('does nothing after it is turned off', async () => {
    act(() => useSleepTimerStore.getState().setTimer({ kind: 'time', endsAt: Date.now() + 5_000 }));
    act(() => useSleepTimerStore.getState().setTimer(null));
    await wait(10_000);
    expect(pause).not.toHaveBeenCalled();
  });
});
