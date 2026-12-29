import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import * as spotifyClient from '@/lib/spotifyClient';
import * as actions from '../../playback/globalPlaybackActions';
import { useOtherDevice } from '../../playback/otherDevice';
import { _forgetNewYearSongForTesting, _forgetSoundForTesting, hearNewYearSong, loadNewYearSong, readySoundOnTap, startNewYearSong } from '../newYearSong';

const SONG = { id: 'song-1', uri: 'spotify:track:song-1', name: 'The song of the dance', duration_ms: 238_000 };
const OWN = { id: 'own-1', uri: 'spotify:track:own-1', name: 'Her own song' };
/** What Spotify's player in the page says. */
let heard: unknown = null;
const player = { getCurrentState: vi.fn(async () => heard), activateElement: vi.fn(async () => {}) };
const listening = () => useSpotifyPlayerStore.setState({ accountTier: 'premium', player, deviceId: 'this-page', currentTrack: OWN, isPaused: false });

beforeEach(() => {
  vi.useFakeTimers();
  heard = null;
  _forgetNewYearSongForTesting();
  _forgetSoundForTesting();
  player.activateElement.mockClear();
  useOtherDevice.setState({ device: null });
  vi.spyOn(spotifyClient, 'proxyFetch').mockResolvedValue(SONG);
  vi.spyOn(actions, 'playTrackGlobal').mockResolvedValue(undefined);
  listening();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  useSpotifyPlayerStore.setState({ accountTier: 'unknown', player: null, deviceId: null, currentTrack: null, isPaused: true });
});

describe('the song of the dance', () => {
  it('starts as a tap on the song does, and tells the place in the song as soon as it sounds', async () => {
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    expect(actions.playTrackGlobal).toHaveBeenCalledWith(SONG.uri, undefined, SONG, { positionMs: 0 });
    // Her own song still sounds: not yet.
    heard = { paused: false, position: 91_000, track_window: { current_track: OWN } };
    await vi.advanceTimersByTimeAsync(400);
    // She played this very song before: an old answer, far into the song, is not the new start.
    heard = { paused: false, position: 91_000, track_window: { current_track: SONG } };
    await vi.advanceTimersByTimeAsync(300);
    // The song is chosen, but it still loads, or it stands at zero: no sound yet.
    heard = { paused: false, loading: true, position: 120, track_window: { current_track: SONG } };
    await vi.advanceTimersByTimeAsync(200);
    heard = { paused: false, position: 0, track_window: { current_track: SONG } };
    await vi.advanceTimersByTimeAsync(200);
    heard = { paused: false, position: 310, track_window: { current_track: { id: 'other-number', linked_from: { id: SONG.id } } } };
    await vi.advanceTimersByTimeAsync(100);
    const clock = await start;
    const first = clock!();
    expect(first).toBeGreaterThanOrEqual(310);
    expect(first).toBeLessThan(400);
    // The place goes on by itself.
    await vi.advanceTimersByTimeAsync(1_000);
    expect(clock!() - first).toBeGreaterThanOrEqual(990);
    expect(clock!() - first).toBeLessThan(1_100);
  });

  it('tells where the song is later too, and nothing when she stopped it or chose another song', async () => {
    // This page did not start the song: it is her own choice, and the film leaves it alone.
    heard = { paused: false, position: 91_000, track_window: { current_track: SONG } };
    expect(await hearNewYearSong()).toBeNull();
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await start).toBeNull();
    expect((await hearNewYearSong())!()).toBeGreaterThanOrEqual(91_000);
    heard = { paused: true, position: 91_000, track_window: { current_track: SONG } };
    expect(await hearNewYearSong()).toBeNull();
    heard = { paused: false, position: 5_000, track_window: { current_track: OWN } };
    expect(await hearNewYearSong()).toBeNull();
    heard = null;
    expect(await hearNewYearSong()).toBeNull();
  });

  it('gives up after a short wait when the song does not sound, and never throws', async () => {
    const start = startNewYearSong();
    heard = { paused: true, position: 0, track_window: { current_track: SONG } };
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await start).toBeNull();

    player.getCurrentState.mockRejectedValue(new Error('the player is gone'));
    vi.mocked(actions.playTrackGlobal).mockRejectedValue(new Error('no network'));
    const again = startNewYearSong();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await again).toBeNull();
    player.getCurrentState.mockImplementation(async () => heard);
  });

  it('leaves the music alone when it plays on another device, without Premium, or without a player here', async () => {
    useOtherDevice.setState({ device: { id: 'her-phone', name: 'iPhone', hasPlayed: true } });
    expect(await startNewYearSong()).toBeNull();
    useOtherDevice.setState({ device: null });
    useSpotifyPlayerStore.setState({ accountTier: 'free' });
    expect(await startNewYearSong()).toBeNull();
    useSpotifyPlayerStore.setState({ accountTier: 'premium', deviceId: null });
    expect(await startNewYearSong()).toBeNull();
    expect(actions.playTrackGlobal).not.toHaveBeenCalled();
  });

  it('starts no sound by itself when nothing plays, until a tap has made the player ready', async () => {
    useSpotifyPlayerStore.setState({ isPaused: true });
    expect(await startNewYearSong()).toBeNull();
    expect(actions.playTrackGlobal).not.toHaveBeenCalled();

    // A tap before the player is there does nothing yet. The next tap, with the player, makes it ready: once.
    readySoundOnTap();
    readySoundOnTap();
    useSpotifyPlayerStore.setState({ player: null });
    document.dispatchEvent(new Event('click'));
    useSpotifyPlayerStore.setState({ player });
    expect(player.activateElement).not.toHaveBeenCalled();
    document.dispatchEvent(new Event('touchend'));
    document.dispatchEvent(new Event('click'));
    expect(player.activateElement).toHaveBeenCalledTimes(1);

    const start = startNewYearSong();
    heard = { paused: false, position: 40, track_window: { current_track: SONG } };
    await vi.advanceTimersByTimeAsync(200);
    expect((await start)!()).toBeGreaterThanOrEqual(40);
  });

  it('goes without the song when Spotify does not know it, and asks again the next time', async () => {
    vi.mocked(spotifyClient.proxyFetch).mockRejectedValueOnce({ status: 404 });
    expect(await loadNewYearSong()).toBeNull();
    expect(await loadNewYearSong()).toEqual(SONG);
    expect(spotifyClient.proxyFetch).toHaveBeenCalledTimes(2);
  });
});
