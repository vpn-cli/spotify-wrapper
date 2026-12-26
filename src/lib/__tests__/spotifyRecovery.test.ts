import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  registerPlayerForRecovery,
  recoverPlaybackDevice,
  subscribeRecoveryState,
  markNeedsRecovery,
  getNeedsRecovery,
  clearNeedsRecovery,
  markNotReady,
  transferPlaybackWithRetry,
  makeReadyQuietly,
  noteConnect,
  USER_RECOVERY_ERROR_MESSAGE,
} from '../spotifyRecovery';

describe('spotifyRecovery', () => {
  let mockPlayer: any;
  let deviceIdRef: { current: string | null };
  const originalFetch = global.fetch;

  beforeEach(() => {
    // The clock jumps to the next timer by itself: nothing waits in real time.
    vi.useFakeTimers().setTimerTickMode('nextTimerAsync');
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '',
    });
    deviceIdRef = { current: null };

    const listeners: Record<string, Function[]> = {};
    mockPlayer = {
      connect: vi.fn().mockImplementation(() => {
        // Simulate SDK firing ready event after a short tick
        setTimeout(() => {
          listeners['ready']?.forEach((cb) => cb({ device_id: 'rec_device_456' }));
        }, 50);
        return Promise.resolve(true);
      }),
      disconnect: vi.fn(),
      addListener: vi.fn((event: string, cb: Function) => {
        if (!listeners[event]) listeners[event] = [];
        listeners[event].push(cb);
      }),
      removeListener: vi.fn((event: string, cb: Function) => {
        if (listeners[event]) {
          listeners[event] = listeners[event].filter((fn) => fn !== cb);
        }
      }),
    };

    registerPlayerForRecovery(mockPlayer, deviceIdRef);
    clearNeedsRecovery();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('Step 1: skips connect if deviceIdRef has an ID and not_ready has not fired, transferring playback directly', async () => {
    deviceIdRef.current = 'existing_device_123';
    markNeedsRecovery();

    const recoveredId = await recoverPlaybackDevice();

    expect(recoveredId).toBe('existing_device_123');
    expect(mockPlayer.connect).not.toHaveBeenCalled();
    expect(mockPlayer.disconnect).not.toHaveBeenCalled();
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/spotify/proxy/me/player',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ device_ids: ['existing_device_123'], play: false }),
      })
    );
    expect(getNeedsRecovery()).toBe(false);
  });

  it('a login that ran out during a long sleep is refreshed, and the transfer goes out again', async () => {
    const asked: string[] = [];
    global.fetch = vi.fn(async (url: string) => {
      asked.push(url);
      if (url === '/api/spotify/session') return Response.json({ accessToken: 'new', expiresAt: 0 });
      return new Response(null, { status: asked.length === 1 ? 401 : 204 });
    }) as any;
    registerPlayerForRecovery({ addListener: vi.fn(), removeListener: vi.fn() }, { current: 'device-1' });
    await expect(recoverPlaybackDevice()).resolves.toBe('device-1');
    expect(asked).toEqual(['/api/spotify/proxy/me/player', '/api/spotify/session', '/api/spotify/proxy/me/player']);
  });

  it('Step 2: falls back to full reconnect if transfer in step 1 returns 404', async () => {
    deviceIdRef.current = 'stale_device_123';

    // First transfer returns 404, second transfer (after reconnect) succeeds
    global.fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: async () => 'Device not found',
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => '',
      });

    const recoveredId = await recoverPlaybackDevice();

    expect(recoveredId).toBe('rec_device_456');
    expect(deviceIdRef.current).toBe('rec_device_456');
    expect(mockPlayer.disconnect).toHaveBeenCalledTimes(1);
    expect(mockPlayer.connect).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(global.fetch).toHaveBeenLastCalledWith(
      '/api/spotify/proxy/me/player',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ device_ids: ['rec_device_456'], play: false }),
      })
    );
  });

  it('Step 2: does full reconnect when no device ID is present', async () => {
    deviceIdRef.current = null;

    const reconnecting: boolean[] = [];
    subscribeRecoveryState({
      onReconnectingChange: (val) => {
        reconnecting.push(val);
      },
    });

    const recoveredId = await recoverPlaybackDevice();

    expect(recoveredId).toBe('rec_device_456');
    expect(deviceIdRef.current).toBe('rec_device_456');
    expect(mockPlayer.disconnect).toHaveBeenCalledTimes(1);
    expect(mockPlayer.connect).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/spotify/proxy/me/player',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ device_ids: ['rec_device_456'], play: false }),
      })
    );
    expect(reconnecting, 'it says that it connects, and then that it is done').toEqual([true, false]);
  });

  it('Step 2: does full reconnect if not_ready fired even if deviceId is present', async () => {
    deviceIdRef.current = 'existing_device_123';
    markNotReady(true);

    const recoveredId = await recoverPlaybackDevice();

    expect(recoveredId).toBe('rec_device_456');
    expect(mockPlayer.disconnect).toHaveBeenCalledTimes(1);
    expect(mockPlayer.connect).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/spotify/proxy/me/player',
      expect.objectContaining({
        body: JSON.stringify({ device_ids: ['rec_device_456'], play: false }),
      })
    );
  });

  it('Step 3: failed transfer in step 1 (non-404) fails recovery immediately', async () => {
    deviceIdRef.current = 'existing_device_123';
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => 'Internal Server Error',
    });

    await expect(recoverPlaybackDevice()).rejects.toThrow(USER_RECOVERY_ERROR_MESSAGE);
    expect(mockPlayer.connect).not.toHaveBeenCalled();
  });

  it('Step 3: failed transfer in step 2 fails recovery and throws short user message', async () => {
    deviceIdRef.current = null;
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      text: async () => 'Bad Gateway',
    });

    let errorReported: string | null = null;
    subscribeRecoveryState({
      onErrorChange: (err) => {
        errorReported = err;
      },
    });

    await expect(recoverPlaybackDevice()).rejects.toThrow(USER_RECOVERY_ERROR_MESSAGE);
    expect(errorReported).toBe(USER_RECOVERY_ERROR_MESSAGE);
  });

  it('transferPlaybackWithRetry: retries on 404 with same deviceId up to 4 attempts and succeeds', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 404, text: async () => 'Not found' })
      .mockResolvedValueOnce({ ok: false, status: 404, text: async () => 'Not found' })
      .mockResolvedValueOnce({ ok: true, status: 200, text: async () => '' });
    global.fetch = fetchMock;

    const res = await transferPlaybackWithRetry('device_retry_123', [10, 10, 10]);
    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/spotify/proxy/me/player',
      expect.objectContaining({
        body: JSON.stringify({ device_ids: ['device_retry_123'], play: false }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/spotify/proxy/me/player',
      expect.objectContaining({
        body: JSON.stringify({ device_ids: ['device_retry_123'], play: false }),
      })
    );
  });

  it('transferPlaybackWithRetry: fails immediately on non-404 without retrying', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 403,
      text: async () => 'Forbidden',
    });
    global.fetch = fetchMock;

    await expect(transferPlaybackWithRetry('device_retry_123', [10, 10, 10])).rejects.toThrow(
      USER_RECOVERY_ERROR_MESSAGE
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('transferPlaybackWithRetry: exhausts 4 attempts on 404 and throws', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      text: async () => 'Not found',
    });
    global.fetch = fetchMock;

    await expect(transferPlaybackWithRetry('device_retry_123', [5, 5, 5])).rejects.toThrow(
      USER_RECOVERY_ERROR_MESSAGE
    );
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('clears stale error on recovery start and on success paths', async () => {
    let currentError: string | null = 'Initial Stale Error';
    subscribeRecoveryState({
      onErrorChange: (err) => {
        currentError = err;
      },
    });

    deviceIdRef.current = 'existing_device_123';
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '',
    });

    const recovered = await recoverPlaybackDevice();
    expect(recovered).toBe('existing_device_123');
    expect(currentError).toBeNull();
  });

  it('guarantees concurrency locking: concurrent callers await the same recovery operation', async () => {
    const p1 = recoverPlaybackDevice();
    const p2 = recoverPlaybackDevice();
    const p3 = recoverPlaybackDevice();

    const [res1, res2, res3] = await Promise.all([p1, p2, p3]);

    expect(res1).toBe('rec_device_456');
    expect(res2).toBe('rec_device_456');
    expect(res3).toBe('rec_device_456');
    expect(mockPlayer.connect).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('tracks needsRecovery flag accurately', () => {
    expect(getNeedsRecovery()).toBe(false);
    markNeedsRecovery();
    expect(getNeedsRecovery()).toBe(true);
    clearNeedsRecovery();
    expect(getNeedsRecovery()).toBe(false);
  });

  it('times out if ready event is not received within 10 seconds', async () => {
    vi.useFakeTimers();
    mockPlayer.connect = vi.fn().mockResolvedValue(true); // Does not fire ready

    let errorLogged: any = null;
    subscribeRecoveryState({
      onErrorChange: (err) => {
        errorLogged = err;
      },
    });

    let caughtError: any = null;
    const promise = recoverPlaybackDevice().catch((err) => {
      caughtError = err;
    });

    // Fast-forward 10000ms
    await vi.advanceTimersByTimeAsync(10000);
    await promise;

    expect(caughtError?.message).toMatch(/timed out.*10s/i);
    expect(errorLogged).toBe(USER_RECOVERY_ERROR_MESSAGE);
    vi.useRealTimers();
  }, 15000);

  describe('ready before the first press', () => {
    let on: Record<string, ((value: any) => void)[]>;
    let bars: boolean[];
    let errors: (string | null)[];
    let stop: () => void;
    const emit = (event: string, value: any) => [...(on[event] ?? [])].forEach((cb) => cb(value));
    const sent = () => vi.mocked(global.fetch).mock.calls.length;

    beforeEach(() => {
      vi.useFakeTimers();
      on = {};
      bars = [];
      errors = [];
      mockPlayer = {
        connect: vi.fn().mockResolvedValue(true),
        disconnect: vi.fn(),
        addListener: vi.fn((event: string, cb: any) => void (on[event] ??= []).push(cb)),
        removeListener: vi.fn((event: string, cb: any) => void (on[event] = (on[event] ?? []).filter((fn) => fn !== cb))),
      };
      registerPlayerForRecovery(mockPlayer, deviceIdRef);
      stop = subscribeRecoveryState({
        onReconnectingChange: (value) => bars.push(value),
        onErrorChange: (value) => errors.push(value),
      });
    });
    afterEach(() => {
      stop();
      clearNeedsRecovery();
      vi.useRealTimers();
    });

    it('a press while the page still connects waits for that and does not start again', async () => {
      noteConnect();
      await vi.advanceTimersByTimeAsync(300);
      const press = recoverPlaybackDevice();
      await vi.advanceTimersByTimeAsync(400);
      emit('ready', { device_id: 'first' });
      await expect(press).resolves.toBe('first');
      expect(mockPlayer.disconnect).not.toHaveBeenCalled();
      expect(mockPlayer.connect).not.toHaveBeenCalled();
      expect(sent()).toBe(0);
      expect(bars).not.toContain(true);
    });

    it('a connect that is stuck does not hold the press: a new one starts, with the bar', async () => {
      noteConnect();
      const press = recoverPlaybackDevice();
      await vi.advanceTimersByTimeAsync(5_000);
      expect(bars).toEqual([true]);
      expect(mockPlayer.disconnect).toHaveBeenCalledTimes(1);
      emit('ready', { device_id: 'second' });
      await vi.advanceTimersByTimeAsync(600);
      await expect(press).resolves.toBe('second');
      expect(bars.at(-1)).toBe(false);
    });

    it('a song that stands still on another device comes here, also when the page still connects', async () => {
      noteConnect();
      markNeedsRecovery();
      const press = recoverPlaybackDevice();
      emit('ready', { device_id: 'first' });
      await vi.advanceTimersByTimeAsync(600);
      await expect(press).resolves.toBe('first');
      expect(sent()).toBe(1);
    });

    it('the report of the player ends the wait after a transfer', async () => {
      deviceIdRef.current = 'here';
      let isDone = false;
      const press = recoverPlaybackDevice().then(() => { isDone = true; });
      await vi.advanceTimersByTimeAsync(100);
      expect(isDone).toBe(false);
      emit('player_state_changed', null);
      await vi.advanceTimersByTimeAsync(1);
      expect(isDone).toBe(false);
      emit('player_state_changed', { paused: true });
      await press;
      expect(isDone).toBe(true);
    });

    it('gets ready without a press, a bar or an error, and at most once a minute', async () => {
      deviceIdRef.current = 'here';
      await expect(makeReadyQuietly()).resolves.toBe(false); // Nothing asks for it.
      markNeedsRecovery();
      const quiet = makeReadyQuietly();
      await vi.advanceTimersByTimeAsync(600);
      await expect(quiet).resolves.toBe(true);
      expect(JSON.parse(vi.mocked(global.fetch).mock.calls[0][1]!.body as string)).toEqual({ device_ids: ['here'], play: false });
      expect(getNeedsRecovery()).toBe(false);
      markNeedsRecovery();
      await expect(makeReadyQuietly()).resolves.toBe(false);
      expect(sent()).toBe(1);
      expect([...bars, ...errors]).toEqual([]);
    });

    it('a press after a quiet try that failed tries it itself', async () => {
      deviceIdRef.current = 'here';
      markNeedsRecovery();
      vi.mocked(global.fetch)
        .mockResolvedValueOnce(new Response(null, { status: 500 }))
        .mockResolvedValueOnce(new Response(null, { status: 204 }));
      const quiet = makeReadyQuietly();
      const press = recoverPlaybackDevice();
      await vi.advanceTimersByTimeAsync(700);
      await expect(quiet).resolves.toBe(false);
      await expect(press).resolves.toBe('here');
      expect(sent()).toBe(2);
      expect(errors).not.toContain(USER_RECOVERY_ERROR_MESSAGE);
    });
  });
});
