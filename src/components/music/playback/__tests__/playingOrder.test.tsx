/* eslint-disable @typescript-eslint/no-explicit-any */
import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePlaybackActions } from '../usePlaybackActions';
import { usePlayerStateSync } from '../../hooks/usePlayerStateSync';
import { resetSpotifySide } from '../queueOrder';
import { clearPendingTrackId } from '../playbackHelpers';
import { queueTrackWithUndo } from '@/lib/spotify/queueWithUndo';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useToastStore } from '@/store/toastStore';

/**
 * A small Spotify: it takes the same requests as the real one, keeps its own order, and goes on by itself
 * at the end of a song. The checks compare what it plays with what the app shows.
 */
const spotify = vi.hoisted(() => {
  const s = {
    order: [] as string[],
    list: [] as string[],
    at: -1,
    shuffle: false,
    contexts: {} as Record<string, string[]>,
    listeners: [] as ((state: any) => void)[],
    requests: [] as { url: string; body: any }[],
    played: [] as string[],
    fail: false,
    emit(position = 0, paused = false) {
      const track = (uri: string) => ({ id: uri.split(':')[2], uri, name: `Song ${uri.split(':')[2]}`, artists: [{ name: 'A' }] });
      if (s.at < 0) return;
      const state = {
        position, paused, duration: 100_000, shuffle: s.shuffle, repeat_mode: 0,
        track_window: { current_track: track(s.order[s.at]), next_tracks: s.order.slice(s.at + 1, s.at + 3).map(track) },
      };
      s.listeners.forEach((cb) => cb(state));
    },
    async request(url: string, options: any = {}) {
      const body = options.body ? JSON.parse(options.body) : undefined;
      s.requests.push({ url, body });
      if (s.fail) throw new Error('Spotify said no');
      if (url.startsWith('/me/player/play')) s.play(body);
      if (url.startsWith('/me/player/shuffle')) {
        s.shuffle = url.includes('state=true');
        if (!s.shuffle) Object.assign(s, { at: s.list.indexOf(s.order[s.at]), order: s.list });
      }
      return {};
    },
    play(body: any) {
      const list = body.uris ?? s.contexts[body.context_uri];
      s.list = list;
      const from = body.offset?.uri ? list.indexOf(body.offset.uri) : body.offset?.position ?? 0;
      s.order = s.shuffle ? [list[from], ...list.filter((_: string, i: number) => i !== from).reverse()] : list;
      s.at = s.shuffle ? 0 : from;
      s.played.push(s.order[s.at]);
      s.emit();
    },
    goOn() {
      if (s.at + 1 >= s.order.length) return;
      s.at += 1;
      s.played.push(s.order[s.at]);
      s.emit();
    },
  };
  return s;
});

vi.mock('@/lib/spotifyClient', () => ({ proxyFetch: (url: string, options?: any) => spotify.request(url, options) }));
vi.mock('@/lib/spotifyRecovery', () => ({
  recoverPlaybackDevice: vi.fn(), getNeedsRecovery: () => false, clearNeedsRecovery: vi.fn(),
}));
vi.mock('@/lib/spotify/player', () => ({
  getPlayerQueue: vi.fn().mockResolvedValue(null),
  getRelevantTracks: vi.fn().mockResolvedValue([{ id: 'like1', uri: 'spotify:track:like1', name: 'Song like1' }]),
}));
vi.mock('@/hooks/useSpotify', () => {
  const play = { mutateAsync: (body: any) => spotify.request('/me/player/play', { body: JSON.stringify(body) }) };
  const other = { mutateAsync: vi.fn().mockResolvedValue({}) };
  return {
    useSpotifySession: () => ({ data: { accessToken: 'token' } }),
    useSpotifyMutations: () => ({ play, toggleSave: other, toggleShuffle: other, toggleRepeat: other }),
    usePlayerQueue: () => ({ data: null }),
    useTrackSavedStatus: () => ({ data: false }),
  };
});
const player = { getCurrentState: vi.fn().mockResolvedValue(null), seek: vi.fn(), togglePlay: vi.fn() };
const provider = {
  player,
  deviceIdRef: { current: 'device' },
  needsRecoveryRef: { current: false },
  latestStateRef: { current: null },
  subscribe: (cb: (state: any) => void) => {
    spotify.listeners.push(cb);
    return () => { spotify.listeners = spotify.listeners.filter((l) => l !== cb); };
  },
};
vi.mock('@/providers/SpotifyPlayerProvider', () => ({ useSpotifyPlayer: () => provider }));

