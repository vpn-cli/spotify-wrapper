import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getFreshToken = vi.fn();
const getSpotifySession = vi.fn();
let reason = 'none';
vi.mock('@/lib/spotifyClient', () => ({
  getFreshToken: () => getFreshToken(),
  getSpotifySession: (options: unknown) => getSpotifySession(options),
  getLastSessionFailureReason: () => reason,
}));

import { keepLoginFresh, tokenForPlayer } from '../keepLogin';

const MINUTE = 60_000;
let hidden = false;

beforeEach(() => {
  vi.useFakeTimers({ now: 1_800_000_000_000 });
  getFreshToken.mockReset();
  getSpotifySession.mockReset();
  reason = 'none';
  hidden = false;
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the login for the player', () => {
  it('gives it at once when there is one', async () => {
    getFreshToken.mockResolvedValue('A');
    await expect(tokenForPlayer(() => true)).resolves.toBe('A');
  });

  it('a lost network makes the answer late, and never leaves it out', async () => {
    reason = 'unavailable';
    getFreshToken.mockResolvedValue(null);
    const answer = vi.fn();
    void tokenForPlayer(() => true).then(answer);
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(answer).not.toHaveBeenCalled();
    getFreshToken.mockResolvedValue('B');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(answer).toHaveBeenCalledWith('B');
  });

  it('answers as soon as the network is back, and does not wait for the next try', async () => {
    reason = 'unavailable';
    getFreshToken.mockResolvedValue(null);
    const answer = vi.fn();
    void tokenForPlayer(() => true).then(answer);
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    getFreshToken.mockResolvedValue('B');
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    expect(answer).toHaveBeenCalledWith('B');
  });

  it('stops asking when the login is really over', async () => {
    reason = 'expired';
    getFreshToken.mockResolvedValue(null);
    await expect(tokenForPlayer(() => true)).resolves.toBeNull();
    expect(getFreshToken).toHaveBeenCalledTimes(1);
  });

  it('stops asking when the player is gone, for example after Logout', async () => {
    reason = 'unavailable';
    getFreshToken.mockResolvedValue(null);
    let isWanted = true;
    const answer = tokenForPlayer(() => isWanted);
    await vi.advanceTimersByTimeAsync(0);
    isWanted = false;
    await vi.advanceTimersByTimeAsync(MINUTE);
    await expect(answer).resolves.toBeNull();
    expect(getFreshToken).toHaveBeenCalledTimes(1);
  });
});

describe('the login in the background', () => {
  const inAnHour = () => Date.now() + 60 * MINUTE;
  const newLogin = async () => ({ accessToken: 'new', expiresAt: inAnHour() });

  it('is new nine minutes before the end, each hour again', async () => {
    getSpotifySession.mockImplementation(newLogin);
    const stop = keepLoginFresh(inAnHour(), () => false);
    await vi.advanceTimersByTimeAsync(50 * MINUTE);
    expect(getSpotifySession).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    expect(getSpotifySession).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(51 * MINUTE);
    expect(getSpotifySession).toHaveBeenCalledTimes(2);
    stop();
  });

  it('is renewed on a hidden page only while music plays; else the return to the page does it', async () => {
    getSpotifySession.mockImplementation(newLogin);
    hidden = true;
    let isPlaying = true;
    const stop = keepLoginFresh(inAnHour(), () => isPlaying);
    await vi.advanceTimersByTimeAsync(52 * MINUTE);
    expect(getSpotifySession).toHaveBeenCalledTimes(1);
    isPlaying = false;
    await vi.advanceTimersByTimeAsync(3 * 60 * MINUTE);
    expect(getSpotifySession).toHaveBeenCalledTimes(1);
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(getSpotifySession).toHaveBeenCalledTimes(2);
    stop();
  });

  it('is asked for again when the network is lost at that moment', async () => {
    reason = 'unavailable';
    getSpotifySession.mockResolvedValue(null);
    const stop = keepLoginFresh(inAnHour(), () => true);
    await vi.advanceTimersByTimeAsync(53 * MINUTE);
    const before = getSpotifySession.mock.calls.length;
    expect(before).toBeGreaterThan(3);
    getSpotifySession.mockImplementation(newLogin);
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(getSpotifySession.mock.calls.length).toBe(before + 1);
    stop();
  });
});
