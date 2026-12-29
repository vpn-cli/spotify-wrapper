import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import * as spotifyClient from '@/lib/spotifyClient';
import * as actions from '../../playback/globalPlaybackActions';
import * as otherDevice from '../../playback/otherDevice';
import { useOtherDevice } from '../../playback/otherDevice';
import * as keepPlaying from '../../playback/keepPlaying';
import { _forgetNewYearSongForTesting, _forgetSoundForTesting, cancelNewYearSong, hearNewYearSong, loadNewYearSong, readySoundNow, readySoundOnTap, startNewYearSong } from '../newYearSong';

const SONG = { id: 'song-1', uri: 'spotify:track:song-1', name: 'The song of the dance', duration_ms: 238_000 };
const OWN = { id: 'own-1', uri: 'spotify:track:own-1', name: 'Her own song' };
/** What Spotify's player in the page says. */
let heard: unknown = null;
const player = { getCurrentState: vi.fn(async () => heard), activateElement: vi.fn(async () => {}) };
const listening = () => useSpotifyPlayerStore.setState({ accountTier: 'premium', player, deviceId: 'this-page', currentTrack: OWN, isPaused: false, queue: [], queueIndex: -1 });
/** The dance belongs to the part of the song from 0:47 on. */
const FROM = 47_000;
const automatic = expect.objectContaining({ positionMs: FROM, signal: expect.any(AbortSignal) });
const NEXT = { id: 'own-2', uri: 'spotify:track:own-2', name: 'Her next song' };
/** She plays a list of her own: the first song sounds, one more waits. */
const withList = () => useSpotifyPlayerStore.setState({ queue: [{ track: OWN }, { track: NEXT }], queueIndex: 0 });
const uris = () => useSpotifyPlayerStore.getState().queue.map((item) => item.track.uri);
const place = () => useSpotifyPlayerStore.getState().queueIndex;
/** What Spotify does with a start from her list: it takes it, it never answers, or it refuses after a moment. */
let spotify: 'takes it' | 'never answers' | 'refuses' = 'takes it';
/** Like the real start from her list: the place in the list moves at once, and it moves back when the start fails or is taken back. */
async function startFromList(index: number, automatic?: actions.AutomaticStart) {
  const before = place();
  useSpotifyPlayerStore.getState().setQueueIndex(index);
  if (spotify === 'takes it') return;
  await new Promise<void>((resolve) => {
    if (spotify === 'refuses') setTimeout(resolve, 200);
    automatic!.signal!.addEventListener('abort', () => resolve());
  });
  if (place() === index) useSpotifyPlayerStore.getState().setQueueIndex(before);
}

beforeEach(() => {
  vi.useFakeTimers();
  heard = null;
  _forgetNewYearSongForTesting();
  _forgetSoundForTesting();
  player.activateElement.mockClear();
  useOtherDevice.setState({ device: null });
  vi.spyOn(spotifyClient, 'proxyFetch').mockResolvedValue(SONG);
  vi.spyOn(actions, 'playTrackGlobal').mockResolvedValue(undefined);
  spotify = 'takes it';
  vi.spyOn(actions, 'playQueueItemGlobal').mockImplementation(startFromList);
  listening();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  useSpotifyPlayerStore.setState({ accountTier: 'unknown', player: null, deviceId: null, currentTrack: null, isPaused: true, queue: [], queueIndex: -1 });
});

