import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAlbumTracks } from '../albums';
import { getMyPlaylists, getPlaylistItems, getPlaylistItemsPage } from '../playlists';
import { loadRestOfPages } from '../pages';
import { addRestOfLikedSongs, LIKED_SONGS } from '../likedQueue';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';

const proxyFetch = vi.hoisted(() => vi.fn());
vi.mock('@/lib/spotifyClient', () => ({ proxyFetch }));

/** Answers as Spotify does: at most `max` entries for each request, from `offset` on. */
function serve(all: unknown[], max: number) {
  proxyFetch.mockImplementation(async (url: string) => {
    const query = new URL(url, 'http://spotify').searchParams;
    const offset = Number(query.get('offset') ?? 0);
    const limit = Math.min(Number(query.get('limit') ?? 20), max);
    return { items: all.slice(offset, offset + limit), total: all.length };
  });
}
const track = (i: number) => ({ id: `t${i}`, uri: `spotify:track:t${i}`, name: `Song ${i}`, type: 'track' });
const list = (count: number) => Array.from({ length: count }, (_, i) => track(i));

beforeEach(() => {
  proxyFetch.mockReset();
  useSpotifyPlayerStore.getState().clearQueue();
});

describe('lists load to their end', () => {
  it('a library of 130 playlists: all of them, your own first', async () => {
    const all = Array.from({ length: 130 }, (_, i) => ({ id: `p${i}`, owner: { id: i % 2 ? 'me' : 'friend' } }));
    serve(all, 50);
    const firstPage = vi.fn();
    const playlists = await getMyPlaylists(Promise.resolve('me'), firstPage);

    expect(playlists).toHaveLength(130);
    expect(playlists.slice(0, 65).every((p) => p.owner.id === 'me' && p.canEdit)).toBe(true);
    expect(playlists.slice(65).every((p) => p.owner.id === 'friend' && !p.canEdit)).toBe(true);
    expect(firstPage).toHaveBeenCalledTimes(1);
    expect(firstPage.mock.calls[0][0]).toHaveLength(50);
    expect(proxyFetch).toHaveBeenCalledTimes(3);
  });

  it('a small library takes one request', async () => {
    serve([{ id: 'p', owner: { id: 'me' } }], 50);
    expect(await getMyPlaylists(Promise.resolve('me'))).toHaveLength(1);
    expect(proxyFetch).toHaveBeenCalledTimes(1);
  });

  it('a playlist with a podcast on its second page keeps the right places', async () => {
    const entries = list(150).map((t) => ({ track: t }));
    entries[120] = { track: { ...track(120), type: 'episode' } };
    serve(entries, 100);
    const first = await getPlaylistItems('p');
    expect(first).toMatchObject({ count: 100, total: 150 });
    const page = await getPlaylistItemsPage('p', 100);
    expect(page).toMatchObject({ count: 50, total: 150 });
    expect(page!.items).toHaveLength(49);
    expect(page!.items[20]).toMatchObject({ name: 'Song 121', playlistPosition: 121 });
  });

  it('an album of 120 songs', async () => {
    serve(list(120), 50);
    const album = await getAlbumTracks('a', { id: 'a', name: 'Long' });
    expect(album.items).toHaveLength(120);
    expect(album.items[119].album.name).toBe('Long');
  });

  it('a very long list leaves room for other requests', async () => {
    vi.useFakeTimers();
    try {
      const loadPage = vi.fn(async (offset: number) => ({ items: [offset], count: 100, total: 3000 }));
      void loadRestOfPages({ startAt: 100, total: 3000, loadPage });
      await vi.advanceTimersByTimeAsync(30_000);
      expect(loadPage.mock.calls.length).toBeGreaterThan(15);
      expect(loadPage.mock.calls.length).toBeLessThanOrEqual(24);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops when Spotify sends less than it promised', async () => {
    const loadPage = vi.fn().mockResolvedValue({ items: [], count: 0, total: 500 });
    expect(await loadRestOfPages({ startAt: 100, total: 500, loadPage })).toEqual([]);
    expect(loadPage).toHaveBeenCalledTimes(1);
  });
});

describe('a list that fails to load says so', () => {
  it('playlists: the failure comes through, instead of an empty list', async () => {
    proxyFetch.mockRejectedValue({ status: 500 });
    await expect(getMyPlaylists(Promise.resolve('me'))).rejects.toEqual({ status: 500 });
  });

  it("the songs of a playlist: a failure is a failure, somebody else's playlist is not", async () => {
    proxyFetch.mockRejectedValue({ status: 502 });
    await expect(getPlaylistItems('p')).rejects.toEqual({ status: 502 });
    proxyFetch.mockRejectedValue({ status: 403 });
    await expect(getPlaylistItems('p')).resolves.toBeNull();
  });
});

describe('Play liked songs', () => {
  const store = () => useSpotifyPlayerStore.getState();
  const pages = (count: number) => async (page: number) => ({ tracks: list(count).slice(page * 50, page * 50 + 50) });
  const start = () =>
    store().startQueue({
      queue: list(50).map((t) => ({ track: t, contextUri: LIKED_SONGS })), index: 0, contextUri: LIKED_SONGS,
    });

  it('puts the songs after the first page in the queue too', async () => {
    vi.useFakeTimers();
    start();
    const loading = addRestOfLikedSongs({ tracks: list(50), page: 0, total: 230, loadPage: pages(230) });
    await vi.runAllTimersAsync();
    await loading;
    vi.useRealTimers();
    expect(store().queue).toHaveLength(230);
    expect(store().queue[229].track.name).toBe('Song 229');
  });

  it('stops at 500 songs, and when another list starts', async () => {
    vi.useFakeTimers();
    start();
    const loading = addRestOfLikedSongs({ tracks: list(50), page: 0, total: 9000, loadPage: pages(9000) });
    await vi.runAllTimersAsync();
    await loading;
    vi.useRealTimers();
    expect(store().queue).toHaveLength(500);

    start();
    const loadPage = vi.fn(async (page: number) => {
      store().startQueue({ queue: [{ track: track(999) }], index: 0 });
      return pages(9000)(page);
    });
    await addRestOfLikedSongs({ tracks: list(50), page: 0, total: 9000, loadPage });
    expect(store().queue).toHaveLength(1);
    expect(loadPage).toHaveBeenCalledTimes(1);
  });
});
