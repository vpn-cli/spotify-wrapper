import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import * as spotifyClient from '@/lib/spotifyClient';
import * as actions from '../../playback/globalPlaybackActions';
import * as otherDevice from '../../playback/otherDevice';
import { useOtherDevice } from '../../playback/otherDevice';
import * as keepPlaying from '../../playback/keepPlaying';
import { takePlayTicket } from '../../playback/queueOrder';
import { _forgetNewYearSongForTesting, _forgetSoundForTesting, cancelNewYearSong, hearNewYearSong, loadNewYearSong, readySoundNow, readySoundOnTap, SOUND_AFTER_MS, startNewYearSong, trueNewYearSong } from '../newYearSong';

const SONG = { id: 'song-1', uri: 'spotify:track:song-1', name: 'The song of the dance', duration_ms: 238_000 };
const OWN = { id: 'own-1', uri: 'spotify:track:own-1', name: 'Her own song' };
/** What Spotify's player in the page says. */
let heard: unknown = null;
/** Who listens to the reports of the player. */
const listeners = new Set<(state: unknown) => void>();
const player = {
  getCurrentState: vi.fn(async () => heard),
  activateElement: vi.fn(async () => {}),
  seek: vi.fn(async (_place: number) => {}),
  addListener: vi.fn((name: string, listener: (state: unknown) => void) => void (name === 'player_state_changed' && listeners.add(listener))),
  removeListener: vi.fn((name: string, listener: (state: unknown) => void) => void (name === 'player_state_changed' && listeners.delete(listener))),
};
/** The player sends a report by itself, as it does when something changes. */
const report = (state: unknown) => listeners.forEach((listener) => listener(state));
const listening = () => useSpotifyPlayerStore.setState({ accountTier: 'premium', player, deviceId: 'this-page', currentTrack: OWN, isPaused: false, queue: [], queueIndex: -1 });
/** The dance belongs to the part of the song from 0:46.5 on. */
const FROM = 46_500;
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
  player.seek.mockClear();
  player.addListener.mockClear();
  player.removeListener.mockClear();
  listeners.clear();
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

  it('takes the place of the song from the true report of the player, and not from the late copy of it', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    expect(listeners.size).toBe(1);
    // The song is chosen and loads. Then the player says that it runs. Each report with the place of the start says only "chosen".
    report({ ...playing(FROM), loading: true });
    heard = playing(FROM + 60);
    report(playing(FROM));
    await vi.advanceTimersByTimeAsync(100);
    const clock = (await start)!;
    // The sound comes a moment after the player says so: the song has not begun yet.
    expect(clock()).toBeLessThan(60 - SOUND_AFTER_MS + 100);
    expect(clock()).toBeGreaterThanOrEqual(60 - SOUND_AFTER_MS);

    // One second into the song the player reports its true place.
    await vi.advanceTimersByTimeAsync(900);
    report(playing(FROM + 1_005));
    expect(clock()).toBeCloseTo(1_005, 0);
    // 230 ms later it sends the same place again, as if it were new. From now on its own answer is 230 ms late.
    await vi.advanceTimersByTimeAsync(230);
    report(playing(FROM + 1_005));
    heard = playing(FROM + 1_005);
    expect(clock()).toBeCloseTo(1_235, 0);
    // The film asks again: it gets the true place, not the late answer.
    const later = (await hearNewYearSong())!;
    expect(later()).toBeCloseTo(1_235, 0);

    // Half a minute later the player reports again, and again a late copy follows. The clock stays true.
    await vi.advanceTimersByTimeAsync(29_000);
    report(playing(FROM + 30_235));
    await vi.advanceTimersByTimeAsync(390);
    report(playing(FROM + 30_495));
    expect(clock()).toBeCloseTo(30_625, 0);

    // A weak network stopped the song for 400 ms. The next report of the player is the first one of a new moment: it counts.
    await vi.advanceTimersByTimeAsync(29_610);
    report(playing(FROM + 59_835));
    expect(clock()).toBeCloseTo(59_835, 0);

    // She stops the song: the clock no longer follows the reports. The film asks, and gets nothing.
    report({ ...playing(FROM + 60_000), paused: true });
    heard = { ...playing(FROM + 60_000), paused: true };
    expect(await hearNewYearSong()).toBeNull();
  });

  it('keeps the true report when the player has reported early in the song, and its late copy comes more than a second after that', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    heard = playing(FROM + 20);
    report(playing(FROM));
    await vi.advanceTimersByTimeAsync(100);
    const clock = (await start)!;
    // The sound begins 300 ms after the player said that the song runs. So this is the true place of the song:
    const sounds = Date.now() + 300 - 20 - 100;
    const place = () => Date.now() - sounds;
    // 200 ms into the song the player reports for the first time, 77 ms behind the true place (measured 30 Dec 2026).
    await vi.advanceTimersByTimeAsync(sounds + 277 - Date.now());
    report(playing(FROM + 200));
    expect(clock()).toBeCloseTo(place() - 77, 0);
    // A second later: the true report.
    await vi.advanceTimersByTimeAsync(990);
    report(playing(FROM + place()));
    expect(clock()).toBeCloseTo(place(), 0);
    // 204 ms later the same place again, as if it were new: 1.2 s after the first report. It does not count.
    const told = place();
    await vi.advanceTimersByTimeAsync(204);
    report(playing(FROM + told));
    heard = playing(FROM + told);
    expect(clock()).toBeCloseTo(place(), 0);
    expect((await hearNewYearSong())!()).toBeCloseTo(place(), 0);
    // The song goes on for the whole dance, and the clock with it.
    await vi.advanceTimersByTimeAsync(28_000);
    expect(clock()).toBeCloseTo(place(), 0);
  });

  it('lets the first report that is well into the song correct a report from its very start, which is early', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    report(playing(FROM));
    // The player reports the song 1 ms into its part (measured on 31 Dec 2026: the reports of this start, to the ms).
    const first = Date.now();
    report(playing(FROM + 1));
    heard = playing(FROM + 61);
    await vi.advanceTimersByTimeAsync(100);
    const clock = (await start)!;
    // The clock follows that report for now: the film can begin under her warm-up.
    expect(clock()).toBeCloseTo(Date.now() - first + 1, 0);
    // 0.27 s later the next report, still at the start of the song. It puts the start 58 ms later: later is not truer.
    await vi.advanceTimersByTimeAsync(first + 266 - Date.now());
    report(playing(FROM + 209));
    expect(clock()).toBeCloseTo(267, 0);
    // One second into the song the true report comes: the song is 49 ms behind the report from its start.
    await vi.advanceTimersByTimeAsync(first + 1_058 - Date.now());
    report(playing(FROM + 1_010));
    expect(clock()).toBeCloseTo(1_010, 0);
    // Its late copy does not count.
    await vi.advanceTimersByTimeAsync(199);
    report(playing(FROM + 1_010));
    expect(clock()).toBeCloseTo(1_209, 0);
    // The report at the end of the dance agrees with the true one, and the film gets the same place when it asks.
    await vi.advanceTimersByTimeAsync(first + 30_277 - Date.now());
    report(playing(FROM + 30_229));
    heard = playing(FROM + 30_229);
    expect(clock()).toBeCloseTo(30_229, 0);
    expect((await hearNewYearSong())!()).toBeCloseTo(30_229, 0);
  });

  it('takes the true report for its own start, also when the sound came more than a second after the player said that the song runs', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    heard = playing(FROM + 20);
    report(playing(FROM));
    await vi.advanceTimersByTimeAsync(100);
    const clock = (await start)!;
    // A slow phone: the sound begins 1.2 s after the player said that the song runs. This is the true place of the song:
    const sounds = Date.now() + 1_200 - 20 - 100;
    const place = () => Date.now() - sounds;
    // Until the true report the clock is a guess, and it is far ahead of the song.
    await vi.advanceTimersByTimeAsync(sounds + 1_000 - Date.now());
    expect(clock()).toBeGreaterThan(place() + 800);
    // One second into the song the player reports its true place: the clock of this start follows it.
    // Before, it stayed on its guess, 0.96 s ahead of the song.
    report(playing(FROM + place()));
    expect(await trueNewYearSong(100)).toBe(true);
    expect(clock()).toBeCloseTo(place(), 0);
    await vi.advanceTimersByTimeAsync(900);
    expect(clock()).toBeCloseTo(place(), 0);
    // The film asks again, and gets the same place: nothing is left for a jump.
    heard = playing(FROM + place() - 230);
    expect((await hearNewYearSong())!()).toBeCloseTo(place(), 0);
  });

  it('goes on from the last true place when the song waits for the network, and not from its own early answer', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    heard = playing(FROM + 20);
    report(playing(FROM));
    await vi.advanceTimersByTimeAsync(100);
    const clock = (await start)!;
    // The sound begins 600 ms after the player said that the song runs. This is the true place of the song:
    let sounds = Date.now() + 600 - 20 - 100;
    const place = () => Date.now() - sounds;
    await vi.advanceTimersByTimeAsync(sounds + 1_000 - Date.now());
    report(playing(FROM + place()));
    expect(clock()).toBeCloseTo(place(), 0);
    // A weak network: 300 ms later the player reports that the song loads. The clock stays where it is.
    // Before, it went back to its first answer, 600 ms ahead of the song, and the film jumped there.
    await vi.advanceTimersByTimeAsync(300);
    report({ ...playing(FROM + place()), loading: true });
    expect(clock()).toBeCloseTo(place(), 0);
    await vi.advanceTimersByTimeAsync(100);
    expect(clock()).toBeCloseTo(place(), 0);
    // The song stood still for those 100 ms and goes on: the next report tells the new place, and the clock follows it.
    sounds += 100;
    report(playing(FROM + place()));
    expect(clock()).toBeCloseTo(place(), 0);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(clock()).toBeCloseTo(place(), 0);
  });

  it('tells when the first true report of the player is there, and waits for it no longer than it is told to', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    // Nothing was started: there is nothing to wait for.
    expect(await trueNewYearSong(2_000)).toBe(false);
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    heard = playing(FROM + 20);
    report(playing(FROM));
    await vi.advanceTimersByTimeAsync(100);
    expect(await start).toBeTruthy();
    // The player has only said that the song runs: no true place yet.
    let isTrue: boolean | null = null;
    void trueNewYearSong(2_000).then((answer) => (isTrue = answer));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(isTrue).toBeNull();
    // An old place of this very song, far into it, is not about this start.
    report(playing(91_000));
    await vi.advanceTimersByTimeAsync(100);
    expect(isTrue).toBeNull();
    report(playing(FROM + 1_005));
    await vi.advanceTimersByTimeAsync(50);
    expect(isTrue).toBe(true);
    expect(await trueNewYearSong(2_000)).toBe(true);

    // The next show: no report comes. The wait ends after its time, and at once when the stage closes.
    cancelNewYearSong();
    const again = startNewYearSong();
    await vi.advanceTimersByTimeAsync(300);
    await again;
    isTrue = null;
    void trueNewYearSong(2_000).then((answer) => (isTrue = answer));
    await vi.advanceTimersByTimeAsync(1_900);
    expect(isTrue).toBeNull();
    await vi.advanceTimersByTimeAsync(200);
    expect(isTrue).toBe(false);
    isTrue = null;
    void trueNewYearSong(60_000).then((answer) => (isTrue = answer));
    await vi.advanceTimersByTimeAsync(500);
    cancelNewYearSong();
    await vi.advanceTimersByTimeAsync(100);
    expect(isTrue).toBe(false);
  });

  it('does not take a report about another start of the song for this one', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    // She played this very song before. The player still reports that old place, far into the song.
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    report(playing(91_000));
    heard = playing(FROM + 300);
    await vi.advanceTimersByTimeAsync(100);
    const clock = (await start)!;
    expect(clock()).toBeGreaterThanOrEqual(300);
    expect(clock()).toBeLessThan(400);
    // A report about another song changes nothing either.
    report({ ...playing(FROM + 5_000), track_window: { current_track: OWN } });
    expect(clock()).toBeLessThan(400);
    // The start had not arrived when the player told the old place: nobody moved the song.
    expect(player.seek).not.toHaveBeenCalled();
  });

  it('puts the song back to the place of the dance when Spotify moves it just after its start', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    // Her tap made this page Spotify's device: the song that she heard the last time comes with it, stopped at its old place.
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    report({ ...playing(76_727), paused: true });
    // The start arrives: the song is chosen, and it runs from its place.
    report({ ...playing(FROM), loading: true });
    report(playing(FROM));
    heard = playing(FROM + 20);
    await vi.advanceTimersByTimeAsync(100);
    const clock = (await start)!;
    expect(player.seek).not.toHaveBeenCalled();

    // 0.3 s later the song runs from the old place (measured on 30 Dec 2026). The page gives it the place of the dance.
    await vi.advanceTimersByTimeAsync(300);
    const should = clock();
    expect(should).toBeGreaterThan(0);
    expect(should).toBeLessThan(600);
    heard = playing(76_727);
    report(playing(76_727));
    expect(player.seek).toHaveBeenCalledTimes(1);
    const back = player.seek.mock.calls[0][0];
    expect(back).toBe(Math.round(FROM + should));
    // The dance does not take the old place for the place of the song, and the film that asks gets nothing from it.
    await vi.advanceTimersByTimeAsync(35);
    report(playing(76_727));
    expect(clock()).toBeCloseTo(should + 35, 0);

    // The player tells the place that the page gave: "chosen", no more. 0.4 s later the song sounds from there.
    await vi.advanceTimersByTimeAsync(165);
    report(playing(back));
    expect(clock()).toBeCloseTo(should + 200, 0);
    await vi.advanceTimersByTimeAsync(700);
    report(playing(back + 500));
    // The move and the way back cost the song 0.4 s. The clock tells it, and the film follows the clock.
    expect(clock()).toBeCloseTo(should + 500, 0);
    heard = playing(back + 500);
    expect((await hearNewYearSong())!()).toBeCloseTo(should + 500, 0);

    // Once. A second move is not put back: the dance then goes on without the song, as it did before.
    report(playing(120_000));
    expect(player.seek).toHaveBeenCalledTimes(1);
    expect(clock()).toBeCloseTo(should + 500, 0);
  });

  it('puts the song back as well when Spotify moves it to a place before the dance', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    // Here the song still loads when the start arrives, and no answer has given a clock yet.
    report({ ...playing(FROM), loading: true });
    await vi.advanceTimersByTimeAsync(250);
    report(playing(12_000));
    expect(player.seek).toHaveBeenCalledTimes(1);
    expect(player.seek).toHaveBeenCalledWith(FROM + 250);
    // The song sounds from there: the start of the dance gets its clock.
    heard = playing(FROM + 300);
    await vi.advanceTimersByTimeAsync(100);
    expect(await start).not.toBeNull();
  });

  it('starts the song again at the place of the dance when Spotify stops it just after its start', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    report({ ...playing(FROM), loading: true });
    report(playing(FROM));
    heard = playing(FROM + 20);
    await vi.advanceTimersByTimeAsync(100);
    const clock = (await start)!;
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(1);

    // The page had made itself Spotify's device just before: 1 s into the song the end of that move arrives. The
    // song stands still, at the place where she heard it the last time (measured on 31 Dec 2026).
    await vi.advanceTimersByTimeAsync(1_000);
    const should = clock();
    heard = { ...playing(76_709), paused: true };
    // While it still loads, the player would drop a start.
    report({ ...playing(76_709), paused: true, loading: true });
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(1);
    report({ ...playing(76_709), paused: true });
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(2);
    expect(actions.playTrackGlobal).toHaveBeenLastCalledWith(SONG.uri, undefined, SONG, expect.objectContaining({ positionMs: Math.round(FROM + should), signal: expect.any(AbortSignal) }));
    // A seek cannot bring back a song that stands still.
    expect(player.seek).not.toHaveBeenCalled();
    // The player sends the stop twice. One new start.
    report({ ...playing(76_709), paused: true });
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(2);

    // The song runs again from the place that the page gave it: "chosen", then the true place.
    await vi.advanceTimersByTimeAsync(500);
    report(playing(Math.round(FROM + should)));
    await vi.advanceTimersByTimeAsync(600);
    report(playing(Math.round(FROM + should) + 400));
    heard = playing(Math.round(FROM + should) + 400);
    // The stop and the new start cost the song 0.7 s. The clock tells it, and the film follows the clock.
    expect((await hearNewYearSong())!()).toBeCloseTo(should + 400, 0);

    // Once. A second stop is hers, or the phone's: the dance then goes on without the song.
    report({ ...playing(80_000), paused: true });
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(2);
  });

  it('starts the song again when the song from before comes back in its place, from her own list too', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    withList();
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    expect(actions.playQueueItemGlobal).toHaveBeenCalledTimes(1);
    report(playing(FROM));
    heard = playing(FROM + 20);
    await vi.advanceTimersByTimeAsync(100);
    const clock = (await start)!;
    await vi.advanceTimersByTimeAsync(700);
    const should = clock();
    // Spotify's move ends late, and it brings the song that she heard before, stopped at its place.
    report({ paused: true, loading: false, position: 64_707, track_window: { current_track: OWN } });
    expect(actions.playQueueItemGlobal).toHaveBeenCalledTimes(2);
    expect(actions.playQueueItemGlobal).toHaveBeenLastCalledWith(1, expect.objectContaining({ positionMs: Math.round(FROM + should) }));
    expect(actions.playTrackGlobal).not.toHaveBeenCalled();
  });

  it('takes back the second start too when the show closes while it is on its way, and by itself after five seconds', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    const secondStart = async () => {
      const start = startNewYearSong();
      await vi.advanceTimersByTimeAsync(200);
      report(playing(FROM));
      heard = playing(FROM + 20);
      await vi.advanceTimersByTimeAsync(100);
      await start;
      await vi.advanceTimersByTimeAsync(700);
      heard = { ...playing(76_709), paused: true };
      report(heard);
      return vi.mocked(actions.playTrackGlobal).mock.lastCall![3]!.signal!;
    };
    const closed = await secondStart();
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(2);
    expect(closed.aborted).toBe(false);
    cancelNewYearSong();
    expect(closed.aborted).toBe(true);

    const late = await secondStart();
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(4_900);
    expect(late.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(late.aborted).toBe(true);
  });

  it('starts the song again by itself when the app has dropped her list for the song from before', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    withList();
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    report(playing(FROM));
    heard = playing(FROM + 20);
    await vi.advanceTimersByTimeAsync(100);
    await start;
    await vi.advanceTimersByTimeAsync(700);
    // The song from before is not in her list: the app takes it for a wish from another device, before the dance hears of it.
    useSpotifyPlayerStore.getState().clearQueue();
    report({ paused: true, loading: false, position: 64_707, track_window: { current_track: OWN } });
    expect(actions.playQueueItemGlobal).toHaveBeenCalledTimes(1);
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(1);
  });

  it('leaves the song stopped when she stops it herself in its first seconds', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    report(playing(FROM));
    heard = playing(FROM + 20);
    await vi.advanceTimersByTimeAsync(100);
    await start;
    await vi.advanceTimersByTimeAsync(900);
    report(playing(FROM + 1_000));
    await vi.advanceTimersByTimeAsync(1_000);
    report({ ...playing(FROM + 2_000), paused: true });
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(1);
    expect(player.seek).not.toHaveBeenCalled();
    // The player says it once more, 2.3 s later: the song still stands at that place, and it stays so.
    await vi.advanceTimersByTimeAsync(2_300);
    report({ ...playing(FROM + 2_000), paused: true });
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(1);
  });

  it('leaves another song alone that she has picked in the first seconds, with Next on her headphones', async () => {
    const playing = (position: number, song: object = SONG) => ({ paused: false, loading: false, position, track_window: { current_track: song } });
    const begin = async () => {
      const start = startNewYearSong();
      await vi.advanceTimersByTimeAsync(200);
      report(playing(FROM));
      heard = playing(FROM + 20);
      await vi.advanceTimersByTimeAsync(100);
      await start;
      await vi.advanceTimersByTimeAsync(1_000);
    };
    // Spotify's own next song: the app has no list, so no press of the app tells about it.
    await begin();
    report(playing(300, NEXT));
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(1);
    cancelNewYearSong();

    // A song from her own list: the press takes a ticket, and the song from before the dance may stop on its way.
    listening();
    await begin();
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(2);
    takePlayTicket();
    report({ ...playing(64_707, OWN), paused: true });
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(2);
  });

  it('can still take the second start back when a report from before it arrives late', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    report(playing(FROM));
    heard = playing(FROM + 20);
    await vi.advanceTimersByTimeAsync(100);
    await start;
    await vi.advanceTimersByTimeAsync(900);
    report(playing(FROM + 1_000));
    await vi.advanceTimersByTimeAsync(100);
    heard = { ...playing(76_709), paused: true };
    report(heard);
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(2);
    const second = vi.mocked(actions.playTrackGlobal).mock.lastCall![3]!.signal!;
    await vi.advanceTimersByTimeAsync(100);
    report(playing(FROM + 1_000));
    cancelNewYearSong();
    expect(second.aborted).toBe(true);
  });

  it('does not start the song again before its start has arrived, later than five seconds, or after the show has closed', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    // Her tap made this page Spotify's device: the song from before comes with it, stopped. The start is still on its way.
    report({ paused: true, loading: false, position: 64_707, track_window: { current_track: OWN } });
    report({ ...playing(76_709), paused: true });
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(1);
    report(playing(FROM));
    heard = playing(FROM + 20);
    await vi.advanceTimersByTimeAsync(100);
    await start;
    await vi.advanceTimersByTimeAsync(900);
    report(playing(FROM + 1_000));
    // Six seconds into the song she stops it herself (the button on her headphones).
    await vi.advanceTimersByTimeAsync(5_000);
    report({ ...playing(FROM + 6_000), paused: true });
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(1);

    // A new show, and it is closed 1 s into the song: a stop after that starts nothing.
    const again = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    report(playing(FROM));
    heard = playing(FROM + 20);
    await vi.advanceTimersByTimeAsync(100);
    await again;
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(2);
    const stillListening = [...listeners];
    cancelNewYearSong();
    for (const listener of stillListening) listener({ ...playing(76_709), paused: true });
    expect(actions.playTrackGlobal).toHaveBeenCalledTimes(2);
  });

  it('leaves the song alone when a weak network held it back, and when she moves it herself later', async () => {
    const playing = (position: number) => ({ paused: false, loading: false, position, track_window: { current_track: SONG } });
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    report(playing(FROM));
    heard = playing(FROM + 20);
    await vi.advanceTimersByTimeAsync(100);
    await start;
    await vi.advanceTimersByTimeAsync(900);
    report(playing(FROM + 1_000));
    // The song stood still for 2.5 s: it is behind its place. That is no move. The film asks, and gets the new place.
    await vi.advanceTimersByTimeAsync(3_000);
    report(playing(FROM + 1_500));
    heard = playing(FROM + 1_500);
    expect(player.seek).not.toHaveBeenCalled();
    expect((await hearNewYearSong())!()).toBeCloseTo(1_500, 0);
    // Six seconds after the start she pulls the bar of the song forward. The page does not pull it back.
    await vi.advanceTimersByTimeAsync(2_500);
    report(playing(150_000));
    expect(player.seek).not.toHaveBeenCalled();
  });

  it('stops listening to the player when the stage closes, and when the show starts again', async () => {
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    expect(player.addListener).toHaveBeenCalledTimes(1);
    expect(listeners.size).toBe(1);
    const [, first] = player.addListener.mock.calls[0];
    cancelNewYearSong();
    // Only its own listener: the app itself listens to the same reports.
    expect(player.removeListener).toHaveBeenCalledWith('player_state_changed', first);
    expect(listeners.size).toBe(0);
    await vi.advanceTimersByTimeAsync(100);
    expect(await start).toBeNull();

    const again = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    const once = startNewYearSong();
    await vi.advanceTimersByTimeAsync(200);
    expect(listeners.size).toBe(1);
    cancelNewYearSong();
    expect(listeners.size).toBe(0);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await again).toBeNull();
    expect(await once).toBeNull();
  });

  it('waits a little longer for a song that the player has chosen and that still loads', async () => {
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(1_900);
    // A slow network: after two seconds the song is chosen, but it still loads. It sounds 3.7 s after her tap.
    heard = { paused: false, loading: true, position: FROM + 40, track_window: { current_track: SONG } };
    await vi.advanceTimersByTimeAsync(1_700);
    heard = { paused: false, loading: false, position: FROM + 50, track_window: { current_track: SONG } };
    await vi.advanceTimersByTimeAsync(200);
    // The film gets the song at its start, and does not have to jump to it later.
    expect(await start).not.toBeNull();

    // A song that never gets ready holds the dance for five seconds at the most: then its start is taken back.
    cancelNewYearSong();
    heard = { paused: false, loading: true, position: FROM + 40, track_window: { current_track: SONG } };
    const never = startNewYearSong();
    let answer: unknown = 'waiting';
    void never.then((clock) => (answer = clock));
    await vi.advanceTimersByTimeAsync(4_800);
    expect(answer).toBe('waiting');
    await vi.advanceTimersByTimeAsync(400);
    expect(answer).toBeNull();
    // A song that is not even chosen after two seconds gets no more time.
    heard = null;
    const silent = startNewYearSong();
    answer = 'waiting';
    void silent.then((clock) => (answer = clock));
    await vi.advanceTimersByTimeAsync(2_200);
    expect(answer).toBeNull();
  });

  it('tells where the song is later too, and nothing when she stopped it or chose another song', async () => {
    // This page did not start the song: it is her own choice, and the film leaves it alone.
    heard = { paused: false, position: 91_000, track_window: { current_track: SONG } };
    expect(await hearNewYearSong()).toBeNull();
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await start).toBeNull();
    // The answer counts from the place where the dance began: 0:46.5.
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
    // The place is back at her own song. The song of the dance stays her next song: nothing guesses what Spotify did.
    expect(place()).toBe(0);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(uris()).toEqual([OWN.uri, SONG.uri, NEXT.uri]);
    expect(actions.playQueueItemGlobal).toHaveBeenCalledTimes(1);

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

  it('keeps the song as her next song when Spotify refuses the start, and her own song stays', async () => {
    withList();
    spotify = 'refuses';
    const start = startNewYearSong();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await start).toBeNull();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(place()).toBe(0);
    expect(uris()).toEqual([OWN.uri, SONG.uri, NEXT.uri]);
    // It is never sent again by itself.
    expect(actions.playQueueItemGlobal).toHaveBeenCalledTimes(1);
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
    await vi.advanceTimersByTimeAsync(20_000);
    // It is in her list, so the app does not take it for a song from elsewhere, and her list goes on after it.
    expect(uris()).toEqual([OWN.uri, SONG.uri, NEXT.uri]);
    expect(place()).toBe(1);
  });

  it('does not put the song in twice when she starts the show again after a start that failed', async () => {
    withList();
    spotify = 'never answers';
    const first = startNewYearSong();
    await vi.advanceTimersByTimeAsync(300);
    cancelNewYearSong();
    await vi.advanceTimersByTimeAsync(100);
    expect(await first).toBeNull();
    // A few seconds later she starts the show again: the entry of the first start is used.
    await vi.advanceTimersByTimeAsync(3_600);
    spotify = 'takes it';
    const second = startNewYearSong();
    heard = { paused: false, position: FROM + 90, track_window: { current_track: SONG } };
    await vi.advanceTimersByTimeAsync(300);
    expect(await second).not.toBeNull();
    expect(actions.playQueueItemGlobal).toHaveBeenLastCalledWith(1, automatic);
    expect(uris()).toEqual([OWN.uri, SONG.uri, NEXT.uri]);
    expect(place()).toBe(1);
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
    // The answer comes from the very start of the song: its sound comes a moment later.
    expect((await start)!()).toBeGreaterThanOrEqual(40 - SOUND_AFTER_MS);
  });

  it('goes without the song when Spotify does not know it, and asks again the next time', async () => {
    vi.mocked(spotifyClient.proxyFetch).mockRejectedValueOnce({ status: 404 });
    expect(await loadNewYearSong()).toBeNull();
    expect(await loadNewYearSong()).toEqual(SONG);
    expect(spotifyClient.proxyFetch).toHaveBeenCalledTimes(2);
  });
});
