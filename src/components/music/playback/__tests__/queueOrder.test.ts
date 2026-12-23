import { beforeEach, describe, expect, it } from 'vitest';
import { useSpotifyPlayerStore, type QueueItem } from '@/store/spotifyStore';
import {
  buildUriRequest,
  isSameSong,
  locateInQueue,
  noteSentPart,
  noteSpotifyShuffle,
  planQueue,
  resetSpotifySide,
  restoreOrder,
  spotifyWouldStray,
} from '../queueOrder';

const song = (n: number | string, contextUri?: string): QueueItem => ({
  track: { id: `t${n}`, uri: `spotify:track:${n}`, name: `Song ${n}`, artists: [{ name: `Artist ${n}` }] },
  contextUri,
});
const songs = (count: number, contextUri?: string) => Array.from({ length: count }, (_, i) => song(i, contextUri));
const names = (queue: QueueItem[]) => queue.map((q) => q.track.name);
const store = () => useSpotifyPlayerStore.getState();

beforeEach(() => {
  resetSpotifySide();
  useSpotifyPlayerStore.setState({ isShuffle: false, repeatMode: 'off', currentTrack: null });
  store().clearQueue();
});

describe('planQueue', () => {
  it('keeps the order without shuffle', () => {
    const list = songs(4);
    expect(planQueue(list, 2, false)).toEqual({ queue: list, index: 2, original: null });
  });

  it('with shuffle: the picked song first, every other song once after it', () => {
    const list = songs(30);
    const plan = planQueue(list, 7, true);
    expect(plan.index).toBe(0);
    expect(plan.queue[0]).toBe(list[7]);
    expect(names(plan.queue).sort()).toEqual(names(list).sort());
    expect(names(plan.queue)).not.toEqual(names(list));
    expect(plan.original).toBe(list);
  });
});

describe('buildUriRequest', () => {
  it('sends a short list whole, and starts at the right song', () => {
    expect(buildUriRequest(songs(3), 1)).toEqual({
      uris: ['spotify:track:0', 'spotify:track:1', 'spotify:track:2'],
      offset: { position: 1 },
    });
  });

  it('sends the next 100 songs of a long list', () => {
    const request = buildUriRequest(songs(250), 120);
    expect(request.uris).toHaveLength(100);
    expect(request.uris[0]).toBe('spotify:track:120');
    expect(request.offset).toEqual({ position: 0 });
  });

  it('leaves out files from a computer, which Spotify refuses', () => {
    const list = [song(0), { track: { uri: 'spotify:local:a:b:c:1', name: 'File' } }, song(2)];
    expect(buildUriRequest(list, 2)).toEqual({
      uris: ['spotify:track:0', 'spotify:track:2'],
      offset: { position: 1 },
    });
  });
});

describe('finding the playing song in the queue', () => {
  it('a song that is in the queue twice: finds the one from here on, not the first one', () => {
    const list = [song(1), song(2), song(1), song(3)];
    expect(locateInQueue(list, list[0].track, 1)).toBe(2);
    expect(locateInQueue(list, list[0].track, 0)).toBe(0);
  });

  it('knows a song that Spotify swapped for another release of it', () => {
    const played = { uri: 'spotify:track:other', name: 'New name', linked_from: { uri: 'spotify:track:1' } };
    expect(locateInQueue(songs(3), played, 0)).toBe(1);
    expect(isSameSong({ uri: 'x', name: 'Song 1', artists: [{ name: 'Artist 1' }] }, song(1).track)).toBe(true);
    expect(isSameSong({ uri: 'x', name: 'Song 1', artists: [{ name: 'Somebody' }] }, song(1).track)).toBe(false);
  });
});

