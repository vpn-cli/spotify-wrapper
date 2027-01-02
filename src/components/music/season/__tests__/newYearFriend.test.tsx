import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetSeasonForTesting } from '@/lib/season';
import * as spotifyClient from '@/lib/spotifyClient';
import * as fireworksModule from '../fireworks';
import { comeInPlace, DANCE_MS, FILM_AHEAD_MS, GLIDE_MOST, JUMP_FROM_MS, JUMP_MS, nextPush, ON_BEAT_MS } from '../FriendDance';
import { FriendCard } from '../FriendCard';
import { _forgetLastStepForTesting, cardStickerPlace, LAND_MS, LAST_STEP, lastStepOnScreen } from '../FriendLanding';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import * as friendModule from '../newYearFriend';
import * as songModule from '../newYearSong';
import * as soundsModule from '../newYearSounds';
import { askForFriend, FRIEND_STICKER, isNewYearThere, useNewYearFriend } from '../newYearFriend';
import { SeasonCard } from '../SeasonCard';
import { SeasonLayer } from '../SeasonLayer';
import { useSeasonStore } from '../seasonStore';

const JAPAN = { name: 'Mika', place: 'Japan', zone: 'Asia/Tokyo' };
/** 1 January 2027, 00:00 in Japan. The clock of the test PC decides which time that is there. */
const MIDNIGHT_IN_JAPAN = Date.parse('2026-12-31T15:00:00Z');
const at = (time: number | Date) => {
  vi.setSystemTime(time);
  _resetSeasonForTesting();
};
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
/** The friend's own sticker, and the dancing Snoopy that stands there for everybody else. */
const stickers = () => document.querySelectorAll(`.mw-pal img[src="${FRIEND_STICKER}"]`).length;
const dancers = () => document.querySelectorAll('img[src$="happy-dance.webp"]').length;
/** Her button under the Snoopys, and a tap on it. */
const go = () => screen.queryByText('Tap for your surprise') as HTMLButtonElement | null;
const tapGo = () => act(async () => void fireEvent.click(go()!));

/** A film as a phone plays it: from its start it runs at its speed, from the place where it was put last. */
function filmOnAPhone() {
  let from = 0;
  let since = 0;
  let speed = 1;
  let isRunning = false;
  let reads = 0;
  /** After a jump the film stands still for this long, as on a slow phone. */
  let jumpTakes = 0;
  const at = () => from + (isRunning ? Math.max(0, Date.now() - since) * speed : 0);
  const put = (ms: number, standsFor = Math.max(0, since - Date.now())) => {
    from = ms;
    since = Date.now() + standsFor;
  };
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async () => {
    since = Date.now();
    isRunning = true;
  });
  vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(() => !isRunning);
  vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'get').mockImplementation(() => {
    reads += 1;
    return at() / 1000;
  });
  const jump = vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'set').mockImplementation((seconds) => put(seconds * 1000, jumpTakes));
  vi.spyOn(HTMLMediaElement.prototype, 'playbackRate', 'get').mockImplementation(() => speed);
  vi.spyOn(HTMLMediaElement.prototype, 'playbackRate', 'set').mockImplementation((next) => {
    put(at());
    speed = next;
  });
  return {
    /** Where the film is, in ms. */
    at,
    jump,
    speed: () => speed,
    /** How often the page has looked at the place of the film. */
    reads: () => reads,
    /** The film is suddenly this much further (or, with a minus, behind): the phone stood still, or the clock of the song got better. */
    push: (ms: number) => put(at() + ms),
    /** From now on the film needs this long to go on after a jump. */
    slowJumps: (ms: number) => void (jumpTakes = ms),
  };
}

/** The song sounds 300 ms after the dance screen came, and it is 250 ms far then. */
function songOfTheDance() {
  let start = 0;
  const song = () => 250 + Date.now() - start;
  vi.spyOn(songModule, 'startNewYearSong').mockImplementation(async () => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    start = Date.now();
    return song;
  });
  const hear = vi.spyOn(songModule, 'hearNewYearSong').mockImplementation(async () => song);
  /** `place`: where the film must be for this song. */
  return { hear, place: () => song() + FILM_AHEAD_MS };
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SEASON', '');
  vi.useFakeTimers();
  localStorage.clear();
  useNewYearFriend.setState({ friend: undefined });
  useSpotifyPlayerStore.setState({ deviceId: null });
  useSeasonStore.setState({ show: 0 });
  // Her small moves before the dance are a second film. Most tests look at the film of the dance alone.
  vi.spyOn(friendModule, 'loadFriendWarmUp').mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  if (vi.isMockFunction(friendModule.loadFriendDance)) vi.mocked(friendModule.loadFriendDance).mockRestore();
  if (vi.isMockFunction(friendModule.loadFriendWarmUp)) vi.mocked(friendModule.loadFriendWarmUp).mockRestore();
  if (vi.isMockFunction(HTMLMediaElement.prototype.pause)) vi.mocked(HTMLMediaElement.prototype.pause).mockRestore();
  if (vi.isMockFunction(HTMLMediaElement.prototype.play)) vi.mocked(HTMLMediaElement.prototype.play).mockRestore();
  for (const name of ['startNewYearSong', 'hearNewYearSong', 'trueNewYearSong'] as const) if (vi.isMockFunction(songModule[name])) vi.mocked(songModule[name]).mockRestore();
  for (const name of ['currentTime', 'paused', 'playbackRate'] as const) {
    const now = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, name);
    if (now?.get && vi.isMockFunction(now.get)) vi.mocked(now.get).mockRestore();
    if (now?.set && vi.isMockFunction(now.set)) vi.mocked(now.set).mockRestore();
  }
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  _resetSeasonForTesting();
});

