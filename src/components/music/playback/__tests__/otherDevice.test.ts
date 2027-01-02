/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  hasOwnPlayerLostSong,
  lookAgain,
  noteOwnPlayerLost,
  noteOwnReport,
  noteOwnSound,
  rememberOwnDevice,
  startFollowing,
  subscribeToFollowedSong,
  useOtherDevice,
} from '../otherDevice';
import { nextTrackGlobal, pauseGlobal, prevTrackGlobal, seekGlobal, togglePlayGlobal } from '../globalPlaybackActions';
import { clearPendingTrackId } from '../playbackHelpers';
import { getSharedPositionMs, updateSharedPlaybackState } from '../playbackClock';
import { setLiveQueueReader } from '../liveQueue';
import { resetSpotifySide, runPlayRequest, takePlayTicket } from '../queueOrder';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useToastStore } from '@/store/toastStore';

const recovery = vi.hoisted(() => ({ isNeeded: false, recover: vi.fn() }));
vi.mock('@/lib/spotifyRecovery', () => ({
  recoverPlaybackDevice: recovery.recover,
  getNeedsRecovery: () => recovery.isNeeded,
  clearNeedsRecovery: () => { recovery.isNeeded = false; },
  markNeedsRecovery: () => { recovery.isNeeded = true; },
}));

const song = (n: number) => ({
  id: String(n), uri: `spotify:track:${n}`, name: `Song ${n}`, artists: [{ name: 'A' }], duration_ms: 200_000,
  album: { name: 'Album', images: [{ url: '/cover.png' }] },
});
const PHONE = { id: 'phone', name: 'My phone' };
const playing = (n: number, more: object = {}) => ({
  device: PHONE, is_playing: true, progress_ms: 40_000, item: song(n), shuffle_state: false, repeat_state: 'off', ...more,
});

const store = () => useSpotifyPlayerStore.getState();
const device = () => useOtherDevice.getState().device;
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

/** What Spotify says to `GET me/player`. `null` is its empty answer, a number is a failure. */
let answer: any = null;
let presses: string[] = [];
let looks = 0;
let pressStatus = 204;
let stop: () => void = () => {};

const spotify = vi.fn(async (url: string, options: any = {}) => {
  const [path, query = ''] = url.replace('/api/spotify/proxy/me/player', '').split('?');
  if (options.method) {
    presses.push(`${options.method} ${path}?${query}`);
    return new Response(null, { status: pressStatus });
  }
  looks += 1;
  if (answer === null) return new Response(null, { status: 204 });
  if (typeof answer === 'number') return Response.json({ source: 'local-limiter' }, { status: answer });
  return Response.json(answer);
});

const player = { getCurrentState: vi.fn(), togglePlay: vi.fn(), activateElement: vi.fn(async () => {}) };

