// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlayerLine } from '../playerLine';

const connect = vi.fn();
let isNeeded = true;
let line: ReturnType<typeof createPlayerLine>;

beforeEach(() => {
  vi.useFakeTimers({ now: 1_800_000_000_000 });
  connect.mockReset();
  isNeeded = true;
  line = createPlayerLine(connect, () => isNeeded);
});
afterEach(() => vi.useRealTimers());

describe("the line of Spotify's player", () => {
  it('leaves the player alone while it signs in again by itself', async () => {
    // The times of the real player on a weak network: four tries, then nothing more.
    for (const wait of [0, 5_500, 7_000, 7_400]) {
      await vi.advanceTimersByTimeAsync(wait);
      line.onSignInFailed();
    }
    expect(connect).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('connects again and again, with longer waits, until Spotify answers', async () => {
    line.onSignInFailed();
    await vi.advanceTimersByTimeAsync(10_000 + 20_000 + 40_000 + 60_000 + 60_000);
    expect(connect).toHaveBeenCalledTimes(5);
    expect(line.isCut()).toBe(true);
    line.onReady();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(connect).toHaveBeenCalledTimes(5);
    expect(line.isCut()).toBe(false);
  });

  it('connects at once when the network or the page is back', async () => {
    line.onSignInFailed();
    await vi.advanceTimersByTimeAsync(10_000 + 20_000 + 15_000);
    expect(connect).toHaveBeenCalledTimes(2);
    line.onReturn();
    expect(connect).toHaveBeenCalledTimes(3);
    line.onReturn(); // "online" and "visible" often come together.
    expect(connect).toHaveBeenCalledTimes(3);
  });

  it('a healthy line gets no extra connect', async () => {
    line.onReturn();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(connect).not.toHaveBeenCalled();
  });

  it('a hidden page without music does not try all day, and tries when it comes back', async () => {
    line.onSignInFailed();
    isNeeded = false;
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(connect).not.toHaveBeenCalled();
    isNeeded = true;
    line.onReturn();
    expect(connect).toHaveBeenCalledTimes(1);
  });
});