describe('the friend at New Year', () => {
  it('knows the minute in which the new year begins there', () => {
    expect(isNewYearThere('Asia/Tokyo', new Date(MIDNIGHT_IN_JAPAN - 1000))).toBe(false);
    // The year of this phone is the old one still, whatever the zone of the test PC is.
    const evening = new Date(MIDNIGHT_IN_JAPAN);
    vi.spyOn(evening, 'getFullYear').mockReturnValue(2026);
    expect(isNewYearThere('Asia/Tokyo', evening)).toBe(true);
    vi.spyOn(evening, 'getFullYear').mockReturnValue(2027);
    expect(isNewYearThere('Asia/Tokyo', evening)).toBe(false);
  });

  it('shows the small card from that minute on, while the app is open', async () => {
    vi.spyOn(Date.prototype, 'getFullYear').mockReturnValue(2026);
    at(MIDNIGHT_IN_JAPAN - 90_000);
    useNewYearFriend.setState({ friend: JAPAN });
    render(<FriendCard />);
    await pass(89_000);
    expect(screen.queryByTestId('friend-card')).toBeNull();
    await pass(1_100);
    expect(screen.getByRole('heading').textContent).toBe('Happy New Year Mika!');
    expect(screen.getByText('It’s 2027 in Japan now')).toBeTruthy();
    expect(stickers()).toBe(1);
    vi.mocked(Date.prototype.getFullYear).mockRestore();
  });

  it('shows no card without a friend, and none on the phone of the friend', () => {
    at(MIDNIGHT_IN_JAPAN + 60_000);
    for (const friend of [undefined, null, { name: 'Mika' }]) {
      useNewYearFriend.setState({ friend });
      render(<FriendCard />);
      expect(screen.queryByTestId('friend-card')).toBeNull();
      cleanup();
    }
  });

  it('greets the friend by name in the fireworks and on Home, with the sticker of the friend', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(200, { friend: { name: 'Mika' } })));
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<><SeasonLayer season="newyear" /><SeasonCard season="newyear" /></>);
    await pass(10);
    expect(screen.getByRole('status').textContent).toBe('Happy New YearMika!2027');
    expect(screen.getByRole('heading').textContent).toBe('Happy New Year Mika!');
    expect(vi.mocked(fetch).mock.calls[0]).toEqual(['/api/new-year']);
    // The Snoopys wish first: she is on the Home card, and her own dance comes after the greeting.
    expect(stickers()).toBe(1);
    expect(dancers()).toBe(1);
    expect(screen.queryByTestId('friend-dance')).toBeNull();
  });

  it('waits with the greeting for her tap on the button, then she dances alone, as a film, and the show closes', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(200, { friend: { name: 'Mika' } })));
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const ready = vi.spyOn(songModule, 'readySoundNow');
    const bang = vi.spyOn(soundsModule, 'fireworkBang');
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    // The button has its place from the start, so nothing jumps. It comes when the words have landed.
    await pass(2_000);
    expect(go()!.disabled).toBe(true);
    await pass(300);
    // Spotify's player is not there yet: the button waits for it a little, so that her tap can start the song.
    expect(go()!.disabled).toBe(true);
    act(() => useSpotifyPlayerStore.setState({ deviceId: 'this-page' }));
    expect(go()!.disabled).toBe(false);
    // No tap: the greeting stays, long after the fireworks of everybody else are over.
    await pass(30_000);
    expect(screen.getByRole('status').textContent).toBe('Happy New YearMika!2027');
    expect(screen.queryByTestId('friend-dance')).toBeNull();
    // A tap beside the button does nothing.
    fireEvent.click(screen.getByTestId('midnight-show'));
    expect(screen.queryByTestId('friend-dance')).toBeNull();
    expect(ready).not.toHaveBeenCalled();

    const bangsBefore = bang.mock.calls.length;
    await tapGo();
    // Inside her tap the phone is told that sound is wanted. One firework goes off with the tap: the song needs
    // more than a second until it sounds, and her stage does not open in silence.
    expect(ready).toHaveBeenCalledTimes(1);
    expect(bang.mock.calls.length).toBe(bangsBefore + 1);
    expect(bang.mock.invocationCallOrder.at(-1)).toBeGreaterThan(ready.mock.invocationCallOrder[0]);
    await pass(100);
    const dance = screen.getByTestId('friend-dance');
    expect(dance.querySelector('video')?.getAttribute('src')).toBe('blob:the-film');
    expect(play).toHaveBeenCalledTimes(1);
    expect(dance.querySelector('.mw-pal')).toBeNull();
    expect(go()).toBeNull();
    // The film is 64 beats of the song long.
    expect(DANCE_MS).toBe(64 * 480);
    await pass(DANCE_MS - 400);
    expect(screen.getByTestId('midnight-show')).toBeTruthy();
    await pass(1_200);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    ready.mockRestore();
    bang.mockRestore();
  });

  it('shows her button after six seconds at the latest, also when Spotify has no player here', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue(null);
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(5_900);
    expect(go()!.disabled).toBe(true);
    await pass(200);
    expect(go()!.disabled).toBe(false);
    await tapGo();
    expect(screen.getByTestId('friend-dance')).toBeTruthy();
  });

  it('starts the film at the place of the song, and glides back onto the beat when it has left it a little', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    const film = filmOnAPhone();
    const { hear, place } = songOfTheDance();
    /** How far the film is from its place for the song. */
    const apart = () => film.at() - place();
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    expect(film.jump).not.toHaveBeenCalled();
    await pass(350);
    // The film starts where the song is. It is 250 ms ahead of the true place of the song: see FILM_AHEAD_MS.
    expect(film.jump).toHaveBeenCalledTimes(1);
    expect(FILM_AHEAD_MS).toBe(250);
    expect(Math.abs(apart())).toBeLessThan(5);

    // On the beat: the film runs at its own speed.
    await pass(1_000);
    expect(film.speed()).toBe(1);
    // The player's first true report made the clock of the song better, or the phone dropped pictures: the film is
    // 150 ms late. It does not jump. It runs a little faster until it is there.
    film.push(-150);
    await pass(200);
    expect(film.speed()).toBeCloseTo(1 + GLIDE_MOST, 5);
    await pass(2_500);
    expect(Math.abs(apart())).toBeLessThan(ON_BEAT_MS);
    expect(film.speed()).toBe(1);
    // 150 ms ahead: it runs a little slower.
    film.push(150);
    await pass(200);
    expect(film.speed()).toBeCloseTo(1 - GLIDE_MOST, 5);
    await pass(2_500);
    expect(Math.abs(apart())).toBeLessThan(ON_BEAT_MS);
    expect(film.speed()).toBe(1);
    // Nothing of this was a jump: the eye sees every jump.
    expect(film.jump).toHaveBeenCalledTimes(1);

    // She stops the song in the middle of a glide: the film goes on as it is, at its own speed.
    film.push(-150);
    await pass(200);
    expect(film.speed()).toBeGreaterThan(1);
    hear.mockResolvedValue(null);
    await pass(400);
    expect(film.speed()).toBe(1);
    await pass(2_000);
    expect(apart()).toBeLessThan(-100);
    expect(film.jump).toHaveBeenCalledTimes(1);
    // The show still ends with the dance, and then nothing looks at the film any more.
    await pass(DANCE_MS - 7_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    const reads = film.reads();
    await pass(3_000);
    expect(film.reads()).toBe(reads);
  });

  it('jumps only when the film is far from its place, and glides away what the jump left', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    const film = filmOnAPhone();
    const { place } = songOfTheDance();
    const apart = () => film.at() - place();
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(350);
    expect(film.jump).toHaveBeenCalledTimes(1);

    // The phone stood still: the film is 400 ms late. That is too far for a glide.
    expect(JUMP_FROM_MS).toBeLessThan(400);
    film.push(-400);
    await pass(200);
    expect(film.jump).toHaveBeenCalledTimes(2);
    // It jumps a little past its place, for the time that a jump takes. On this phone a jump takes no time.
    expect(apart()).toBeCloseTo(JUMP_MS, 0);
    // The film is now ahead by that time. No second jump: a second jump is a second jerk.
    await pass(2_500);
    expect(Math.abs(apart())).toBeLessThan(ON_BEAT_MS);
    expect(film.speed()).toBe(1);
    expect(film.jump).toHaveBeenCalledTimes(2);

    // On a slow phone a jump takes 300 ms: after it the film is 260 ms late. Still no second jump.
    film.push(-400);
    await pass(200);
    expect(film.jump).toHaveBeenCalledTimes(3);
    film.push(-300);
    await pass(800);
    expect(film.speed()).toBeGreaterThan(1);
    await pass(4_000);
    expect(Math.abs(apart())).toBeLessThan(ON_BEAT_MS);
    expect(film.jump).toHaveBeenCalledTimes(3);
  });

  it('does not jump again and again on a phone that needs long for a jump: it glides, and the next jump goes further', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    const film = filmOnAPhone();
    const { place } = songOfTheDance();
    const apart = () => film.at() - place();
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(350);
    expect(film.jump).toHaveBeenCalledTimes(1);

    // A slow phone: the film stands still for 450 ms after each jump. The phone stood still: the film is 400 ms late.
    film.slowJumps(450);
    film.push(-400);
    await pass(200);
    expect(film.jump).toHaveBeenCalledTimes(2);
    // After the jump the film is 410 ms behind: too far for a glide at any other time. Before, it jumped again
    // here, and again after that jump, every 0.8 s until the dance ended.
    await pass(700);
    expect(apart()).toBeLessThan(-JUMP_FROM_MS);
    expect(film.jump).toHaveBeenCalledTimes(2);
    expect(film.speed()).toBeCloseTo(1 + GLIDE_MOST, 5);
    await pass(5_000);
    expect(film.jump).toHaveBeenCalledTimes(2);
    expect(Math.abs(apart())).toBeLessThan(ON_BEAT_MS);
    expect(film.speed()).toBe(1);

    // The film knows now how long a jump takes on this phone: the next jump goes that much further, and lands on the beat.
    film.push(-400);
    await pass(200);
    expect(film.jump).toHaveBeenCalledTimes(3);
    await pass(700);
    expect(Math.abs(apart())).toBeLessThan(ON_BEAT_MS);
    expect(film.speed()).toBe(1);
    await pass(3_000);
    expect(film.jump).toHaveBeenCalledTimes(3);
  });

  it('takes back what it learned from a phone that only stood still after a jump: the next jump lands ahead, and that glides away', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    const film = filmOnAPhone();
    const { place } = songOfTheDance();
    const apart = () => film.at() - place();
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(350);
    // The phone stood still: the film is 400 ms late, and jumps. A jump takes no time on this phone.
    film.push(-400);
    await pass(200);
    expect(film.jump).toHaveBeenCalledTimes(2);
    // Just after the jump the phone stands still once more, for 400 ms. To the film that looks like a slow jump.
    await pass(300);
    film.push(-400);
    await pass(6_000);
    expect(film.jump).toHaveBeenCalledTimes(2);
    expect(Math.abs(apart())).toBeLessThan(ON_BEAT_MS);

    // So the next jump goes 400 ms too far. Before, the film jumped again from there, with the same 400 ms, and
    // again, every 0.8 s until the dance ended.
    film.push(-400);
    await pass(200);
    expect(film.jump).toHaveBeenCalledTimes(3);
    expect(apart()).toBeGreaterThan(JUMP_FROM_MS);
    await pass(700);
    expect(film.jump).toHaveBeenCalledTimes(3);
    expect(film.speed()).toBeCloseTo(1 - GLIDE_MOST, 5);
    await pass(5_000);
    expect(film.jump).toHaveBeenCalledTimes(3);
    expect(Math.abs(apart())).toBeLessThan(ON_BEAT_MS);
    expect(film.speed()).toBe(1);
    // It has learned again that a jump takes no time here: the jump after that lands on the beat.
    film.push(-400);
    await pass(200);
    expect(film.jump).toHaveBeenCalledTimes(4);
    expect(Math.abs(apart())).toBeLessThan(ON_BEAT_MS);
  });

  it('takes the dance to the beat of a song that starts after the film', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    const film = filmOnAPhone();
    // No sound in time: the film starts without the song.
    vi.spyOn(songModule, 'startNewYearSong').mockResolvedValue(null);
    const hear = vi.spyOn(songModule, 'hearNewYearSong').mockResolvedValue(null);
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(1_000);
    expect(hear).toHaveBeenCalledTimes(1);
    expect(film.jump).not.toHaveBeenCalled();
    expect(film.speed()).toBe(1);
    // The song begins 2.5 s after the film. After the next look the film goes back to its place for the song.
    await pass(1_500);
    const songStart = Date.now();
    hear.mockResolvedValue(() => Date.now() - songStart);
    await pass(700);
    expect(film.jump).toHaveBeenCalledTimes(1);
    expect(film.at() - (Date.now() - songStart + FILM_AHEAD_MS)).toBeCloseTo(JUMP_MS, 0);
    // The whole dance still plays from there, and then the show closes.
    await pass(DANCE_MS - 1_600);
    expect(screen.getByTestId('midnight-show')).toBeTruthy();
    await pass(2_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    expect(film.jump).toHaveBeenCalledTimes(1);
  });

  it('waits for a film that is still on its way at her tap, and begins it at the place of the song', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    // A slow network, and a phone that has nothing of the film yet: it arrives ten seconds after her tap.
    // Before, the small sticker took its place after six seconds.
    vi.spyOn(friendModule, 'loadFriendDance').mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve('blob:the-film'), 10_000)));
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const jump = vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'set');
    let songStart = 0;
    vi.spyOn(songModule, 'startNewYearSong').mockImplementation(async () => {
      songStart = Date.now();
      return () => Date.now() - songStart;
    });
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(9_900);
    // Her first picture stands and waits: no sticker takes the place of the film.
    expect(play).not.toHaveBeenCalled();
    expect(screen.getByTestId('friend-dance').querySelector('.mw-pal')).toBeNull();
    await pass(200);
    expect(play).toHaveBeenCalledTimes(1);
    // The song is 10 s far: the film begins at its place for that.
    expect(jump.mock.calls[0][0] * 1000).toBeGreaterThanOrEqual(10_000 + FILM_AHEAD_MS);
    expect(jump.mock.calls[0][0] * 1000).toBeLessThan(10_200 + FILM_AHEAD_MS);
    expect(screen.getByTestId('friend-dance').querySelector('.mw-pal')).toBeNull();
  });

  it('lets her sticker dance when the film is not there twelve seconds after her tap', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockReturnValue(new Promise(() => {}));
    vi.spyOn(songModule, 'startNewYearSong').mockResolvedValue(null);
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(11_900);
    expect(screen.getByTestId('friend-dance').querySelector('.mw-pal')).toBeNull();
    await pass(200);
    expect(screen.getByTestId('friend-dance').querySelectorAll(`.mw-pal img[src="${FRIEND_STICKER}"]`).length).toBe(1);
    // Her sticker dances its own dance, and the show closes after it.
    await pass(14_300);
    expect(screen.getByTestId('midnight-show')).toBeTruthy();
    await pass(900);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
  });

  it('lets her stand still on her stage until the song is on its way, and then she warms up until the film of the dance runs', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    vi.mocked(friendModule.loadFriendWarmUp).mockResolvedValue('blob:the-small-moves');
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const jump = vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'set');
    // Spotify needs two seconds until the player says that the song runs. The sound comes 400 ms after that, and
    // the player's first true report 1.2 s after its word.
    let sounds = 0;
    vi.spyOn(songModule, 'startNewYearSong').mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      sounds = Date.now() + 400;
      return () => Date.now() - sounds;
    });
    vi.spyOn(songModule, 'trueNewYearSong').mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1_200));
      return true;
    });
    vi.spyOn(songModule, 'hearNewYearSong').mockResolvedValue(null);
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(50);
    const [film, moves] = [...screen.getByTestId('friend-dance').querySelectorAll('video')];
    // At once: her warm-up is there, at its first picture, and nothing plays. She stands still while the song gets ready.
    expect(moves.getAttribute('src')).toBe('blob:the-small-moves');
    expect(play.mock.contexts).toEqual([]);
    expect(moves.hasAttribute('data-off')).toBe(false);
    // The player says that the song runs. Its sound comes a moment later: her warm-up waits for that moment.
    await pass(2_050);
    expect(play.mock.contexts).toEqual([]);
    await pass(250);
    expect(play.mock.contexts).toEqual([moves]);
    // The player's word is early: the film of the dance still waits, for the true place.
    await pass(800);
    expect(play.mock.contexts).toEqual([moves]);
    // The true report is there: the film of the dance begins at the place of the song, 800 ms into it, and the
    // small moves stop and go.
    await pass(100);
    expect(play.mock.contexts).toEqual([moves, film]);
    expect(jump.mock.contexts).toEqual([film]);
    expect(jump.mock.calls[0][0] * 1000).toBeGreaterThanOrEqual(800 + FILM_AHEAD_MS);
    expect(jump.mock.calls[0][0] * 1000).toBeLessThan(900 + FILM_AHEAD_MS);
    expect(moves.hasAttribute('data-off')).toBe(true);
    expect(pause.mock.contexts).toEqual([moves]);
    // The dance ends with its song: 64 beats after the first beat of the song.
    await pass(sounds + DANCE_MS - FILM_AHEAD_MS - Date.now() - 300);
    expect(screen.getByTestId('midnight-show')).toBeTruthy();
    await pass(1_300);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
  });

  /**
   * Her tap, on a phone where her warm-up is a film of its own, which runs from the moment at which it is started.
   * The player says "the song runs" 2 s after her tap, the sound comes 400 ms after that word, and the player's
   * first true report `trueAfter` ms after that word. `warmUpComesAfter`: the film of her warm-up arrives this
   * long after her tap (a weak network).
   */
  const tapWithAWarmUpOfItsOwn = async (trueAfter: number, warmUpComesAfter = 0) => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    vi.mocked(friendModule.loadFriendWarmUp).mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve('blob:the-small-moves'), warmUpComesAfter)));
    const film = filmOnAPhone();
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    let warmSince = Infinity;
    const playFilm = vi.mocked(HTMLMediaElement.prototype.play).getMockImplementation()!;
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementation(async function (this: HTMLMediaElement) {
      if (this.classList.contains('mw-dance-warm')) warmSince = Date.now();
      else await playFilm.call(this);
    });
    vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'get').mockImplementation(function (this: HTMLMediaElement) {
      return (this.classList.contains('mw-dance-warm') ? Math.max(0, Date.now() - warmSince) : film.at()) / 1000;
    });
    vi.spyOn(songModule, 'startNewYearSong').mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      const sounds = Date.now() + 400;
      return () => Date.now() - sounds;
    });
    vi.spyOn(songModule, 'trueNewYearSong').mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, trueAfter));
      return true;
    });
    vi.spyOn(songModule, 'hearNewYearSong').mockResolvedValue(null);
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(2_000 + trueAfter + 100);
    const stage = screen.getByTestId('friend-dance');
    const [dance, moves] = [...stage.querySelectorAll('video')];
    return { film, pause, dance, moves, light: () => stage.querySelector('.mw-dance-flash') };
  };

  it('lets the film of the dance take over while both films show her start pose, and she springs into the dance on the beat', async () => {
    const { film, pause, dance, moves, light } = await tapWithAWarmUpOfItsOwn(1_200);
    // The film of the dance runs, before its beat 3: it is in the middle of a move. Her warm-up still lies over it.
    expect(film.at()).toBeGreaterThan(800 + FILM_AHEAD_MS);
    expect(film.at()).toBeLessThan(3 * 480);
    expect(moves.hasAttribute('data-off')).toBe(false);
    // Beat 3 of the film: she stands in her start pose there. Her warm-up began 300 ms after the player's word, with
    // the sound of the song, and has come to the same pose. The film of the dance takes over: no light, no push,
    // and the picture of the warm-up did not go back.
    await pass(3 * 480 + 60 - film.at());
    expect(moves.hasAttribute('data-off')).toBe(true);
    expect(moves.hasAttribute('data-pull')).toBe(false);
    expect(pause.mock.contexts).toEqual([moves]);
    expect(dance.hasAttribute('data-in')).toBe(false);
    expect(light()).toBeNull();
    // She crouches and springs. Just before beat 4: still no light.
    await pass(comeInPlace(1_050) - film.at() - 40);
    expect(dance.hasAttribute('data-in')).toBe(false);
    expect(light()).toBeNull();
    // On beat 4 she lands in the dance: the large push and the full light.
    await pass(100);
    expect(film.at()).toBeLessThan(4 * 480 + 60);
    expect(dance.getAttribute('data-in')).toBe('1');
    expect(dance.hasAttribute('data-soft')).toBe(false);
    expect(light()!.hasAttribute('data-soft')).toBe(false);
    // Beat 5: the next push, as in every dance.
    await pass(5 * 480 + 60 - film.at());
    expect(dance.getAttribute('data-in')).toBe('0');
  });

  it('does not let the film of the dance take over in the middle of her crouch: a film that is ready late comes in with the cut', async () => {
    // A slow phone: the true report comes 1.9 s after the player's word, and the film of the dance begins after its beat 3.5,
    // where she is on her way down already.
    const { film, dance, moves, light } = await tapWithAWarmUpOfItsOwn(1_900);
    expect(film.at()).toBeGreaterThan(3.55 * 480);
    expect(film.at()).toBeLessThan(4 * 480 - 60);
    expect(moves.hasAttribute('data-off')).toBe(false);
    expect(dance.hasAttribute('data-in')).toBe(false);
    // Just before beat 4: her warm-up is still there, and its picture has gone back a little.
    await pass(4 * 480 - 60 - film.at());
    expect(moves.hasAttribute('data-off')).toBe(false);
    expect(moves.hasAttribute('data-pull')).toBe(true);
    await pass(100);
    expect(moves.hasAttribute('data-off')).toBe(true);
    expect(dance.getAttribute('data-in')).toBe('1');
    expect(light()).toBeTruthy();
  });

  it('does not let her stand still for longer than 2.5 s after her tap, when the song takes long', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    vi.mocked(friendModule.loadFriendWarmUp).mockResolvedValue('blob:the-small-moves');
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    // A weak network: the player says only 4 s after her tap that the song runs.
    vi.spyOn(songModule, 'startNewYearSong').mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 4_000));
      const sounds = Date.now() + 400;
      return () => Date.now() - sounds;
    });
    vi.spyOn(songModule, 'trueNewYearSong').mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1_200));
      return true;
    });
    vi.spyOn(songModule, 'hearNewYearSong').mockResolvedValue(null);
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(2_400);
    const [, moves] = [...screen.getByTestId('friend-dance').querySelectorAll('video')];
    expect(play.mock.contexts).toEqual([]);
    await pass(200);
    expect(play.mock.contexts).toEqual([moves]);
    // The song's word comes later: her warm-up goes on, and is not started a second time.
    await pass(2_000);
    expect(play.mock.contexts).toEqual([moves]);
    expect(moves.hasAttribute('data-off')).toBe(false);
  });

  it('brings the dance in with one cut on a beat of the film, when her warm-up is not in its start pose yet', async () => {
    // The film of her warm-up arrives 2.7 s after her tap, on a weak network: it begins 3 s after the tap, and she
    // still stretches when the film of the dance is at its beat 3.
    const { film, pause, dance, moves } = await tapWithAWarmUpOfItsOwn(1_200, 2_700);
    // The film of the dance runs, from the place of the song: it is in the middle of a move, between two beats.
    // Her small moves still lie over it. Before, the dance faded in here, and two of her stood on the stage.
    expect(film.at()).toBeGreaterThan(800 + FILM_AHEAD_MS);
    expect(film.at()).toBeLessThan(4 * 480 - 100);
    expect(moves.hasAttribute('data-off')).toBe(false);
    expect(moves.hasAttribute('data-pull')).toBe(false);
    expect(dance.hasAttribute('data-in')).toBe(false);
    expect(screen.getByTestId('friend-dance').querySelector('.mw-dance-flash')).toBeNull();
    // Just before beat 4 of the film: still her small moves. Their picture has gone back a little: she winds up.
    await pass(comeInPlace(1_050) - film.at() - 40);
    expect(moves.hasAttribute('data-off')).toBe(false);
    expect(moves.hasAttribute('data-pull')).toBe(true);
    // On the beat: one cut. The small moves stop, the dance is there, and the stage lights up.
    await pass(100);
    expect(film.at()).toBeLessThan(4 * 480 + 60);
    expect(moves.hasAttribute('data-off')).toBe(true);
    expect(dance.hasAttribute('data-in')).toBe(true);
    expect(screen.getByTestId('friend-dance').querySelector('.mw-dance-flash')).toBeTruthy();
    expect(pause.mock.contexts).toEqual([moves]);
    // A film that is ready later comes in on the next beat, never between two beats.
    expect(comeInPlace(1_050)).toBe(4 * 480 - 20);
    expect(comeInPlace(1_900)).toBe(5 * 480 - 20);
    expect(comeInPlace(2_300)).toBe(6 * 480 - 20);

    // The dance comes in with the large push and the full light, though beat 4 has no clap.
    const light = () => screen.getByTestId('friend-dance').querySelector('.mw-dance-flash');
    const firstLight = light();
    expect(dance.getAttribute('data-in')).toBe('1');
    expect(dance.hasAttribute('data-soft')).toBe(false);
    expect(firstLight!.hasAttribute('data-soft')).toBe(false);
    // Then a push on each beat of the song. Beat 5 has the clap: the large push, and the stage lights up.
    await pass(5 * 480 - film.at() - 80);
    expect(dance.getAttribute('data-in')).toBe('1');
    expect(light()).toBe(firstLight);
    await pass(160);
    expect(dance.getAttribute('data-in')).toBe('0');
    expect(dance.hasAttribute('data-soft')).toBe(false);
    const secondLight = light();
    expect(secondLight).not.toBe(firstLight);
    expect(secondLight!.hasAttribute('data-soft')).toBe(false);
    // Beat 6 has the low drum alone: the small push, and a faint light.
    await pass(480);
    expect(dance.getAttribute('data-in')).toBe('1');
    expect(dance.hasAttribute('data-soft')).toBe(true);
    expect(light()).not.toBe(secondLight);
    expect(light()!.hasAttribute('data-soft')).toBe(true);
    // Beat 7: the clap again.
    await pass(480);
    expect(dance.getAttribute('data-in')).toBe('0');
    expect(dance.hasAttribute('data-soft')).toBe(false);
    expect(light()!.hasAttribute('data-soft')).toBe(false);
    expect(nextPush(1_900)).toEqual({ place: 5 * 480 - 20, isClap: true });
    expect(nextPush(5 * 480 - 20)).toEqual({ place: 6 * 480 - 20, isClap: false });
    expect(nextPush(6 * 480 + 50)).toEqual({ place: 7 * 480 - 20, isClap: true });
    // No push while she is in the air for her big jump. The last one, a large one, is on beat 60, where she stands again.
    expect(nextPush(56 * 480)).toEqual({ place: 57 * 480 - 20, isClap: true });
    expect(nextPush(57 * 480)).toEqual({ place: 60 * 480 - 20, isClap: true });
    expect(nextPush(59 * 480)).toEqual({ place: 60 * 480 - 20, isClap: true });
    expect(nextPush(60 * 480)).toBeNull();
  });

  it('shows her first picture when the small moves cannot play, and starts none after the stage has closed', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    vi.mocked(friendModule.loadFriendWarmUp).mockResolvedValue('blob:the-small-moves');
    // This phone lets the small moves not start, and the film of the dance does start.
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
      return this.classList.contains('mw-dance-warm') ? Promise.reject(new DOMException('not allowed', 'NotAllowedError')) : Promise.resolve();
    });
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(songModule, 'startNewYearSong').mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      return null;
    });
    vi.spyOn(songModule, 'hearNewYearSong').mockResolvedValue(null);
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(50);
    const [film, moves] = [...screen.getByTestId('friend-dance').querySelectorAll('video')];
    // Her first picture stands on the stage while the song gets ready. Nothing has been asked to play.
    expect(screen.getByTestId('friend-dance').querySelector('img.mw-dance-film')).toBeTruthy();
    expect(play.mock.contexts).toEqual([]);
    // No song comes: her warm-up is asked to play, at once. The film that did not start is not in the way of her
    // first picture.
    await pass(2_100);
    expect(moves.hasAttribute('data-off')).toBe(true);
    // Both films are asked in the same moment: the film of the dance plays without a song.
    expect(play.mock.contexts).toHaveLength(2);
    expect(new Set(play.mock.contexts)).toEqual(new Set([moves, film]));
    expect(screen.getByTestId('friend-dance').querySelector('.mw-pal')).toBeNull();
    await act(async () => void fireEvent.keyDown(window, { key: 'Escape' }));
    cleanup();

    // The small moves arrive after the stage has closed: nothing plays any more.
    play.mockClear();
    pause.mockClear();
    vi.mocked(friendModule.loadFriendWarmUp).mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve('blob:the-small-moves'), 500)));
    localStorage.clear();
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(100);
    await act(async () => void fireEvent.keyDown(window, { key: 'Escape' }));
    await pass(1_000);
    expect(play).not.toHaveBeenCalled();
    expect(pause).not.toHaveBeenCalled();
  });

  it('keeps the screen on while she dances, and lets it go after the dance', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const lock = { released: false, release: vi.fn(async () => void (lock.released = true)) };
    const request = vi.fn(async () => lock);
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
    try {
      at(new Date(2027, 0, 1, 0, 0, 1));
      render(<SeasonLayer season="newyear" />);
      await pass(6_100);
      // The greeting waits for her as long as she likes: only the dance holds the screen.
      expect(request).not.toHaveBeenCalled();
      await tapGo();
      await pass(100);
      expect(request).toHaveBeenCalledTimes(1);
      expect(request).toHaveBeenCalledWith('screen');
      expect(lock.release).not.toHaveBeenCalled();
      await pass(DANCE_MS + 1_000);
      expect(screen.queryByTestId('midnight-show')).toBeNull();
      expect(lock.release).toHaveBeenCalledTimes(1);
    } finally {
      delete (navigator as { wakeLock?: unknown }).wakeLock;
    }
  });

  it('ends the dance when she leaves the app in the middle of it: no still picture waits for her', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(songModule, 'startNewYearSong').mockResolvedValue(null);
    vi.spyOn(songModule, 'hearNewYearSong').mockResolvedValue(null);
    const visible = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    // The greeting stays when the app goes to the back: only the dance ends.
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    await pass(1_000);
    expect(go()).toBeTruthy();
    await tapGo();
    await pass(5_000);
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('friend-dance')).toBeTruthy();
    // A call takes her out of the app, 25 seconds before the end of the film.
    visible.mockReturnValue('hidden');
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    await pass(1_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    // She comes back: no film starts by itself.
    visible.mockReturnValue('visible');
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('friend-dance')).toBeNull();
  });

  it('lets her sticker dance on the stage when the film cannot play or did not load', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    const film = vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    // A phone that saves power lets no film start by itself.
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new DOMException('not allowed', 'NotAllowedError'));
    for (const loaded of ['blob:the-film', null]) {
      film.mockResolvedValue(loaded);
      at(new Date(2027, 0, 1, 0, 0, 1));
      localStorage.clear();
      render(<SeasonLayer season="newyear" />);
      await pass(6_100);
      await tapGo();
      await pass(100);
      expect(screen.getByTestId('friend-dance').querySelectorAll(`.mw-pal img[src="${FRIEND_STICKER}"]`).length).toBe(1);
      expect(screen.getByTestId('friend-dance').querySelector('video')).toBeNull();
      // The sticker has its own, shorter dance: the stage does not wait for the length of the film.
      await pass(14_300);
      expect(screen.getByTestId('midnight-show')).toBeTruthy();
      await pass(900);
      expect(screen.queryByTestId('midnight-show')).toBeNull();
      cleanup();
    }
  });

  it('dances without the song when Spotify never answers, and the show still ends', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(songModule, 'startNewYearSong').mockReturnValue(new Promise(() => {}));
    vi.spyOn(songModule, 'hearNewYearSong').mockResolvedValue(null);
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(7_600);
    expect(play).not.toHaveBeenCalled();
    await pass(200);
    expect(play).toHaveBeenCalledTimes(1);
    await pass(DANCE_MS);
    expect(screen.getByTestId('midnight-show')).toBeTruthy();
    await pass(800);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
  });

  it('waits for a song that sounds late after a look at Spotify: the film begins at its place, and does not jump', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    const film = filmOnAPhone();
    // Another device was known: the look at Spotify took 0.8 s, and the song sounded 4.8 s after its request,
    // 5.6 s after her tap. Before, the film had begun without the song at 5.2 s, and jumped back to it.
    let songStart = 0;
    const song = () => Date.now() - songStart;
    vi.spyOn(songModule, 'startNewYearSong').mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5_600));
      songStart = Date.now();
      return song;
    });
    vi.spyOn(songModule, 'hearNewYearSong').mockImplementation(async () => song);
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(5_500);
    expect(film.at()).toBe(0);
    expect(film.jump).not.toHaveBeenCalled();
    await pass(200);
    // The film begins with the song, at the place of the song. That is its only move to a place.
    expect(film.jump).toHaveBeenCalledTimes(1);
    expect(Math.abs(film.at() - (song() + FILM_AHEAD_MS))).toBeLessThan(5);
    await pass(6_000);
    expect(film.jump).toHaveBeenCalledTimes(1);
    expect(Math.abs(film.at() - (song() + FILM_AHEAD_MS))).toBeLessThan(ON_BEAT_MS);
  });

  it('closes the stage eight seconds after the length of the dance at the latest, whatever waits', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    // A first beat that is set far too late: the film would wait a minute for it.
    const beat = vi.spyOn(songModule, 'firstBeatMs').mockReturnValue(60_000);
    vi.spyOn(songModule, 'startNewYearSong').mockResolvedValue(() => 0);
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(DANCE_MS + 7_900);
    expect(play).not.toHaveBeenCalled();
    expect(screen.getByTestId('midnight-show')).toBeTruthy();
    await pass(700);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    beat.mockRestore();
  });

  it('listens for her taps only while the look of the night is there', async () => {
    const taps = () => vi.mocked(document.addEventListener).mock.calls.filter(([name]) => name === 'touchend').length;
    const ended = () => vi.mocked(document.removeEventListener).mock.calls.filter(([name]) => name === 'touchend').length;
    vi.spyOn(document, 'addEventListener');
    vi.spyOn(document, 'removeEventListener');
    // Nobody is greeted by name: no listener for the sounds.
    useNewYearFriend.setState({ friend: null });
    at(new Date(2027, 0, 1, 0, 0, 1));
    const other = render(<SeasonLayer season="newyear" />);
    await pass(100);
    expect(taps()).toBe(0);
    other.unmount();
    // For her: one for the sounds of the night and one for Spotify's player. Both end with the look.
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    localStorage.clear();
    const hers = render(<SeasonLayer season="newyear" />);
    await pass(100);
    expect(taps()).toBe(2);
    expect(ended()).toBe(0);
    hers.unmount();
    expect(ended()).toBe(2);
    vi.mocked(document.addEventListener).mockRestore();
    vi.mocked(document.removeEventListener).mockRestore();
  });

  it('lets the fireworks last for her wait, also when her name comes after they began', async () => {
    let answer: (found: Response) => void = () => {};
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));
    const fireworks = vi.spyOn(fireworksModule, 'runFireworks');
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(3_000);
    // Nobody is greeted by name yet: the fireworks of everybody, 11.5 s.
    expect(fireworks.mock.calls.map((call) => call[2])).toEqual([11_500]);
    await act(async () => answer(reply(200, { friend: { name: 'Mika' } })));
    await pass(10);
    // Her name is there: they begin again, for as long as the greeting may wait for her tap.
    expect(fireworks.mock.calls.map((call) => call[2])).toEqual([11_500, 45_000]);
    await pass(30_000);
    expect(go()!.disabled).toBe(false);
    // They stop when her dance begins.
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue(null);
    await tapGo();
    expect(fireworks).toHaveBeenCalledTimes(2);
    fireworks.mockRestore();
  });

  it('closes a show that has begun to fade when her name comes in that moment, and then begins her own show', async () => {
    let answer: (found: Response) => void = () => {};
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(14_100);
    expect(screen.getByTestId('midnight-show').getAttribute('data-leaving')).toBe('true');
    await act(async () => answer(reply(200, { friend: { name: 'Mika' } })));
    await pass(500);
    // It did not stay there without a picture, in front of the app: it closed, and the show for her came in its place.
    expect(screen.getByTestId('midnight-show').getAttribute('data-leaving')).not.toBe('true');
    expect(screen.queryByRole('status')?.textContent).toBe('Happy New YearMika!2027');
    await pass(6_100);
    expect(go()).toBeTruthy();
  });

  it('keeps the dance for the friend: nobody else gets it, and only Escape closes it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(200, { friend: null })));
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(13_900);
    expect(screen.queryByTestId('friend-dance')).toBeNull();
    expect(screen.getByTestId('midnight-show')).toBeTruthy();
    await pass(700);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    cleanup();

    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue(null);
    localStorage.clear();
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    expect(screen.getByTestId('friend-dance')).toBeTruthy();
    // The first show stays under a tap. Escape closes it at once, and a song on its way is taken back.
    const takeBack = vi.spyOn(songModule, 'cancelNewYearSong');
    await act(async () => screen.getByTestId('midnight-show').click());
    expect(screen.getByTestId('friend-dance')).toBeTruthy();
    expect(takeBack).not.toHaveBeenCalled();
    await act(async () => void fireEvent.keyDown(window, { key: 'Escape' }));
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    expect(takeBack).toHaveBeenCalledTimes(1);
    takeBack.mockRestore();
  });

  it('shows no dance without motion: then she stands between the Snoopys', async () => {
    vi.mocked(window.matchMedia).mockImplementation((query) => ({ matches: query.includes('reduce'), media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }));
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    expect(screen.queryByTestId('friend-dance')).toBeNull();
    expect(go()).toBeNull();
    expect(stickers()).toBe(1);
    await pass(8_500);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    vi.mocked(window.matchMedia).mockImplementation((query) => ({ matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }));
  });

  it('gives no name, and does not break, when the answer has a wrong shape', async () => {
    for (const body of [{ friend: 'Mika' }, { friend: 7 }, { friend: { name: 0 } }, { friend: [] }, 'Mika', null]) {
      useNewYearFriend.setState({ friend: undefined });
      vi.stubGlobal('fetch', vi.fn(async () => reply(200, body)));
      at(new Date(2027, 0, 1, 0, 0, 1));
      localStorage.clear();
      render(<><SeasonLayer season="newyear" /><SeasonCard season="newyear" /></>);
      await pass(10);
      expect(useNewYearFriend.getState().friend).toBeNull();
      expect(screen.getByRole('status').textContent).toBe('Happy New Year2027');
      expect(screen.getByRole('heading').textContent).toBe('Happy New Year 2027');
      cleanup();
    }
  });

  it('gives the Fireworks button only to the two people who get the name', () => {
    at(new Date(2027, 0, 20, 21, 0));
    for (const [friend, buttons] of [[undefined, 0], [null, 0], [JAPAN, 1], [{ name: 'Mika' }, 1]] as const) {
      useNewYearFriend.setState({ friend });
      const { unmount } = render(<SeasonCard season="newyear" />);
      expect(screen.queryAllByText('Fireworks')).toHaveLength(buttons);
      unmount();
    }
  });

  it('greets by name on the phone of the other person too', async () => {
    useNewYearFriend.setState({ friend: JAPAN });
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<><SeasonLayer season="newyear" /><SeasonCard season="newyear" /></>);
    expect(screen.getByRole('status').textContent).toBe('Happy New YearMika!2027');
    expect(screen.getByRole('heading').textContent).toBe('Happy New Year Mika!');
    expect(stickers()).toBe(1);
  });

  it('asks only at New Year, and asks again after a minute when there was no answer', async () => {
    const ask = vi.fn().mockRejectedValueOnce(new TypeError('no network')).mockResolvedValueOnce(reply(503, {})).mockResolvedValue(reply(200, { friend: null }));
    vi.stubGlobal('fetch', ask);
    at(new Date(2026, 11, 25, 12));
    render(<SeasonLayer season="christmas" />);
    await pass(200_000);
    expect(ask).not.toHaveBeenCalled();
    cleanup();

    const stop = askForFriend();
    await pass(10);
    expect(ask).toHaveBeenCalledTimes(1);
    await pass(60_000);
    expect(useNewYearFriend.getState().friend).toBeUndefined();
    await pass(60_000);
    expect(useNewYearFriend.getState().friend).toBeNull();
    await pass(600_000);
    expect(ask).toHaveBeenCalledTimes(3);
    stop();
  });

  it('loads her picture and her films as soon as the name is known, and nothing for anybody else', async () => {
    const loaded: string[] = [];
    const films = () => vi.mocked(fetch).mock.calls.map(([file]) => String(file)).filter((file) => file.endsWith('.mp4'));
    vi.stubGlobal('Image', class { set src(value: string) { loaded.push(value); } });
    vi.stubGlobal('fetch', vi.fn(async () => reply(200, { friend: null })));
    let stop = askForFriend();
    await pass(10);
    expect(loaded).toEqual([]);
    expect(films()).toEqual([]);
    stop();

    useNewYearFriend.setState({ friend: undefined });
    friendModule._forgetFriendDanceForTesting();
    vi.stubGlobal('fetch', vi.fn(async () => reply(200, { friend: JAPAN })));
    stop = askForFriend();
    await pass(10);
    expect(loaded).toEqual([FRIEND_STICKER]);
    expect(films()).toEqual([friendModule.FRIEND_DANCE, friendModule.FRIEND_WARM_UP]);
    stop();
  });

  it('asks again when the login could not be renewed without a network, and stops when nobody is logged in', async () => {
    vi.spyOn(spotifyClient, 'getFreshToken').mockResolvedValue(null);
    const reason = vi.spyOn(spotifyClient, 'getLastSessionFailureReason').mockReturnValue('unavailable');
    const ask = vi.fn(async () => reply(401, {}));
    vi.stubGlobal('fetch', ask);
    const stop = askForFriend();
    await pass(60_010);
    expect(ask).toHaveBeenCalledTimes(2);
    reason.mockReturnValue('expired');
    await pass(60_000);
    expect(ask).toHaveBeenCalledTimes(3);
    await pass(600_000);
    expect(ask).toHaveBeenCalledTimes(3);
    stop();
    vi.restoreAllMocks();
  });
});