describe('spotifyWouldStray', () => {
  const state = (over = {}) => ({
    queue: songs(3), queueIndex: 0, repeatMode: 'off' as const, orderChanged: false, currentTrack: song(0).track, ...over,
  });

  it('is false while Spotify has the same list', () => {
    expect(spotifyWouldStray(state(), true, 1)).toBe(false);
  });
  it('is true after a change of the list, and while Spotify shuffles', () => {
    expect(spotifyWouldStray(state({ orderChanged: true }), true, 1)).toBe(true);
    noteSpotifyShuffle(true);
    expect(spotifyWouldStray(state(), true, 1)).toBe(true);
  });
  it('is true when Spotify has no next song but the app does', () => {
    expect(spotifyWouldStray(state(), false, 1)).toBe(true);
    expect(spotifyWouldStray(state(), false, null)).toBe(false);
  });
  it('is false when one song repeats, and when the app has no list', () => {
    expect(spotifyWouldStray(state({ orderChanged: true, repeatMode: 'track' }), true, 1)).toBe(false);
    expect(spotifyWouldStray(state({ orderChanged: true, queue: [] }), true, null)).toBe(false);
  });
  it('is true at the last song of the part that Spotify got', () => {
    const queue = songs(150);
    noteSentPart(queue, 0);
    expect(spotifyWouldStray(state({ queue, currentTrack: queue[98].track }), true, 99)).toBe(false);
    expect(spotifyWouldStray(state({ queue, currentTrack: queue[99].track }), true, 100)).toBe(true);
  });
});

describe('the queue in the store', () => {
  const start = (count = 5, index = 1, contextUri = 'spotify:playlist:p') =>
    store().startQueue({ queue: songs(count, contextUri), index, contextUri });

  it.each([
    ['Remove', () => store().removeFromQueue(3)],
    ['Move', () => store().reorderQueue(3, 2)],
    ['Add', () => store().addToQueue(song('new').track)],
    ['Shuffle Queue', () => store().editQueue(songs(5).reverse())],
    ['Clear', () => store().clearUpcoming()],
  ])('%s marks the order as changed, and the list no longer follows the playlist', (_, act) => {
    start();
    expect(store().orderChanged).toBe(false);
    act();
    expect(store().orderChanged).toBe(true);
    expect(store().queueContextUri).toBeNull();
  });

  it('Clear keeps the song that plays and what came before it', () => {
    start();
    store().clearUpcoming();
    expect(names(store().queue)).toEqual(['Song 0', 'Song 1']);
    expect(store().queueIndex).toBe(1);
  });

  it("Clear on Spotify's own list leaves only the playing song", () => {
    useSpotifyPlayerStore.setState({ currentTrack: song(9).track });
    store().clearUpcoming();
    expect(names(store().queue)).toEqual(['Song 9']);
    expect(store().queueIndex).toBe(0);
  });

  it('shuffle on and off: the playing song stays, and the old order comes back', () => {
    start(20, 6);
    store().setShuffleOrder(true);
    expect(store().isShuffle).toBe(true);
    expect(store().queueIndex).toBe(0);
    expect(store().queue[0].track.name).toBe('Song 6');
    expect(names(store().queue).sort()).toEqual(names(songs(20)).sort());

    store().setShuffleOrder(false);
    expect(names(store().queue)).toEqual(names(songs(20)));
    expect(store().queueIndex).toBe(6);
    expect(store().orderChanged).toBe(true);
  });

  it('shuffle off keeps an added song and does not bring back a removed one', () => {
    const original = songs(4);
    const shuffledList = [original[2], original[0], song('new'), original[3]];
    expect(names(restoreOrder(original, shuffledList))).toEqual(['Song 0', 'Song 2', 'Song 3', 'Song new']);
  });

  it('adds the rest of a playlist that was still loading, once', () => {
    start(3, 0);
    store().extendQueue('spotify:playlist:p', songs(6, 'spotify:playlist:p'));
    store().extendQueue('spotify:playlist:p', songs(6, 'spotify:playlist:p'));
    store().extendQueue('spotify:playlist:other', songs(9, 'spotify:playlist:other'));
    expect(store().queue).toHaveLength(6);
    expect(store().orderChanged).toBe(false);
  });

  it('saves only the songs around the playing one of a very long list', () => {
    store().startQueue({ queue: songs(3000, 'spotify:playlist:p'), index: 1500, contextUri: 'spotify:playlist:p' });
    const saved = JSON.parse(localStorage.getItem('kawaii_spotify_player_cache')!).state;
    expect(saved.queue).toHaveLength(200);
    expect(saved.queue[saved.queueIndex].track.name).toBe('Song 1500');
    expect(saved.queueContextUri).toBeNull();
  });
});
