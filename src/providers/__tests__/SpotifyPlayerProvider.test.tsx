/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-function-type */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, act } from '@testing-library/react';
import {
  SpotifyPlayerProvider,
  useSpotifyPlayer,
  disconnectSpotifyPlayer,
} from '../SpotifyPlayerProvider';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useToastStore } from '@/store/toastStore';
import { recordPendingTrackId, clearPendingTrackId } from '@/components/music/playback/playbackHelpers';
import { getSharedPositionMs } from '@/components/music/playback/playbackClock';

let mockSessionToken: string | null = 'test_token_123';
vi.mock('@/hooks/useSpotify', () => ({
  useSpotifySession: () => ({
    data: mockSessionToken ? { accessToken: mockSessionToken } : null,
  }),
  useTrackSavedStatus: () => ({ data: false }),
  useSpotifyMutations: () => ({
    toggleSave: { mutateAsync: vi.fn().mockResolvedValue(undefined) },
  }),
}));

vi.mock('@/hooks/useAccountTier', () => ({
  useAccountTier: vi.fn(),
}));

vi.mock('@/lib/spotifyClient', () => ({
  getFreshToken: vi.fn().mockResolvedValue('fresh_token_123'),
  onLoginRequired: vi.fn(),
}));

describe('SpotifyPlayerProvider', () => {
  let mockPlayerInstance: any;
  let playerConstructorSpy: any;

  beforeEach(() => {
    disconnectSpotifyPlayer();
    useSpotifyPlayerStore.setState({
      accountTier: 'premium',
    });
    mockSessionToken = 'test_token_123';

    mockPlayerInstance = {
      connect: vi.fn().mockResolvedValue(true),
      disconnect: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      getCurrentState: vi.fn().mockResolvedValue({
        track_window: { current_track: { id: 'track1', name: 'Song 1' } },
        position: 45000,
        duration: 180000,
        paused: false,
      }),
    };

    playerConstructorSpy = vi.fn().mockImplementation(function (this: any) {
      return mockPlayerInstance;
    });

    (window as any).Spotify = {
      Player: playerConstructorSpy,
    };
  });

  afterEach(() => {
    disconnectSpotifyPlayer();
    delete (window as any).Spotify;
    delete (window as any).onSpotifyWebPlaybackSDKReady;
    vi.restoreAllMocks();
  });

  it('does not create player when token is null', () => {
    mockSessionToken = null;

    render(
      <SpotifyPlayerProvider>
        <div>Child</div>
      </SpotifyPlayerProvider>
    );

    expect(playerConstructorSpy).not.toHaveBeenCalled();
  });

  it('does not create or connect SDK when accountTier is free', () => {
    useSpotifyPlayerStore.setState({
      accountTier: 'free',
    });
    mockSessionToken = 'test_token_123';

    render(
      <SpotifyPlayerProvider>
        <div>Child</div>
      </SpotifyPlayerProvider>
    );

    expect(playerConstructorSpy).not.toHaveBeenCalled();
    expect(mockPlayerInstance.connect).not.toHaveBeenCalled();
  });

  it('does not create or connect SDK when accountTier is unknown', () => {
    useSpotifyPlayerStore.setState({
      accountTier: 'unknown',
    });
    mockSessionToken = 'test_token_123';

    render(
      <SpotifyPlayerProvider>
        <div>Child</div>
      </SpotifyPlayerProvider>
    );

    expect(playerConstructorSpy).not.toHaveBeenCalled();
    expect(mockPlayerInstance.connect).not.toHaveBeenCalled();
  });

  it('a return to the page connects once, and a network that comes back right after connects again', () => {
    render(
      <SpotifyPlayerProvider>
        <div>Child</div>
      </SpotifyPlayerProvider>
    );
    mockPlayerInstance.connect.mockClear();
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
    });
    expect(mockPlayerInstance.connect).toHaveBeenCalledTimes(1);
    act(() => void window.dispatchEvent(new Event('online')));
    expect(mockPlayerInstance.connect).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['Version/19.1 Mobile/15E148 Safari/604.1', true],
    ['Chrome/143.0.0.0 Mobile Safari/537.36', false],
  ])("gives the lock screen to Spotify's frame only where this page cannot have it: %s", (browser, expected) => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(`Mozilla/5.0 AppleWebKit/605.1.15 (KHTML, like Gecko) ${browser}`);
    render(
      <SpotifyPlayerProvider>
        <div>Child</div>
      </SpotifyPlayerProvider>
    );
    expect(playerConstructorSpy.mock.calls[0][0].enableMediaSession).toBe(expected);
  });

  // iPhone and Android can refuse to start the sound without a tap. Silence without a word looks broken.
  it('says what to do when the phone blocks the sound', () => {
    useToastStore.setState({ toast: null });
    render(
      <SpotifyPlayerProvider>
        <div>Child</div>
      </SpotifyPlayerProvider>
    );
    const blocked = mockPlayerInstance.addListener.mock.calls.find(([name]: [string]) => name === 'autoplay_failed');
    expect(blocked).toBeTruthy();
    act(() => blocked[1]());
    expect(useToastStore.getState().toast?.message).toBe('Tap play to start the sound');
  });

  it('creates player once when user has a token', () => {
    mockSessionToken = 'test_token_123';

    render(
      <SpotifyPlayerProvider>
        <div>Child</div>
      </SpotifyPlayerProvider>
    );

    expect(playerConstructorSpy).toHaveBeenCalledTimes(1);
    expect(mockPlayerInstance.connect).toHaveBeenCalled();
  });

  it('guards against creating a second player on remount or React StrictMode re-renders', () => {
    mockSessionToken = 'test_token_123';

    const { unmount } = render(
      <SpotifyPlayerProvider>
        <div>Child 1</div>
      </SpotifyPlayerProvider>
    );

    expect(playerConstructorSpy).toHaveBeenCalledTimes(1);

    // Remount provider
    unmount();

    render(
      <SpotifyPlayerProvider>
        <div>Child 2</div>
      </SpotifyPlayerProvider>
    );

    // Player constructor should still only have been called once!
    expect(playerConstructorSpy).toHaveBeenCalledTimes(1);
  });

  it('disconnects player and clears reference on disconnectSpotifyPlayer', () => {
    mockSessionToken = 'test_token_123';

    render(
      <SpotifyPlayerProvider>
        <div>Child</div>
      </SpotifyPlayerProvider>
    );

    expect(playerConstructorSpy).toHaveBeenCalledTimes(1);

    act(() => {
      disconnectSpotifyPlayer();
    });

    expect(mockPlayerInstance.disconnect).toHaveBeenCalled();

    // After disconnect, entering music again can re-create player
    render(
      <SpotifyPlayerProvider>
        <div>Child 2</div>
      </SpotifyPlayerProvider>
    );

    expect(playerConstructorSpy).toHaveBeenCalledTimes(2);
  });

  it('exposes subscribe function and allows subscribers to receive state updates', () => {
    mockSessionToken = 'test_token_123';

    let capturedState: any = null;
    let listenerFn: Function | null = null;

    mockPlayerInstance.addListener.mockImplementation((event: string, cb: Function) => {
      if (event === 'player_state_changed') {
        listenerFn = cb;
      }
    });

    const TestConsumer = () => {
      const { subscribe } = useSpotifyPlayer();
      React.useEffect(() => {
        return subscribe((st) => {
          capturedState = st;
        });
      }, [subscribe]);
      return <div>Consumer</div>;
    };

    render(
      <SpotifyPlayerProvider>
        <TestConsumer />
      </SpotifyPlayerProvider>
    );

    expect(listenerFn).toBeDefined();

    act(() => {
      listenerFn!({
        track_window: { current_track: { id: 't2' } },
        position: 10000,
        duration: 200000,
        paused: true,
      });
    });

    expect(capturedState).toEqual({
      track_window: { current_track: { id: 't2' } },
      position: 10000,
      duration: 200000,
      paused: true,
    });
  });

  it('a report that brings nothing new writes nothing, and one with news writes once', () => {
    mockSessionToken = 'test_token_123';
    let listenerFn: Function | null = null;
    mockPlayerInstance.addListener.mockImplementation((event: string, cb: Function) => {
      if (event === 'player_state_changed') listenerFn = cb;
    });
    render(<SpotifyPlayerProvider><div>Player</div></SpotifyPlayerProvider>);
    const song = (id: string) => ({
      id, uri: `spotify:track:${id}`, name: id, artists: [{ name: 'A' }], album: { images: [{ url: 'cover' }] },
    });
    const report = (id: string, position: number) => act(() => {
      listenerFn!({ track_window: { current_track: song(id) }, position, duration: 1000, paused: false, shuffle: false, repeat_mode: 0 });
    });
    report('one', 0);
    const shown = useSpotifyPlayerStore.getState().currentTrack;
    const writes = vi.fn();
    const stop = useSpotifyPlayerStore.subscribe(writes);
    report('one', 500);
    expect(writes).not.toHaveBeenCalled();
    expect(useSpotifyPlayerStore.getState().currentTrack).toBe(shown);
    report('two', 0);
    expect(writes).toHaveBeenCalledTimes(1);
    stop();
  });

  it('a new song that starts while the player signs in again after a lost network comes on screen', () => {
    vi.useFakeTimers({ now: Date.now() });
    try {
      const on: Record<string, Function> = {};
      mockPlayerInstance.addListener.mockImplementation((event: string, cb: Function) => { on[event] = cb; });
      const song = (id: string) => ({
        id, uri: `spotify:track:${id}`, name: id, artists: [{ name: 'A' }], album: { images: [{ url: 'cover' }] },
      });
      const report = (id: string, position: number, paused: boolean) =>
        on.player_state_changed({ track_window: { current_track: song(id) }, position, duration: 200_000, paused });
      // Spotify's player speaks again after a seek, and its first report then says 0:00.
      mockPlayerInstance.seek = vi.fn(async () => report('new', 0, false));
      render(<SpotifyPlayerProvider><div>Player</div></SpotifyPlayerProvider>);

      act(() => report('old', 199_000, true));
      act(() => {
        on.ready({ device_id: 'device' });
        for (let position = 500; position <= 4_000; position += 500) {
          vi.advanceTimersByTime(500);
          on.progress({ position });
        }
      });
      expect(mockPlayerInstance.seek).toHaveBeenCalledTimes(1);
      expect(useSpotifyPlayerStore.getState().currentTrack.name).toBe('new');
      expect(useSpotifyPlayerStore.getState().isPaused).toBe(false);
      expect(getSharedPositionMs()).toBe(4_000);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the song of the Spotify app when the player loses its own, also after a sleep of the page', async () => {
    const on: Record<string, Function> = {};
    mockPlayerInstance.addListener.mockImplementation((event: string, cb: Function) => { on[event] = cb; });
    const song = (id: string) => ({
      id, uri: `spotify:track:${id}`, name: id, duration_ms: 200_000, artists: [{ name: 'A' }], album: { images: [{ url: 'cover' }] },
    });
    let there: string | null = null;
    vi.stubGlobal('fetch', vi.fn(async () => there
      ? Response.json({ device: { id: 'phone', name: 'Phone' }, is_playing: true, progress_ms: 1_000, item: song(there) })
      : new Response(null, { status: 204 })));
    const shown = () => useSpotifyPlayerStore.getState();
    try {
      render(<SpotifyPlayerProvider><div>Player</div></SpotifyPlayerProvider>);
      const own = { track_window: { current_track: song('own') }, position: 5_000, duration: 200_000, paused: true };
      await act(async () => on.player_state_changed(own));
      expect(shown().currentTrack.name).toBe('own');

      there = 'first';
      await act(async () => on.player_state_changed(null));
      await vi.waitFor(() => expect(shown().currentTrack.name).toBe('first'));
      expect(shown().isPaused).toBe(false);

      // Back on the page: the player still tells its own old song, and that must not come back on screen.
      mockPlayerInstance.getCurrentState.mockResolvedValue(own);
      there = 'second';
      const names: string[] = [];
      const stop = useSpotifyPlayerStore.subscribe((s) => names.push(s.currentTrack.name));
      await act(async () => void window.dispatchEvent(new Event('online')));
      await vi.waitFor(() => expect(shown().currentTrack.name).toBe('second'));
      expect(names).not.toContain('own');
      stop();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a report of the player ends the "reconnect first" mark, so the next press does not wait', async () => {
    const { markNeedsRecovery, getNeedsRecovery } = await import('@/lib/spotifyRecovery');
    mockSessionToken = 'test_token_123';
    let listenerFn: Function | null = null;
    mockPlayerInstance.addListener.mockImplementation((event: string, cb: Function) => {
      if (event === 'player_state_changed') listenerFn = cb;
    });
    let marks: React.RefObject<boolean> | null = null;
    const Reader = () => {
      marks = useSpotifyPlayer().needsRecoveryRef;
      return null;
    };
    render(<SpotifyPlayerProvider><Reader /></SpotifyPlayerProvider>);
    markNeedsRecovery();
    marks!.current = true;
    act(() => {
      listenerFn!({ track_window: { current_track: { id: 't' } }, position: 0, duration: 1000, paused: false });
    });
    expect(getNeedsRecovery()).toBe(false);
    expect(marks!.current).toBe(false);
  });

  it('optimistic B, then SDK state A within 3s -> currentTrack stays B', () => {
    mockSessionToken = 'test_token_123';

    let listenerFn: Function | null = null;
    mockPlayerInstance.addListener.mockImplementation((event: string, cb: Function) => {
      if (event === 'player_state_changed') {
        listenerFn = cb;
      }
    });

    render(
      <SpotifyPlayerProvider>
        <div>Player</div>
      </SpotifyPlayerProvider>
    );

    const trackA = { id: 'trackA', name: 'Song A' };
    const trackB = { id: 'trackB', name: 'Song B' };

    useSpotifyPlayerStore.getState().setCurrentTrack(trackA);
    expect(useSpotifyPlayerStore.getState().currentTrack?.id).toBe('trackA');

    // Optimistic B arrives
    recordPendingTrackId('trackB');
    useSpotifyPlayerStore.getState().setCurrentTrack(trackB);
    expect(useSpotifyPlayerStore.getState().currentTrack?.id).toBe('trackB');

    // SDK state A arrives within 3s
    act(() => {
      listenerFn!({
        track_window: { current_track: trackA },
        position: 1000,
        duration: 200000,
        paused: false,
      });
    });

    // Must stay B, but paused/position updated!
    expect(useSpotifyPlayerStore.getState().currentTrack?.id).toBe('trackB');
    expect(useSpotifyPlayerStore.getState().isPaused).toBe(false);

    // SDK state B arrives -> clears pendingTrackId and stays B
    act(() => {
      listenerFn!({
        track_window: { current_track: trackB },
        position: 2000,
        duration: 200000,
        paused: false,
      });
    });
    expect(useSpotifyPlayerStore.getState().currentTrack?.id).toBe('trackB');

    // Next track C arrives after pending play is resolved -> updates to C
    const trackC = { id: 'trackC', name: 'Song C' };
    act(() => {
      listenerFn!({
        track_window: { current_track: trackC },
        position: 3000,
        duration: 200000,
        paused: false,
      });
    });
    expect(useSpotifyPlayerStore.getState().currentTrack?.id).toBe('trackC');

    clearPendingTrackId();
  });

  it('sets accountTier to free and disconnects player on SDK account_error', () => {
    mockSessionToken = 'test_token_123';

    let accountErrorFn: Function | null = null;
    mockPlayerInstance.addListener.mockImplementation((event: string, cb: Function) => {
      if (event === 'account_error') {
        accountErrorFn = cb;
      }
    });

    render(
      <SpotifyPlayerProvider>
        <div>Player</div>
      </SpotifyPlayerProvider>
    );

    expect(accountErrorFn).toBeDefined();

    act(() => {
      accountErrorFn!({ message: 'User must have Spotify Premium' });
    });

    expect(useSpotifyPlayerStore.getState().accountTier).toBe('free');
    expect(useSpotifyPlayerStore.getState().error).toBe('Premium required for web playback.');
    expect(mockPlayerInstance.disconnect).toHaveBeenCalled();
  });

  it('treats "no list was loaded" playback_error as a non-fatal warning without console.error or store error', () => {
    mockSessionToken = 'test_token_123';
    useSpotifyPlayerStore.setState({ error: null });

    let playbackErrorFn: Function | null = null;
    mockPlayerInstance.addListener.mockImplementation((event: string, cb: Function) => {
      if (event === 'playback_error') {
        playbackErrorFn = cb;
      }
    });

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(
      <SpotifyPlayerProvider>
        <div>Player</div>
      </SpotifyPlayerProvider>
    );

    expect(playbackErrorFn).toBeDefined();

    act(() => {
      playbackErrorFn!({ message: 'Cannot perform operation; no list was loaded.' });
    });

    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalled();
    expect(useSpotifyPlayerStore.getState().error).toBeNull();
  });

  describe('the return to a page whose player lost its place', () => {
    const phone = { device: { id: 'phone', name: 'Phone' }, is_playing: false, progress_ms: 0, item: {
      id: 'p', uri: 'spotify:track:p', name: 'p', duration_ms: 200_000, artists: [{ name: 'A' }], album: { images: [{ url: 'c' }] },
    } };

    it.each([
      ['gets ready at once when nothing plays anywhere', null, 1],
      ['leaves a song on the phone alone, also a paused one', phone, 0],
      ['leaves a song that plays on the phone alone', { ...phone, is_playing: true }, 0],
    ])('%s', async (_name, there, takeovers) => {
      const { getNeedsRecovery, clearNeedsRecovery } = await import('@/lib/spotifyRecovery');
      const on: Record<string, Function[]> = {};
      mockPlayerInstance.addListener.mockImplementation((event: string, cb: Function) => void (on[event] ??= []).push(cb));
      mockPlayerInstance.getCurrentState.mockResolvedValue(null);
      const transfers: string[] = [];
      vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === 'PUT' && url.endsWith('/me/player')) transfers.push(init.body as string);
        else if (url.includes('/me/player?')) return there ? Response.json(there) : new Response(null, { status: 204 });
        return new Response(null, { status: 204 });
      }));
      let marks: React.RefObject<boolean> | null = null;
      const Reader = () => {
        marks = useSpotifyPlayer().needsRecoveryRef;
        return null;
      };
      try {
        render(<SpotifyPlayerProvider><Reader /></SpotifyPlayerProvider>);
        await act(async () => on.ready.forEach((cb) => cb({ device_id: 'here' })));
        expect(transfers).toEqual([]); // The first play request names this device: that needs no transfer.
        await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
        await vi.waitFor(() => expect(transfers).toHaveLength(takeovers));
        if (takeovers) {
          expect(JSON.parse(transfers[0])).toEqual({ device_ids: ['here'], play: false });
          await vi.waitFor(() => expect(marks!.current).toBe(false));
          expect(getNeedsRecovery()).toBe(false);
        } else {
          await act(async () => void (await new Promise((r) => setTimeout(r, 50))));
          expect(transfers).toEqual([]);
        }
      } finally {
        clearNeedsRecovery();
        vi.unstubAllGlobals();
      }
    });
  });
});