describe('her way from the stage into her sticker on the card of the New Year', () => {
  const PHONE = { left: 0, top: 0, width: 393, height: 852 };
  const ON_THE_CARD = { left: 141, top: 300, width: 79.7, height: 90 };
  type Place = typeof PHONE;
  const rect = (it: Place) => ({ ...it, x: it.left, y: it.top, right: it.left + it.width, bottom: it.top + it.height, toJSON: () => it }) as DOMRect;
  /** A phone of 393 x 852: the film of 864 x 1872 fills the screen, and her sticker stands on the card of Home. */
  function placesOnAPhone(card: Place | null = ON_THE_CARD) {
    vi.stubGlobal('innerWidth', PHONE.width);
    vi.stubGlobal('innerHeight', PHONE.height);
    vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(864);
    vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(1872);
    // A phone is higher than 4 to 3, so the film fills its screen (`season.css`). The test page has no screen of its own.
    const style = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((it, pseudo) => (it instanceof HTMLVideoElement ? ({ objectFit: 'cover' } as CSSStyleDeclaration) : style(it, pseudo)));
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.matches('video.mw-dance-film')) return rect(PHONE);
      if (this.matches('.mw-dance .mw-pal')) return rect({ left: 44, top: 180, width: 305, height: 344 });
      if (card && this.matches('[data-testid="season-card"] .mw-pal')) return rect(card);
      return rect({ left: 0, top: 0, width: 0, height: 0 });
    });
  }
  const landing = () => screen.queryByTestId('friend-landing');
  const onTheCard = () => document.querySelector('[data-testid="season-card"] .mw-pal') as HTMLElement;
  /** She taps, and the time goes on until her dance has ended, or 40 s have gone. Gives the ms from her tap. */
  const danceToTheEnd = async () => {
    await pass(2_300);
    act(() => useSpotifyPlayerStore.setState({ deviceId: 'this-page' }));
    await tapGo();
    const from = Date.now();
    while (!screen.getByTestId('midnight-show').hasAttribute('data-leaving') && Date.now() - from < 40_000) await pass(50);
    return Date.now() - from;
  };

  beforeEach(() => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    useSeasonStore.setState({ isLanding: false, landings: 0 });
    _forgetLastStepForTesting(true);
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    at(new Date(2027, 0, 1, 0, 0, 1));
  });
  afterEach(() => {
    _forgetLastStepForTesting();
    vi.restoreAllMocks();
  });

  it('knows where her last step is on a phone, where the film fills the screen, and on a wide screen, where all of the film is seen', () => {
    // The phone is a little less high than the film: the film fills the height, and 0.1 px of each side is cut.
    const onPhone = lastStepOnScreen(PHONE, 864, 1872, false)!;
    expect(onPhone.left).toBeCloseTo(-39.71, 1);
    expect(onPhone.top).toBeCloseTo(199.37, 1);
    expect(onPhone.width).toBeCloseTo(470.66, 1);
    expect(onPhone.height).toBeCloseTo(531.39, 1);
    // As wide as the picture of a pose of her sticker: 248 to 280.
    expect(onPhone.width / onPhone.height).toBeCloseTo(248 / 280, 2);
    // A laptop of 1440 x 900: the film is 415.4 px wide, in the middle.
    const onLaptop = lastStepOnScreen({ left: 0, top: 0, width: 1440, height: 900 }, 864, 1872, true)!;
    expect(onLaptop.height).toBeCloseTo(561.33, 1);
    expect(onLaptop.left).toBeCloseTo(512.31 - 0.1007 * 415.38, 1);
    expect(onLaptop.top).toBeCloseTo(210.6, 1);
    // A film that the phone does not know yet has no place.
    expect(lastStepOnScreen(PHONE, 0, 0, false)).toBeNull();
    expect(lastStepOnScreen({ ...PHONE, width: 0 }, 864, 1872, false)).toBeNull();
  });

  it('goes from her last step into her sticker on the card, and that sticker takes over in the same pose', async () => {
    placesOnAPhone();
    filmOnAPhone();
    songOfTheDance();
    render(<><SeasonLayer season="newyear" /><SeasonCard season="newyear" /></>);
    await pass(10);
    // Before her dance the sticker of the card dances its own small dance.
    expect(onTheCard().hasAttribute('data-rest')).toBe(false);
    const took = await danceToTheEnd();
    expect(Math.abs(took - DANCE_MS)).toBeLessThan(1_000);

    // The stage fades, and the picture of her last step lies over her in the film.
    const fly = landing()!;
    const from = lastStepOnScreen(PHONE, 864, 1872, false)!;
    expect(parseFloat(fly.style.left)).toBeCloseTo(from.left, 2);
    expect(parseFloat(fly.style.top)).toBeCloseTo(from.top, 2);
    expect(parseFloat(fly.style.width)).toBeCloseTo(from.width, 2);
    expect(parseFloat(fly.style.height)).toBeCloseTo(from.height, 2);
    expect(fly.querySelector('img')?.getAttribute('src')).toBe(LAST_STEP);
    // Its way ends on the sticker of the card: as small as that one, at its place.
    expect(parseFloat(fly.style.getPropertyValue('--land-x'))).toBeCloseTo(ON_THE_CARD.left - from.left, 2);
    expect(parseFloat(fly.style.getPropertyValue('--land-y'))).toBeCloseTo(ON_THE_CARD.top - from.top, 2);
    expect(Number(fly.style.getPropertyValue('--land-s'))).toBeCloseTo(ON_THE_CARD.height / from.height, 4);
    // The sticker of the card keeps its place, unseen, in her last pose.
    expect(onTheCard().hasAttribute('data-hidden')).toBe(true);
    expect(onTheCard().hasAttribute('data-rest')).toBe(true);

    // The stage is gone, and she is still on her way.
    await pass(500);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    expect(landing()).toBeTruthy();
    // She holds her step for 220 ms, is on her way for 900 ms, and gives way for 300 ms.
    expect(LAND_MS).toBe(1_420);
    await pass(LAND_MS - 500 - 50);
    expect(landing()).toBeTruthy();
    // She has landed: the sticker of the card is seen, and it stays in the pose in which she came.
    await pass(100);
    expect(landing()).toBeNull();
    expect(onTheCard().hasAttribute('data-hidden')).toBe(false);
    expect(onTheCard().hasAttribute('data-rest')).toBe(true);
    expect(useSeasonStore.getState().isLanding).toBe(false);
  });

  it('only lets the stage fade when her card cannot be seen', async () => {
    // No card on the screen: she is in another part of the app.
    placesOnAPhone();
    expect(cardStickerPlace()).toBeNull();
    render(<SeasonCard season="newyear" />);
    await pass(10);
    expect(cardStickerPlace()).toEqual(ON_THE_CARD);
    // The card has no size (its part of the app is put away), or it is scrolled out of the screen.
    vi.restoreAllMocks();
    placesOnAPhone(null);
    expect(cardStickerPlace()).toBeNull();
    for (const away of [{ top: -40 }, { top: 800 }, { left: -20 }, { left: 350 }]) {
      vi.restoreAllMocks();
      placesOnAPhone({ ...ON_THE_CARD, ...away });
      expect(cardStickerPlace()).toBeNull();
    }
    // The player or a sheet lies over the card. The show itself does not count: it lies over everything.
    vi.restoreAllMocks();
    placesOnAPhone();
    const sheet = document.body.appendChild(document.createElement('div'));
    const show = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'mw-midnight' }));
    const under = vi.fn(() => [show, sheet, onTheCard()]);
    vi.stubGlobal('document', Object.assign(document, { elementsFromPoint: under }));
    expect(cardStickerPlace()).toBeNull();
    expect(under).toHaveBeenCalledWith(ON_THE_CARD.left + ON_THE_CARD.width / 2, ON_THE_CARD.top + ON_THE_CARD.height / 2);
    under.mockReturnValue([show, onTheCard()]);
    expect(cardStickerPlace()).toEqual(ON_THE_CARD);
    sheet.remove();
    show.remove();
    delete (document as { elementsFromPoint?: unknown }).elementsFromPoint;
    cleanup();

    // The whole show without a card: the stage fades and closes, and nothing goes anywhere.
    filmOnAPhone();
    songOfTheDance();
    localStorage.clear();
    render(<SeasonLayer season="newyear" />);
    await danceToTheEnd();
    expect(landing()).toBeNull();
    expect(useSeasonStore.getState().isLanding).toBe(false);
    await pass(500);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
  });

  it('does not let her go when her dance was cut: she left the app, and the film is not at its last picture', async () => {
    placesOnAPhone();
    filmOnAPhone();
    songOfTheDance();
    render(<><SeasonLayer season="newyear" /><SeasonCard season="newyear" /></>);
    await pass(2_300);
    act(() => useSpotifyPlayerStore.setState({ deviceId: 'this-page' }));
    await tapGo();
    await pass(8_000);
    expect(screen.getByTestId('friend-dance')).toBeTruthy();
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    expect(screen.queryByTestId('friend-dance')).toBeNull();
    expect(landing()).toBeNull();
    expect(onTheCard().hasAttribute('data-hidden')).toBe(false);
    // Her sticker on the card goes on with its own dance.
    expect(onTheCard().hasAttribute('data-rest')).toBe(false);
  });

  it('lets her sticker go, in its last pose, when the sharp picture did not come over a weak network', async () => {
    placesOnAPhone();
    filmOnAPhone();
    songOfTheDance();
    _forgetLastStepForTesting(false);
    render(<><SeasonLayer season="newyear" /><SeasonCard season="newyear" /></>);
    await danceToTheEnd();
    const fly = landing()!;
    expect(fly.querySelector('img.mw-land-picture')).toBeNull();
    expect(fly.querySelector('.mw-pal')?.hasAttribute('data-rest')).toBe(true);
    expect(fly.querySelectorAll(`.mw-pal img[src="${FRIEND_STICKER}"]`).length).toBe(1);
  });

  it('goes from the large sticker, when that one danced on her stage in place of the film', async () => {
    placesOnAPhone();
    // A phone that saves power lets no film start by itself.
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new DOMException('not allowed', 'NotAllowedError'));
    render(<><SeasonLayer season="newyear" /><SeasonCard season="newyear" /></>);
    const took = await danceToTheEnd();
    expect(took).toBeLessThan(16_000);
    const fly = landing()!;
    expect(fly.style.left).toBe('44px');
    expect(fly.style.top).toBe('180px');
    expect(fly.style.height).toBe('344px');
    expect(Number(fly.style.getPropertyValue('--land-s'))).toBeCloseTo(90 / 344, 4);
  });

  it('shows the sticker of the card again when the look of the season goes while she is on her way', async () => {
    placesOnAPhone();
    filmOnAPhone();
    songOfTheDance();
    const layer = render(<SeasonLayer season="newyear" />);
    render(<SeasonCard season="newyear" />);
    await danceToTheEnd();
    expect(landing()).toBeTruthy();
    expect(onTheCard().hasAttribute('data-hidden')).toBe(true);
    layer.unmount();
    await pass(10);
    expect(landing()).toBeNull();
    expect(onTheCard().hasAttribute('data-hidden')).toBe(false);
    // No timer of her way is left.
    await pass(LAND_MS + 1_000);
    expect(useSeasonStore.getState().isLanding).toBe(false);
  });
});

