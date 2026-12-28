import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';

const proxyFetch = vi.fn();
vi.mock('@/lib/spotifyClient', () => ({ proxyFetch: (...args: unknown[]) => proxyFetch(...args) }));

import { getSongLikes, savedSongKey } from '../songLikes';

const SONG = 'song-1';

describe('a like without an answer goes on in the background', () => {
  let client: QueryClient;
  const saved = () => client.getQueryData(savedSongKey(SONG));
  const like = () => getSongLikes(client).mutateAsync({ trackId: SONG, isSaved: false });

  beforeEach(() => {
    vi.useFakeTimers();
    client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    client.setQueryData(savedSongKey(SONG), false);
    proxyFetch.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    ['no network', new TypeError('Failed to fetch')],
    ['a server that is busy', { status: 503, message: 'No connection to Spotify' }],
    ['too many calls', { status: 429, message: 'Too Many Requests', retryAfter: 3 }],
    ['a call that stays open', new DOMException('signal timed out', 'TimeoutError')],
  ])('%s: the star stays filled, and the like goes out again', async (_, error) => {
    proxyFetch.mockRejectedValueOnce(error).mockResolvedValueOnce(null);
    const done = like();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(saved()).toBe(true);
    expect(proxyFetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(4_000);
    await expect(done).resolves.toEqual({ trackId: SONG, newStatus: true });
    expect(proxyFetch).toHaveBeenCalledTimes(2);
    expect(saved()).toBe(true);
  });

  it('the network that comes back ends the wait at once', async () => {
    proxyFetch.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(null);
    const done = like();
    await vi.advanceTimersByTimeAsync(10);
    window.dispatchEvent(new Event('online'));
    await done;
    expect(proxyFetch).toHaveBeenCalledTimes(2);
  });

  it('a like that was taken back during the wait sends nothing more', async () => {
    proxyFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    void like();
    await vi.advanceTimersByTimeAsync(500);
    const back = getSongLikes(client).mutateAsync({ trackId: SONG, isSaved: true });
    expect(saved()).toBe(false);
    await vi.advanceTimersByTimeAsync(5_000);
    await back;
    expect(proxyFetch).toHaveBeenCalledTimes(1);
    expect(saved()).toBe(false);
  });

  it('a phone without a network does not give up, and a server that never answers does in the end', async () => {
    proxyFetch.mockRejectedValue(new TypeError('Failed to fetch'));
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const done = like();
    const failed = vi.fn();
    done.catch(failed);
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(failed).not.toHaveBeenCalled();
    expect(saved()).toBe(true);
    online.mockReturnValue(true);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(failed).toHaveBeenCalled();
    expect(saved()).toBe(false);
  });

  it('goes on when the person closes the app', async () => {
    proxyFetch.mockResolvedValue(null);
    await like();
    expect(proxyFetch.mock.calls[0][1]).toMatchObject({ method: 'PUT', keepalive: true });
  });
});