describe('a song that plays on another device', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', spotify);
    spotify.mockClear();
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    localStorage.clear();
    answer = null;
    presses = [];
    looks = 0;
    pressStatus = 204;
    recovery.isNeeded = false;
    recovery.recover.mockReset().mockResolvedValue('here');
    player.getCurrentState.mockReset().mockResolvedValue(null);
    player.togglePlay.mockReset().mockResolvedValue(undefined);
    resetSpotifySide();
    clearPendingTrackId();
    setLiveQueueReader(null);
    store().clearQueue();
    useToastStore.setState({ toast: null });
    useSpotifyPlayerStore.setState({
      accountTier: 'premium', deviceId: 'here', player, isPaused: true, isShuffle: false, repeatMode: 'off',
      currentTrack: song(0), duration: 200_000,
    });
    updateSharedPlaybackState(0, true, 200_000);
  });
  afterEach(() => {
    stop();
    stop = () => {};
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const open = async (says: any) => {
    answer = says;
    stop = startFollowing();
    await tick();
  };

  it('shows the song of the Spotify app when punkrose opens, with its time and Pause', async () => {
    await open(playing(1));
    expect(store().currentTrack.name).toBe('Song 1');
    expect(store().isPaused).toBe(false);
    expect(device()).toEqual({ ...PHONE, hasPlayed: true });
    await tick(5_000);
    expect(getSharedPositionMs()).toBe(45_000);
  });

  it('keeps the last song when nothing plays anywhere', async () => {
    await open(null);
    expect(store().currentTrack.name).toBe('Song 0');
    expect(store().isPaused).toBe(true);
    expect(device()).toBeNull();
  });

  it.each([429, 500, 504])('changes nothing without an answer (%s)', async (status) => {
    await open(playing(1));
    answer = status;
    await tick(10_000);
    expect(store().currentTrack.name).toBe('Song 1');
    expect(store().isPaused).toBe(false);
  });

  it('leaves its own song to its own player', async () => {
    await open(playing(1, { device: { id: 'here', name: 'punkrose.fm' } }));
    expect(store().currentTrack.name).toBe('Song 0');
    expect(device()).toBeNull();
  });

  it('does not show the page from before a reload as another device', async () => {
    rememberOwnDevice('old page');
    await open(playing(1, { device: { id: 'old page', name: 'punkrose.fm' } }));
    expect(device()).toBeNull();
    await tick(30_000);
    expect(device()?.id).toBe('old page');
  });

  it('follows a skip and the end of a song over there', async () => {
    await open(playing(1));
    answer = playing(2, { progress_ms: 1_000 });
    await tick(10_000);
    expect(store().currentTrack.name).toBe('Song 2');
    answer = playing(2, { progress_ms: 197_000 });
    await tick(10_000);
    answer = playing(3, { progress_ms: 300 });
    await tick(3_800);
    expect(store().currentTrack.name).toBe('Song 3');
    expect(getSharedPositionMs()).toBeLessThan(1_000);
  });

  it('keeps the same song object, so the widget gets one message for each song', async () => {
    await open(playing(1));
    const shown = store().currentTrack;
    await tick(30_000);
    expect(looks).toBeGreaterThan(2);
    expect(store().currentTrack).toBe(shown);
  });

  it('takes over an own song when another device takes it, and starts nothing by itself then', async () => {
    await open(null);
    noteOwnReport(false);
    useSpotifyPlayerStore.setState({ isPaused: false });
    answer = playing(1);
    noteOwnPlayerLost();
    expect(hasOwnPlayerLostSong()).toBe(true);
    await tick();
    expect(store().currentTrack.name).toBe('Song 1');
    noteOwnReport(false);
    expect(device()).toBeNull();
    expect(hasOwnPlayerLostSong()).toBe(false);
  });

  it('shows Play when the music stopped everywhere', async () => {
    await open(playing(1));
    answer = null;
    await tick(10_000);
    expect(store().isPaused).toBe(true);
    expect(device()).toBeNull();
    const at = getSharedPositionMs();
    await tick(5_000);
    expect(getSharedPositionMs()).toBe(at);
  });

  it('never disturbs a song that sounds here', async () => {
    await open(null);
    noteOwnReport(false);
    useSpotifyPlayerStore.setState({ isPaused: false });
    noteOwnSound();
    answer = playing(1);
    lookAgain();
    await tick();
    expect(store().currentTrack.name).toBe('Song 0');
    looks = 0;
    await tick(600_000);
    expect(looks).toBe(0);
  });

  it('tells that nothing plays anywhere, so that the page can get ready for the first press', async () => {
    const getReady = vi.fn();
    stop = startFollowing(getReady);
    await tick();
    expect(getReady).toHaveBeenCalledTimes(1);
  });

  it('does not tell "nothing plays" with an answer that is older than a tap on a song', async () => {
    // The page came to the front and asks Spotify. The answer is slow.
    let answerNow: (answer: Response) => void = () => {};
    spotify.mockImplementationOnce(() => new Promise<Response>((resolve) => { answerNow = resolve; }));
    const getReady = vi.fn();
    stop = startFollowing(getReady);
    await tick();
    // She taps a song: it starts here. Then the answer comes: "nothing plays anywhere". It is older than her song,
    // and a page that made itself Spotify's device now would stop that song (measured on 31 Dec 2026).
    takePlayTicket();
    answerNow(new Response(null, { status: 204 }));
    await tick();
    expect(getReady).not.toHaveBeenCalled();
  });

  it('does not tell "nothing plays" in the first seconds after a song was started here', async () => {
    const getReady = vi.fn();
    stop = startFollowing(getReady);
    await tick();
    getReady.mockClear();
    // The start has its answer, and the player has not told about the song yet. Spotify still says "nothing".
    await runPlayRequest(async () => {});
    await tick(1_000);
    lookAgain();
    await tick();
    expect(getReady).not.toHaveBeenCalled();
    // Later the same answer is true again: the song has ended, or it never came. The page looks by itself then, and
    // does not wait half a minute.
    await tick(3_000);
    expect(getReady).toHaveBeenCalledTimes(1);
  });

  it('shows at once that the music has moved to another device, also in the first seconds after a song was started here', async () => {
    await open(null);
    await runPlayRequest(async () => {});
    useSpotifyPlayerStore.setState({ isPaused: false });
    await tick(1_000);
    // The web player lost the song: it plays on the phone now.
    answer = playing(1);
    noteOwnPlayerLost();
    await tick();
    expect(store().currentTrack.name).toBe('Song 1');
    expect(device()?.id).toBe('phone');
  });

  it('asks less and less while nothing plays, and not at all on a hidden page', async () => {
    await open(null);
    await tick(60 * 60_000);
    expect(looks).toBeLessThan(18);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    looks = 0;
    await tick(60 * 60_000);
    expect(looks).toBe(0);
  });

  it('keeps the queue when its song plays there, and drops it for another song', async () => {
    useSpotifyPlayerStore.setState({ queue: [0, 1, 2].map((n) => ({ track: song(n) })), queueIndex: 0 });
    await open(playing(2));
    expect(store().queueIndex).toBe(2);
    answer = playing(7);
    await tick(10_000);
    expect(store().queue).toEqual([]);
  });

  it('shows an episode with the name of its show', async () => {
    await open(playing(1, {
      item: { uri: 'spotify:episode:e', id: 'e', name: 'Part 1', duration_ms: 9_000_000, images: [{ url: '/e.png' }], show: { name: 'The show' } },
    }));
    expect(store().currentTrack).toMatchObject({ name: 'Part 1', artists: [{ name: 'The show' }], album: { images: [{ url: '/e.png' }] } });
  });

  it('tells the screens about the song, once', async () => {
    const seen = vi.fn();
    const forget = subscribeToFollowedSong(seen);
    await open(playing(1));
    await tick();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen.mock.calls[0][0]).toMatchObject({ isPaused: false, isNewSong: true, durationMs: 200_000 });
    forget();
  });

  describe('its buttons', () => {
    it('Pause and Play go to that device, and show at once', async () => {
      await open(playing(1));
      const pause = togglePlayGlobal();
      expect(store().isPaused).toBe(true);
      await pause;
      answer = playing(1, { is_playing: false });
      await tick(1_000);
      await togglePlayGlobal();
      expect(presses).toEqual(['PUT /pause?device_id=phone', 'PUT /play?device_id=phone']);
      expect(store().isPaused).toBe(false);
      expect(recovery.recover).not.toHaveBeenCalled();
    });

    it('an answer from before the press does not turn the button back', async () => {
      await open(playing(1));
      let late: (r: Response) => void = () => {};
      spotify.mockImplementationOnce(() => new Promise((resolve) => { late = resolve; }));
      lookAgain();
      await togglePlayGlobal();
      late(Response.json(playing(1)));
      await tick();
      expect(store().isPaused).toBe(true);
    });

    it('a press that was not taken goes back, with a word', async () => {
      await open(playing(1));
      pressStatus = 403;
      await togglePlayGlobal();
      expect(store().isPaused).toBe(false);
      expect(useToastStore.getState().toast?.message).toBe("Couldn't pause the song");
    });

    it('Play starts the sound here when the song stood still over there', async () => {
      await open(playing(1, { is_playing: false }));
      expect(store().isPaused).toBe(true);
      expect(getSharedPositionMs()).toBe(40_000);
      player.getCurrentState.mockResolvedValue({ paused: true, track_window: { current_track: song(1) } });
      await togglePlayGlobal();
      expect(presses).toEqual([]);
      expect(recovery.recover).toHaveBeenCalledTimes(1);
      expect(player.togglePlay).toHaveBeenCalledTimes(1);
    });

    it('Next shows the next song at once, and its time runs when it plays', async () => {
      setLiveQueueReader(() => [song(2)]);
      await open(playing(1));
      nextTrackGlobal();
      expect(store().currentTrack.name).toBe('Song 2');
      expect(getSharedPositionMs()).toBe(0);
      answer = playing(2, { progress_ms: 700 });
      await tick(1_000);
      await tick(3_000);
      expect(presses).toEqual(['POST /next?device_id=phone']);
      expect(getSharedPositionMs()).toBeGreaterThan(3_000);
    });

    it('a Next that was not taken brings the song back', async () => {
      setLiveQueueReader(() => [song(2)]);
      await open(playing(1));
      pressStatus = 404;
      nextTrackGlobal();
      await tick();
      expect(store().currentTrack.name).toBe('Song 1');
      expect(useToastStore.getState().toast?.message).toBe("Couldn't change the song");
    });

    it('Back, a seek and the sleep timer go there too', async () => {
      await open(playing(1));
      prevTrackGlobal();
      await tick();
      seekGlobal(90_000);
      expect(getSharedPositionMs()).toBe(90_000);
      await tick();
      await pauseGlobal();
      expect(presses).toEqual([
        'POST /previous?device_id=phone', 'PUT /seek?position_ms=90000&device_id=phone', 'PUT /pause?device_id=phone',
      ]);
    });
  });
});