describe('the friend who opens the app late, or leaves in the middle', () => {
  const seen = () => localStorage.getItem('newyear-show-2027');
  const greeting = () => screen.queryByRole('status')?.textContent;
  let visible: ReturnType<typeof vi.spyOn>;
  /** The app goes to the back, or comes to the front again. */
  const turn = (state: 'hidden' | 'visible') => {
    visible.mockReturnValue(state);
    return act(async () => void document.dispatchEvent(new Event('visibilitychange')));
  };

  beforeEach(() => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    // Nobody has pressed the button on Home in this opening of the app.
    useSeasonStore.setState({ show: 0 });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(songModule, 'startNewYearSong').mockResolvedValue(null);
    vi.spyOn(songModule, 'hearNewYearSong').mockResolvedValue(null);
    visible = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    at(new Date(2027, 0, 1, 0, 0, 1));
  });
  afterEach(() => vi.restoreAllMocks());

  it('keeps the show for her until she has tapped: it comes again at her next opening, also days later', async () => {
    const first = render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    expect(go()).toBeTruthy();
    // She closes the app on the greeting, and never saw her surprise: for this phone the show was not seen.
    expect(seen()).toBeNull();
    first.unmount();

    // Four days later she opens the app again: the fireworks, her name, and her button.
    at(new Date(2027, 0, 5, 9, 0));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    expect(greeting()).toBe('Happy New YearMika!2027');
    await tapGo();
    // With her tap the show is seen.
    expect(seen()).toBe('1');
    await pass(DANCE_MS + 9_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    cleanup();

    // The next opening is the app, without a show.
    at(new Date(2027, 0, 6, 9, 0));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    expect(seen()).toBe('1');
  });

  it('counts the fireworks as seen at once for everybody else', async () => {
    useNewYearFriend.setState({ friend: null });
    render(<SeasonLayer season="newyear" />);
    await pass(10);
    expect(screen.getByTestId('midnight-show')).toBeTruthy();
    expect(seen()).toBe('1');
  });

  it('brings the show back when she left the app in the middle of her dance', async () => {
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(5_000);
    expect(screen.getByTestId('friend-dance')).toBeTruthy();
    expect(seen()).toBe('1');

    // A call takes her out of the app, 25 seconds before the end of her dance. Nobody sees the stage: it goes at once.
    await turn('hidden');
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    expect(seen()).toBeNull();
    // Nothing runs while she is away.
    await pass(120_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    expect(play).toHaveBeenCalledTimes(1);

    // She is back: the fireworks and her button again, and her dance from its start.
    await turn('visible');
    expect(greeting()).toBe('Happy New YearMika!2027');
    expect(screen.queryByTestId('friend-dance')).toBeNull();
    await pass(6_100);
    await tapGo();
    await pass(100);
    expect(screen.getByTestId('friend-dance')).toBeTruthy();
    expect(play).toHaveBeenCalledTimes(2);
    expect(seen()).toBe('1');
    // This time she stays to the end: the show closes, and it does not come again.
    await pass(DANCE_MS + 9_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    await turn('hidden');
    await turn('visible');
    await pass(1_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    expect(seen()).toBe('1');
  });

  it('does not bring back the show that the button on Home started', async () => {
    // She has had her surprise.
    localStorage.setItem('newyear-show-2027', '1');
    localStorage.setItem('newyear-show-2027-hers', '1');
    render(<><SeasonLayer season="newyear" /><SeasonCard season="newyear" /></>);
    await pass(100);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    await act(async () => void fireEvent.click(screen.getByText('Fireworks')));
    await pass(6_100);
    // The show from the button does not wait for her: it stays seen.
    expect(seen()).toBe('1');
    await tapGo();
    await pass(5_000);
    await turn('hidden');
    expect(seen()).toBe('1');
    await pass(1_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    await turn('visible');
    await pass(1_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
  });

  it('shows the same on the phone of the other person who knows her name: the show by itself once, then the button', async () => {
    useNewYearFriend.setState({ friend: JAPAN });
    // The fireworks of the first minute were seen there. Her surprise was not.
    localStorage.setItem('newyear-show-2027', '1');
    at(new Date(2027, 0, 20, 21, 0));
    const first = render(<><SeasonLayer season="newyear" /><SeasonCard season="newyear" /></>);
    await pass(6_100);
    expect(greeting()).toBe('Happy New YearMika!2027');
    await tapGo();
    await pass(100);
    expect(screen.getByTestId('friend-dance')).toBeTruthy();
    expect(screen.getByRole('heading').textContent).toBe('Happy New Year Mika!');
    expect(stickers()).toBe(1);
    await pass(DANCE_MS + 9_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    first.unmount();

    // At the next opening nothing comes by itself. The button starts it once more.
    render(<><SeasonLayer season="newyear" /><SeasonCard season="newyear" /></>);
    await pass(6_100);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    expect(seen()).toBe('1');
    await act(async () => void fireEvent.click(screen.getByText('Fireworks')));
    await pass(6_100);
    expect(go()).toBeTruthy();
  });

  it('loads her film again at the press on the button, when it did not come over a weak network at the opening', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    localStorage.setItem('newyear-show-2027', '1');
    localStorage.setItem('newyear-show-2027-hers', '1');
    friendModule._forgetFriendDanceForTesting();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
    const films = () => vi.mocked(fetch).mock.calls.filter(([file]) => file === friendModule.FRIEND_DANCE).length;
    render(<><SeasonLayer season="newyear" /><SeasonCard season="newyear" /></>);
    await pass(100);
    expect(films()).toBe(0);
    await act(async () => void fireEvent.click(screen.getByText('Fireworks')));
    expect(films()).toBe(1);
    vi.unstubAllGlobals();
  });

  it('closes the show of the button with a tap beside her surprise, and never in the middle of her dance', async () => {
    localStorage.setItem('newyear-show-2027', '1');
    localStorage.setItem('newyear-show-2027-hers', '1');
    render(<><SeasonLayer season="newyear" /><SeasonCard season="newyear" /></>);
    await pass(100);
    await act(async () => void fireEvent.click(screen.getByText('Fireworks')));
    await pass(6_100);
    expect(go()).toBeTruthy();
    await act(async () => void fireEvent.click(screen.getByTestId('midnight-show')));
    expect(screen.queryByTestId('midnight-show')).toBeNull();

    await act(async () => void fireEvent.click(screen.getByText('Fireworks')));
    await pass(6_100);
    await tapGo();
    await pass(1_000);
    await act(async () => void fireEvent.click(screen.getByTestId('friend-dance')));
    expect(screen.getByTestId('friend-dance')).toBeTruthy();
  });

  it('does not start the show again when she comes back from the Widget view', async () => {
    localStorage.setItem('newyear-show-2027', '1');
    localStorage.setItem('newyear-show-2027-hers', '1');
    const app = render(<><SeasonLayer season="newyear" /><SeasonCard season="newyear" /></>);
    await act(async () => void fireEvent.click(screen.getByText('Fireworks')));
    expect(screen.getByTestId('midnight-show')).toBeTruthy();
    await act(async () => void fireEvent.click(screen.getByTestId('midnight-show')));
    // The Widget view takes the whole app away, and this layer with it.
    app.unmount();
    render(<><SeasonLayer season="newyear" /><SeasonCard season="newyear" /></>);
    await pass(2_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    // A new press still starts it.
    await act(async () => void fireEvent.click(screen.getByText('Fireworks')));
    expect(screen.getByTestId('midnight-show')).toBeTruthy();
  });

  it('lets Escape close her greeting on a computer: it comes again at her next opening, and not at once', async () => {
    const first = render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    expect(go()).toBeTruthy();
    await act(async () => void fireEvent.keyDown(window, { key: 'Escape' }));
    await pass(2_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    expect(seen()).toBeNull();
    first.unmount();
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    expect(go()).toBeTruthy();
  });

  it('counts a dance as seen when she left near its end: a phone that locks its screen gets no greeting again', async () => {
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    // The phone gives no "keep the screen on": it locks 30 s after her tap, 2 s before the end of her dance.
    await pass(29_900);
    expect(screen.getByTestId('friend-dance')).toBeTruthy();
    await turn('hidden');
    await pass(1_000);
    expect(seen()).toBe('1');
    // She unlocks it: the app, and no greeting that she cannot close.
    await turn('visible');
    await pass(6_100);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    expect(seen()).toBe('1');
  });

  it('brings the show back two times at most', async () => {
    render(<SeasonLayer season="newyear" />);
    for (const comesBack of [true, true, false]) {
      await pass(6_100);
      await tapGo();
      await pass(5_000);
      await turn('hidden');
      await pass(1_000);
      await turn('visible');
      await pass(100);
      expect(Boolean(screen.queryByTestId('midnight-show'))).toBe(comesBack);
    }
    expect(seen()).toBe('1');
    expect(localStorage.getItem('newyear-show-2027-hers')).toBe('1');
  });

  it('shows her the surprise when her name comes after the fireworks for everybody have closed, also at a later opening', async () => {
    // A weak network: the app does not know yet who she is. The fireworks for everybody come, and close.
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
    useNewYearFriend.setState({ friend: undefined });
    const first = render(<SeasonLayer season="newyear" />);
    await pass(15_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    expect(seen()).toBe('1');
    // Her name arrives: the show comes for her, with her button, and it waits for her.
    await act(async () => void useNewYearFriend.setState({ friend: { name: 'Mika' } }));
    await pass(6_100);
    expect(greeting()).toBe('Happy New YearMika!2027');
    expect(go()).toBeTruthy();
    expect(seen()).toBeNull();
    first.unmount();

    // Another phone: she had closed the app before her name arrived. At her next opening the fireworks count as seen.
    localStorage.clear();
    localStorage.setItem('newyear-show-2027', '1');
    useNewYearFriend.setState({ friend: undefined });
    at(new Date(2027, 0, 4, 9, 0));
    render(<SeasonLayer season="newyear" />);
    await pass(1_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    await act(async () => void useNewYearFriend.setState({ friend: { name: 'Mika' } }));
    await pass(6_100);
    expect(greeting()).toBe('Happy New YearMika!2027');
    await tapGo();
    expect(seen()).toBe('1');
    expect(localStorage.getItem('newyear-show-2027-hers')).toBe('1');
    vi.unstubAllGlobals();
  });
});
