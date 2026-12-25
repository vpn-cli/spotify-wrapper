/* eslint-disable @typescript-eslint/no-explicit-any */
import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePlaybackActions } from '../usePlaybackActions';
import { usePlayerStateSync } from '../../hooks/usePlayerStateSync';
import { resetSpotifySide } from '../queueOrder';
import { clearPendingTrackId } from '../playbackHelpers';
import { getSharedPositionMs, updateSharedPlaybackState } from '../playbackClock';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';

/** Spotify answers a play request only when the test says so. */
const spotify = vi.hoisted(() => ({
  sent: [] as { uri: string; answer: () => void; refuse: () => void }[],
  listeners: [] as ((state: any) => void)[],
  similar: vi.fn(),
}));
const send = vi.hoisted(() => (body: any) =>
  new Promise((resolve, reject) => {
    spotify.sent.push({
      uri: body.offset?.uri ?? body.uris[body.offset?.position ?? 0],
      answer: () => resolve({}),
      refuse: () => reject(new Error('Spotify said no')),
    });
  }));

vi.mock('@/lib/spotifyClient', () => ({
  proxyFetch: (_url: string, options: any = {}) => (options.body ? send(JSON.parse(options.body)) : Promise.resolve({})),
}));
vi.mock('@/lib/spotifyRecovery', () => ({
  recoverPlaybackDevice: vi.fn(), getNeedsRecovery: () => false, clearNeedsRecovery: vi.fn(),
}));
vi.mock('@/lib/spotify/player', () => ({
  getPlayerQueue: vi.fn().mockResolvedValue(null), getRelevantTracks: spotify.similar,
}));
vi.mock('@/hooks/useSpotify', () => {
  const other = { mutateAsync: vi.fn().mockResolvedValue({}) };
  return {
    useSpotifySession: () => ({ data: { accessToken: 'token' } }),
    useSpotifyMutations: () => ({ play: { mutateAsync: send }, toggleSave: other, toggleShuffle: other, toggleRepeat: other }),
    usePlayerQueue: () => ({ data: null }),
  };
});
const provider = vi.hoisted(() => ({
  player: { getCurrentState: vi.fn().mockResolvedValue(null) },
  deviceIdRef: { current: 'device' }, needsRecoveryRef: { current: false }, latestStateRef: { current: null },
  subscribe: (cb: (state: any) => void) => {
    spotify.listeners.push(cb);
    return () => { spotify.listeners = spotify.listeners.filter((l) => l !== cb); };
  },
}));
vi.mock('@/providers/SpotifyPlayerProvider', () => ({ useSpotifyPlayer: () => provider }));

const LIST = 'spotify:playlist:p';
const song = (n: number) => ({
  id: String(n), uri: `spotify:track:${n}`, name: `Song ${n}`, artists: [{ name: 'A' }], duration_ms: 100_000 + n,
});
const songs = Array.from({ length: 6 }, (_, i) => song(i));
const store = () => useSpotifyPlayerStore.getState();
const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
const report = (n: number, position: number) =>
  act(async () => {
    const state = {
      position, paused: false, duration: song(n).duration_ms, shuffle: false, repeat_mode: 0,
      track_window: { current_track: song(n), next_tracks: [] },
    };
    spotify.listeners.forEach((cb) => cb(state));
  });

function start() {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
  );
  return renderHook(() => {
    const actions = usePlaybackActions({ selectedDevice: 'device', setRecoveryError: vi.fn() });
    usePlayerStateSync({
      progressBarRef: { current: null }, lyricsViewRef: { current: null }, userPausedRef: actions.userPausedRef, selectedDevice: 'device',
    });
    return actions;
  }, { wrapper }).result;
}