const LIST = 'spotify:playlist:p';
const uri = (n: number | string) => `spotify:track:${n}`;
const tracks = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: String(i), uri: uri(i), name: `Song ${i}`, artists: [{ name: 'A' }], duration_ms: 100_000 }));
const store = () => useSpotifyPlayerStore.getState();
const upNext = () => store().queue.slice(store().queueIndex + 1).map((q) => q.track.uri);

function start() {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(
    () => {
      const actions = usePlaybackActions({ selectedDevice: 'device', setRecoveryError: vi.fn() });
      usePlayerStateSync({
        progressBarRef: { current: null }, lyricsViewRef: { current: null }, userPausedRef: actions.userPausedRef, selectedDevice: 'device',
      });
      return actions;
    },
    { wrapper }
  ).result;
}

/** Plays the song to its end. Spotify goes on by itself, unless the app started another song just before. */
async function songEnds({ lateTimers = false } = {}) {
  await act(async () => {
    spotify.emit(50_000);
    const before = spotify.played.length;
    if (!lateTimers) await vi.advanceTimersByTimeAsync(49_900);
    if (spotify.played.length === before) spotify.goOn();
    await vi.advanceTimersByTimeAsync(3_100);
  });
}

describe('the queue on screen is the order that plays', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(spotify, { order: [], at: -1, shuffle: false, contexts: { [LIST]: tracks(6).map((t) => t.uri) }, listeners: [], requests: [], played: [], fail: false });
    resetSpotifySide();
    clearPendingTrackId();
    store().clearQueue();
    useSpotifyPlayerStore.setState({ isShuffle: false, repeatMode: 'off', currentTrack: null, deviceId: 'device', accountTier: 'premium', player, isPaused: false });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function playPlaylist(from = 0) {
    const actions = start();
    await act(async () => { await actions.current.playContextTrack(LIST, uri(from), tracks(6)); });
    return actions;
  }

  it('an untouched playlist: Spotify goes on by itself, with no extra request', async () => {
    await playPlaylist(1);
    await songEnds();
    await songEnds();
    expect(spotify.played).toEqual([uri(1), uri(2), uri(3)]);
    expect(spotify.requests).toHaveLength(1);
    expect(store().queueIndex).toBe(3);
  });

  it('a removed song does not play', async () => {
    await playPlaylist();
    act(() => store().removeFromQueue(1));
    await songEnds();
    await songEnds();
    expect(spotify.played).toEqual([uri(0), uri(2), uri(3)]);
  });

  it('a moved song plays at its new place', async () => {
    await playPlaylist();
    act(() => store().reorderQueue(4, 1));
    expect(upNext()[0]).toBe(uri(4));
    await songEnds();
    await songEnds();
    expect(spotify.played).toEqual([uri(0), uri(4), uri(1)]);
  });

  it('an added song plays after the list, as shown, and once', async () => {
    await playPlaylist(4);
    act(() => queueTrackWithUndo({ uri: uri('new'), id: 'new', name: 'Song new', artists: [{ name: 'A' }] }));
    expect(upNext()).toEqual([uri(5), uri('new')]);
    await songEnds();
    await songEnds();
    expect(spotify.played).toEqual([uri(4), uri(5), uri('new')]);
    expect(spotify.requests.filter((r) => r.url.includes('/queue'))).toEqual([]);
  });

  it('Undo takes the added song out again', async () => {
    await playPlaylist();
    act(() => queueTrackWithUndo({ uri: uri('new'), id: 'new', name: 'Song new' }));
    act(() => useToastStore.getState().undoToast());
    expect(upNext()).not.toContain(uri('new'));
  });

  it('after Clear, no song of the old list plays', async () => {
    await playPlaylist();
    act(() => store().clearUpcoming());
    await songEnds();
    expect(spotify.played).toEqual([uri(0), uri('like1')]);
  });

  it('shuffle: the songs play in the order on screen, each one once', async () => {
    const actions = await playPlaylist(2);
    await act(async () => { await actions.current.toggleShuffle(); });
    const shown = upNext();
    expect(shown).toHaveLength(5);
    for (let i = 0; i < 5; i++) await songEnds();
    expect(spotify.played).toEqual([uri(2), ...shown]);
  });

  it('Play with shuffle on: the order on screen is the order that plays', async () => {
    useSpotifyPlayerStore.setState({ isShuffle: true });
    const actions = start();
    await act(async () => { await actions.current.playPlaylist(LIST, tracks(6)); });
    const shown = store().queue.map((q) => q.track.uri);
    for (let i = 0; i < 5; i++) await songEnds();
    expect(spotify.played).toEqual(shown);
  });

  it("Spotify's own shuffle from an earlier visit is turned off, and does not mix the list", async () => {
    spotify.shuffle = true;
    await playPlaylist();
    expect(spotify.requests.some((r) => r.url.startsWith('/me/player/shuffle?state=false'))).toBe(true);
    await songEnds();
    await songEnds();
    expect(spotify.played).toEqual([uri(0), uri(1), uri(2)]);
    expect(store().isShuffle).toBe(false);
  });

  it('a timer that comes too late: the shown song still plays right after', async () => {
    await playPlaylist();
    act(() => store().removeFromQueue(1));
    await songEnds({ lateTimers: true });
    expect(spotify.played).toEqual([uri(0), uri(1), uri(2)]);
    expect(store().currentTrack.uri).toBe(uri(2));
    expect(store().queue[store().queueIndex].track.uri).toBe(uri(2));
  });

  it('a song tapped in a list: the rest of that list plays next', async () => {
    const actions = start();
    await act(async () => { await actions.current.playTrack(uri(3), undefined, tracks(6)[3], tracks(6)); });
    await songEnds();
    expect(spotify.played).toEqual([uri(3), uri(4)]);
    expect(upNext()).toEqual([uri(5)]);
  });

  it('a tapped song shows at once, before Spotify answers', async () => {
    const actions = start();
    let answer = () => {};
    const send = vi.spyOn(spotify, 'request').mockReturnValue(new Promise((resolve) => (answer = () => resolve({}))));
    await act(async () => { void actions.current.playTrack(uri(2), undefined, tracks(6)[2], tracks(6)); });
    expect(send).toHaveBeenCalledTimes(1);
    expect(store().currentTrack.uri).toBe(uri(2));
    await act(async () => answer());
    expect(upNext()[0]).toBe(uri(3));
    send.mockRestore();
  });

  it('a pause in the last seconds of a song stays a pause', async () => {
    const actions = await playPlaylist();
    player.getCurrentState.mockResolvedValue({ paused: false, track_window: { current_track: { uri: uri(0) } } });
    player.togglePlay.mockImplementation(async () => spotify.emit(98_500, true));
    await act(async () => {
      spotify.emit(50_000);
      spotify.emit(98_000);
      await actions.current.togglePlay();
      await vi.advanceTimersByTimeAsync(5_000);
    });
    player.getCurrentState.mockResolvedValue(null);
    expect(spotify.played).toEqual([uri(0)]);
  });

  it('a list of more than 100 songs goes on after song 100', async () => {
    const actions = start();
    await act(async () => { await actions.current.playTracks(tracks(130).map((t) => t.uri), tracks(130), 0); });
    for (let i = 0; i < 101; i++) await songEnds();
    expect(spotify.played).toHaveLength(102);
    expect(spotify.played[101]).toBe(uri(101));
  });

  it("a song started from another device: the app shows Spotify's list again", async () => {
    await playPlaylist();
    await act(async () => {
      spotify.order = [uri('x'), uri('y')];
      spotify.at = 0;
      spotify.emit(2_000);
    });
    expect(store().currentTrack.uri).toBe(uri('x'));
    expect(store().queue).toEqual([]);
  });

  it('a request that fails: the old song stays on screen, with a message', async () => {
    const actions = await playPlaylist();
    spotify.fail = true;
    await act(async () => { await actions.current.playQueueItem(3); });
    expect(store().currentTrack.uri).toBe(uri(0));
    expect(store().queueIndex).toBe(0);
    expect(useToastStore.getState().toast?.message).toBe("Couldn't play that song");
  });

  it('a request that fails also gives the "went wrong" vibration, once', async () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    const actions = await playPlaylist();
    spotify.fail = true;
    await act(async () => { await actions.current.playQueueItem(3); });
    Reflect.deleteProperty(navigator, 'vibrate');
    expect(vibrate.mock.calls).toEqual([[[28, 70, 28]]]);
  });

  it('Play after a refresh: the saved list goes along', async () => {
    store().startQueue({ queue: tracks(6).map((track) => ({ track })), index: 2, contextUri: null });
    useSpotifyPlayerStore.setState({ currentTrack: tracks(6)[2] });
    const actions = start();
    await act(async () => { await actions.current.togglePlay(); });
    await songEnds();
    expect(spotify.played).toEqual([uri(2), uri(3)]);
  });
});
