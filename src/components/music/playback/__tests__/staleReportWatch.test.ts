// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStaleReportWatch } from '../staleReportWatch';

const seek = vi.fn();
const onLate = vi.fn();
let isWaiting = false;
let watch: ReturnType<typeof createStaleReportWatch>;

/** The sound plays on from `from`, with an event each half second, as Spotify's player sends them. */
function playSound(from: number, ms: number) {
  for (let t = 500; t <= ms; t += 500) {
    vi.advanceTimersByTime(500);
    watch.onProgress({ position: from + t });
  }
}

describe('a report of the player that does not fit the sound', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    seek.mockReset();
    onLate.mockReset();
    isWaiting = false;
    watch = createStaleReportWatch({ seek, onLate, isWaitingForSong: () => isWaiting });
  });
  afterEach(() => vi.useRealTimers());

  it('leaves a song alone that plays as reported, also over a seek and a new song', () => {
    watch.onReport({ position: 0, paused: false });
    playSound(0, 20_000);
    watch.onReport({ position: 120_000, paused: false });
    playSound(120_000, 20_000);
    watch.onReport({ position: 0, paused: false });
    playSound(0, 20_000);
    expect(seek).not.toHaveBeenCalled();
    expect(onLate).not.toHaveBeenCalled();
  });

  it('seeks once when a new song plays while the last report says that the old one is paused', () => {
    watch.onReport({ position: 199_000, paused: true });
    playSound(0, 2_500);
    expect(seek).toHaveBeenCalledTimes(1);
    expect(seek).toHaveBeenCalledWith(2_000);
  });

  it('seeks when a new song plays while the last report says that the old one still plays', () => {
    watch.onReport({ position: 150_000, paused: false });
    playSound(150_000, 3_000);
    playSound(0, 2_500);
    expect(seek).toHaveBeenCalledTimes(1);
    expect(onLate).not.toHaveBeenCalled();
  });

  it('gives the answer to its seek the time of the sound, and only that one report', () => {
    watch.onReport({ position: 199_000, paused: true });
    playSound(0, 2_000);
    expect(seek).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(100);
    expect(watch.onReport({ position: 0, paused: false }).position).toBe(2_100);
    expect(watch.onReport({ position: 0, paused: false }).position).toBe(0);
  });

  it('tries again with longer waits while the player still signs in', () => {
    watch.onReport({ position: 199_000, paused: true });
    playSound(0, 30_000);
    expect(seek.mock.calls.map(([ms]) => ms)).toEqual([2_000, 5_000, 11_000, 26_000]);
  });

  it('corrects only the clock when the same song stood still for a moment', () => {
    watch.onReport({ position: 0, paused: false });
    playSound(0, 5_000);
    vi.advanceTimersByTime(4_000);
    playSound(5_000, 2_500);
    expect(seek).not.toHaveBeenCalled();
    expect(onLate).toHaveBeenCalledWith(7_000);
  });

  it('does nothing in a paused song, also after a seek there', () => {
    watch.onReport({ position: 30_000, paused: true });
    for (const position of [30_000, 30_000, 60_000, 60_000, 60_000]) {
      vi.advanceTimersByTime(1_000);
      watch.onProgress({ position });
    }
    expect(seek).not.toHaveBeenCalled();
  });

  it('waits while a tapped song is on its way', () => {
    watch.onReport({ position: 199_000, paused: true });
    isWaiting = true;
    playSound(0, 10_000);
    expect(seek).not.toHaveBeenCalled();
    isWaiting = false;
    playSound(10_000, 2_500);
    expect(seek).toHaveBeenCalledTimes(1);
  });
});