describe('another song while one plays', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    spotify.sent = [];
    spotify.listeners = [];
    spotify.similar.mockReset().mockResolvedValue([song(7), song(8)]);
    resetSpotifySide();
    clearPendingTrackId();
    store().clearQueue();
    useSpotifyPlayerStore.setState({
      accountTier: 'premium', deviceId: 'device', player: provider.player, isPaused: false, isShuffle: false,
      repeatMode: 'off', currentTrack: song(0), duration: 100_000,
    });
    updateSharedPlaybackState(90_000, false, 100_000);
  });
  afterEach(() => vi.useRealTimers());

  it('shows the tapped song from 0:00 at once, and late reports of the old song change nothing', async () => {
    const actions = start();
    void actions.current.playContextTrack(LIST, song(3).uri, songs);
    await flush();
    expect(store().currentTrack.name).toBe('Song 3');
    expect(store().duration).toBe(100_003);
    expect(getSharedPositionMs()).toBe(0);

    await report(0, 91_000);
    expect(store().currentTrack.name).toBe('Song 3');
    expect(store().duration).toBe(100_003);
    expect(getSharedPositionMs()).toBe(0);

    await act(async () => { spotify.sent[0].answer(); });
    await report(3, 400);
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(getSharedPositionMs()).toBe(1_400);
  });

  it('waits for the song as long as the request runs, not for 3 seconds', async () => {
    const actions = start();
    void actions.current.playContextTrack(LIST, song(3).uri, songs);
    await flush();
    await report(0, 91_000);
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(store().currentTrack.name).toBe('Song 3');

    await act(async () => { spotify.sent[0].answer(); });
    await report(0, 96_500);
    expect(store().currentTrack.name).toBe('Song 3');
    // Spotify never played it: the screen then says what plays.
    await act(async () => { await vi.advanceTimersByTimeAsync(3_100); });
    expect(store().currentTrack.name).toBe('Song 0');
  });

  it('the last of five quick taps wins, with two requests', async () => {
    const actions = start();
    for (const n of [1, 2, 3, 4, 5]) {
      void actions.current.playContextTrack(LIST, song(n).uri, songs);
      await flush();
    }
    expect(store().currentTrack.name).toBe('Song 5');
    expect(spotify.sent.map((s) => s.uri)).toEqual([song(1).uri]);

    await act(async () => { spotify.sent[0].answer(); });
    await flush();
    expect(spotify.sent.map((s) => s.uri)).toEqual([song(1).uri, song(5).uri]);
    await report(1, 0);
    expect(store().currentTrack.name).toBe('Song 5');

    await act(async () => { spotify.sent[1].answer(); });
    await report(5, 0);
    expect(store().currentTrack.name).toBe('Song 5');
    expect(store().queueIndex).toBe(5);
  });

  it('a request that hangs does not hold the next tap back', async () => {
    const actions = start();
    void actions.current.playContextTrack(LIST, song(1).uri, songs);
    await flush();
    void actions.current.playContextTrack(LIST, song(2).uri, songs);
    await act(async () => { await vi.advanceTimersByTimeAsync(1_500); });
    expect(spotify.sent.map((s) => s.uri)).toEqual([song(1).uri, song(2).uri]);
  });

  it('keeps the tapped song when it plays and only the answer to the request got lost', async () => {
    const actions = start();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const done = actions.current.playContextTrack(LIST, song(3).uri, songs);
    await flush();
    await report(3, 400);
    await act(async () => { spotify.sent[0].refuse(); await done; });
    expect(store().currentTrack.name).toBe('Song 3');
    expect(store().queueIndex).toBe(3);
    expect(getSharedPositionMs()).toBe(400);
  });

  it('a refused request brings the old song back, with its time', async () => {
    const actions = start();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const done = actions.current.playContextTrack(LIST, song(3).uri, songs);
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    await act(async () => { spotify.sent[0].refuse(); await done; });
    expect(store().currentTrack.name).toBe('Song 0');
    expect(store().duration).toBe(100_000);
    expect(getSharedPositionMs()).toBe(92_000);
  });

  it('a song without a list starts before the search for songs like it', async () => {
    let found: (songs: any[]) => void = () => {};
    spotify.similar.mockReturnValue(new Promise((resolve) => { found = resolve; }));
    const actions = start();
    void actions.current.playTrack(song(3).uri, undefined, song(3));
    await flush();
    expect(spotify.sent.map((s) => s.uri)).toEqual([song(3).uri]);

    await act(async () => { spotify.sent[0].answer(); });
    expect(store().queue.map((q) => q.track.name)).toEqual(['Song 3']);
    await act(async () => { found([song(7), song(8)]); });
    await flush();
    expect(store().queue.map((q) => q.track.name)).toEqual(['Song 3', 'Song 7', 'Song 8']);
    expect(spotify.sent).toHaveLength(1);
  });

  it('songs found for an older tap stay out of the new list', async () => {
    let found: (songs: any[]) => void = () => {};
    spotify.similar.mockReturnValue(new Promise((resolve) => { found = resolve; }));
    const actions = start();
    void actions.current.playTrack(song(3).uri, undefined, song(3));
    await flush();
    await act(async () => { spotify.sent[0].answer(); });
    void actions.current.playContextTrack(LIST, song(1).uri, songs);
    await flush();
    await act(async () => { spotify.sent[1].answer(); found([song(7)]); });
    await flush();
    expect(store().queue).toHaveLength(6);
  });
});