describe('the song of the dance', () => {
  it('starts as a tap on the song does, and tells the place in the song as soon as it sounds', async () => {
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    expect(actions.playTrackGlobal).toHaveBeenCalledWith(SONG.uri, undefined, SONG, automatic);
    expect(actions.playQueueItemGlobal).not.toHaveBeenCalled();
    // Her own song still sounds: not yet.
    heard = { paused: false, position: 91_000, track_window: { current_track: OWN } };
    await vi.advanceTimersByTimeAsync(400);
    // She played this very song before: an old answer, far into the song, is not the new start.
    heard = { paused: false, position: 91_000, track_window: { current_track: SONG } };
    await vi.advanceTimersByTimeAsync(300);
    // The song is chosen, but it still loads, or it stands at its start: no sound yet.
    heard = { paused: false, loading: true, position: FROM + 120, track_window: { current_track: SONG } };
    await vi.advanceTimersByTimeAsync(200);
    heard = { paused: false, position: FROM, track_window: { current_track: SONG } };
    await vi.advanceTimersByTimeAsync(200);
    heard = { paused: false, position: FROM + 310, track_window: { current_track: { id: 'other-number', linked_from: { id: SONG.id } } } };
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
    // The answer counts from the place where the dance began: 0:47.
    const far = (await hearNewYearSong())!();
    expect(far).toBeGreaterThanOrEqual(91_000 - FROM);
    expect(far).toBeLessThan(91_000 - FROM + 200);
    heard = { paused: true, position: 91_000, track_window: { current_track: SONG } };
    expect(await hearNewYearSong()).toBeNull();
    heard = { paused: false, position: 5_000, track_window: { current_track: OWN } };
    expect(await hearNewYearSong()).toBeNull();
    heard = null;
    expect(await hearNewYearSong()).toBeNull();
  });

  it('gives up after a short wait when the song does not sound, and never throws', async () => {
    const start = startNewYearSong();
    heard = { paused: true, position: FROM, track_window: { current_track: SONG } };
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await start).toBeNull();

    player.getCurrentState.mockRejectedValue(new Error('the player is gone'));
    vi.mocked(actions.playTrackGlobal).mockRejectedValue(new Error('no network'));
    const again = startNewYearSong();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await again).toBeNull();
    player.getCurrentState.mockImplementation(async () => heard);
  });

  it('does not wait for a player that never answers', async () => {
    player.getCurrentState.mockReturnValue(new Promise(() => {}));
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await start).toBeNull();
    // The film asks later too: it gets its answer, and goes on without the song.
    const later = hearNewYearSong();
    await vi.advanceTimersByTimeAsync(500);
    expect(await later).toBeNull();
    player.getCurrentState.mockImplementation(async () => heard);
  });

  it('comes into her own list as the next song, so that her list goes on after it', async () => {
    withList();
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(100);
    expect(uris()).toEqual([OWN.uri, SONG.uri, NEXT.uri]);
    expect(actions.playQueueItemGlobal).toHaveBeenCalledWith(1, automatic);
    expect(actions.playTrackGlobal).not.toHaveBeenCalled();
    heard = { paused: false, position: FROM + 200, track_window: { current_track: SONG } };
    expect(place()).toBe(1);
    await vi.advanceTimersByTimeAsync(200);
    expect(await start).not.toBeNull();
    // It sounds: nothing takes it away any more, not the end of the show and not the time limit.
    cancelNewYearSong();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(uris()).toEqual([OWN.uri, SONG.uri, NEXT.uri]);
    expect(vi.mocked(actions.playQueueItemGlobal).mock.calls[0][1]!.signal!.aborted).toBe(false);

    // The Fireworks button starts the show again: the song is there already, and it is not put in twice.
    useSpotifyPlayerStore.setState({ currentTrack: SONG });
    const again = startNewYearSong();
    await vi.advanceTimersByTimeAsync(300);
    expect(uris()).toEqual([OWN.uri, SONG.uri, NEXT.uri]);
    expect(actions.playQueueItemGlobal).toHaveBeenLastCalledWith(1, automatic);
    expect(await again).not.toBeNull();
  });

  it('is taken back when the show closes before it sounds, and by itself after five seconds', async () => {
    withList();
    spotify = 'never answers';
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(300);
    const first = vi.mocked(actions.playQueueItemGlobal).mock.calls[0][1]!.signal!;
    expect(first.aborted).toBe(false);
    // The request is on its way: the app shows the song of the dance as the song of now.
    expect(uris()).toEqual([OWN.uri, SONG.uri, NEXT.uri]);
    expect(place()).toBe(1);
    // The show is closed: the request ends, and the wait ends at once.
    cancelNewYearSong();
    expect(first.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(100);
    expect(await start).toBeNull();
    // The place is back at her own song. Spotify may still have taken the start, so the song stays a moment.
    expect(place()).toBe(0);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(uris()).toEqual([OWN.uri, SONG.uri, NEXT.uri]);
    // It did not play: the song of the dance has left her list, and cannot play later, alone.
    await vi.advanceTimersByTimeAsync(1_000);
    expect(uris()).toEqual([OWN.uri, NEXT.uri]);
    expect(place()).toBe(0);

    // Taken back before the request was sent: Spotify cannot have it, and the song leaves her list at once.
    vi.mocked(actions.playQueueItemGlobal).mockImplementationOnce(() => new Promise(() => {}));
    const early = startNewYearSong();
    await vi.advanceTimersByTimeAsync(100);
    expect(uris()).toEqual([OWN.uri, SONG.uri, NEXT.uri]);
    cancelNewYearSong();
    expect(uris()).toEqual([OWN.uri, NEXT.uri]);
    await vi.advanceTimersByTimeAsync(100);
    expect(await early).toBeNull();

    // Without a list, and nobody closes anything: after five seconds without a sound the start is taken back.
    useSpotifyPlayerStore.setState({ queue: [], queueIndex: -1 });
    const slow = startNewYearSong();
    await vi.advanceTimersByTimeAsync(2_500);
    expect(await slow).toBeNull();
    const second = vi.mocked(actions.playTrackGlobal).mock.calls[0][3]!.signal!;
    expect(second.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(second.aborted).toBe(true);
  });

  it('leaves her list as it was when Spotify refuses the start', async () => {
    withList();
    spotify = 'refuses';
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(100);
    expect(uris()).toEqual([OWN.uri, SONG.uri, NEXT.uri]);
    // A refusal is an answer: the song leaves her list at once, so it cannot be her next song.
    await vi.advanceTimersByTimeAsync(200);
    expect(uris()).toEqual([OWN.uri, NEXT.uri]);
    expect(place()).toBe(0);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await start).toBeNull();
    // Nothing takes anything out later.
    await vi.advanceTimersByTimeAsync(10_000);
    expect(uris()).toEqual([OWN.uri, NEXT.uri]);
  });

  it('takes the song out also when she starts the show again while the first start is still looked at', async () => {
    withList();
    spotify = 'never answers';
    const first = startNewYearSong();
    await vi.advanceTimersByTimeAsync(300);
    cancelNewYearSong();
    await vi.advanceTimersByTimeAsync(100);
    expect(await first).toBeNull();
    // Four seconds later she starts the show again. The song is still in her list, and it is used again.
    await vi.advanceTimersByTimeAsync(3_600);
    const second = startNewYearSong();
    await vi.advanceTimersByTimeAsync(300);
    expect(uris()).toEqual([OWN.uri, SONG.uri, NEXT.uri]);
    expect(place()).toBe(1);
    // The look after the first start does not touch the song while the second start is on its way.
    await vi.advanceTimersByTimeAsync(2_500);
    expect(uris()).toEqual([OWN.uri, SONG.uri, NEXT.uri]);
    expect(await second).toBeNull();
    // The second start is taken back too (five seconds without an answer). Then the song leaves her list.
    await vi.advanceTimersByTimeAsync(2_500);
    expect(place()).toBe(0);
    await vi.advanceTimersByTimeAsync(6_100);
    expect(uris()).toEqual([OWN.uri, NEXT.uri]);
  });

  it('sends no start when the show is closed while it still gets ready', async () => {
    useOtherDevice.setState({ device: { id: 'her-laptop', name: 'Laptop', hasPlayed: true } });
    useSpotifyPlayerStore.setState({ isPaused: true });
    readySoundNow();
    // The fresh look at the other device takes a moment, and she closes the show in that time.
    vi.spyOn(otherDevice, 'lookAtSpotify').mockImplementation(() => new Promise((resolve) => setTimeout(resolve, 600)));
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(300);
    cancelNewYearSong();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await start).toBeNull();
    expect(actions.playTrackGlobal).not.toHaveBeenCalled();
    expect(actions.playQueueItemGlobal).not.toHaveBeenCalled();
  });

  it('keeps the song in her list when Spotify took a start whose answer was lost', async () => {
    withList();
    spotify = 'never answers';
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await start).toBeNull();
    // Five seconds without an answer: the start is taken back, and the place is back at her own song.
    await vi.advanceTimersByTimeAsync(2_100);
    expect(vi.mocked(actions.playQueueItemGlobal).mock.calls[0][1]!.signal!.aborted).toBe(true);
    expect(place()).toBe(0);
    // Spotify had the request, and the song plays now. The player's report moves the place to it.
    useSpotifyPlayerStore.setState({ queueIndex: 1, currentTrack: SONG });
    await vi.advanceTimersByTimeAsync(10_000);
    // It stays in her list, so the app does not take it for a song from elsewhere, and her list goes on after it.
    expect(uris()).toEqual([OWN.uri, SONG.uri, NEXT.uri]);
    expect(place()).toBe(1);
  });

  it('does not start while the app waits to bring back music that a weak network stopped', async () => {
    const waits = vi.spyOn(keepPlaying, 'isRepairWaiting').mockReturnValue(true);
    expect(await startNewYearSong()).toBeNull();
    expect(actions.playTrackGlobal).not.toHaveBeenCalled();
    waits.mockReturnValue(false);
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(100);
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(1);
    cancelNewYearSong();
    await vi.advanceTimersByTimeAsync(100);
    expect(await start).toBeNull();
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

  it('starts here after her tap when the other device is only paused', async () => {
    useOtherDevice.setState({ device: { id: 'her-laptop', name: 'Laptop', hasPlayed: true } });
    useSpotifyPlayerStore.setState({ isPaused: true });
    expect(await startNewYearSong()).toBeNull();
    expect(actions.playTrackGlobal).not.toHaveBeenCalled();
    // Her tap on the button of the greeting.
    readySoundNow();
    const start = startNewYearSong();
    heard = { paused: false, position: FROM + 60, track_window: { current_track: SONG } };
    await vi.advanceTimersByTimeAsync(200);
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(1);
    expect(await start).not.toBeNull();
  });

  it('looks at Spotify once more before her tap takes the music from another device', async () => {
    useOtherDevice.setState({ device: { id: 'her-laptop', name: 'Laptop', hasPlayed: true } });
    useSpotifyPlayerStore.setState({ isPaused: true });
    readySoundNow();
    // "Paused" was old: Play was pressed on the laptop itself, and the fresh look shows it.
    const look = vi.spyOn(otherDevice, 'lookAtSpotify').mockImplementation(async () => {
      useSpotifyPlayerStore.setState({ isPaused: false });
    });
    expect(await startNewYearSong()).toBeNull();
    expect(look).toHaveBeenCalledTimes(1);
    expect(actions.playTrackGlobal).not.toHaveBeenCalled();

    // A look that gets no answer does not hold the dance: after a short wait the page goes by what it knows.
    useSpotifyPlayerStore.setState({ isPaused: true });
    look.mockImplementation(() => new Promise(() => {}));
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(1_300);
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(1);
    cancelNewYearSong();
    await vi.advanceTimersByTimeAsync(100);
    expect(await start).toBeNull();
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
    heard = { paused: false, position: FROM + 40, track_window: { current_track: SONG } };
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
