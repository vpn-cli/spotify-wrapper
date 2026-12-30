import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetSeasonForTesting } from '@/lib/season';
import * as spotifyClient from '@/lib/spotifyClient';
import * as fireworksModule from '../fireworks';
import { DANCE_MS, FILM_AHEAD_MS, GLIDE_MOST, JUMP_FROM_MS, JUMP_MS, ON_BEAT_MS } from '../FriendDance';
import { FriendCard } from '../FriendCard';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import * as friendModule from '../newYearFriend';
import * as songModule from '../newYearSong';
import { askForFriend, FRIEND_STICKER, isNewYearThere, useNewYearFriend } from '../newYearFriend';
import { SeasonCard } from '../SeasonCard';
import { SeasonLayer } from '../SeasonLayer';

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
  const at = () => from + (isRunning ? (Date.now() - since) * speed : 0);
  const put = (ms: number) => {
    from = ms;
    since = Date.now();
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
  const jump = vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'set').mockImplementation((seconds) => put(seconds * 1000));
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
});
afterEach(() => {
  cleanup();
  if (vi.isMockFunction(friendModule.loadFriendDance)) vi.mocked(friendModule.loadFriendDance).mockRestore();
  if (vi.isMockFunction(HTMLMediaElement.prototype.play)) vi.mocked(HTMLMediaElement.prototype.play).mockRestore();
  for (const name of ['startNewYearSong', 'hearNewYearSong'] as const) if (vi.isMockFunction(songModule[name])) vi.mocked(songModule[name]).mockRestore();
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

    await tapGo();
    // Inside her tap the phone is told that sound is wanted.
    expect(ready).toHaveBeenCalledTimes(1);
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
    // The film starts where the song is. It is 70 ms behind the true place of the song: see FILM_AHEAD_MS.
    expect(film.jump).toHaveBeenCalledTimes(1);
    expect(FILM_AHEAD_MS).toBe(-70);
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
    // A slow network: the film arrives five seconds after her tap.
    vi.spyOn(friendModule, 'loadFriendDance').mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve('blob:the-film'), 5_000)));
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
    await pass(4_900);
    // Her first picture stands and waits: no sticker takes the place of the film.
    expect(play).not.toHaveBeenCalled();
    expect(screen.getByTestId('friend-dance').querySelector('.mw-pal')).toBeNull();
    await pass(200);
    expect(play).toHaveBeenCalledTimes(1);
    // The song is 5 s far: the film begins at its place for that.
    expect(jump.mock.calls[0][0] * 1000).toBeGreaterThanOrEqual(5_000 + FILM_AHEAD_MS);
    expect(jump.mock.calls[0][0] * 1000).toBeLessThan(5_200 + FILM_AHEAD_MS);
    expect(screen.getByTestId('friend-dance').querySelector('.mw-pal')).toBeNull();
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
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    await pass(1_000);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
    // She comes back: nothing starts again.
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
    await pass(5_100);
    expect(play).not.toHaveBeenCalled();
    await pass(200);
    expect(play).toHaveBeenCalledTimes(1);
    await pass(DANCE_MS);
    expect(screen.getByTestId('midnight-show')).toBeTruthy();
    await pass(800);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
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

  it('closes a show that has begun to fade, also when her name comes in that moment', async () => {
    let answer: (found: Response) => void = () => {};
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(14_100);
    expect(screen.getByTestId('midnight-show').getAttribute('data-leaving')).toBe('true');
    await act(async () => answer(reply(200, { friend: { name: 'Mika' } })));
    await pass(500);
    // It did not stay there without a picture, in front of the app.
    expect(screen.queryByTestId('midnight-show')).toBeNull();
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

  it('keeps the plain greeting on the phone that has the card', async () => {
    useNewYearFriend.setState({ friend: JAPAN });
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<><SeasonLayer season="newyear" /><SeasonCard season="newyear" /></>);
    expect(screen.getByRole('status').textContent).toBe('Happy New Year2027');
    expect(screen.getByRole('heading').textContent).toBe('Happy New Year 2027');
    expect(stickers()).toBe(0);
    expect(dancers()).toBe(2);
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

  it('loads the picture of the dance as soon as the name is known, and nothing for anybody else', async () => {
    const loaded: string[] = [];
    vi.stubGlobal('Image', class { set src(value: string) { loaded.push(value); } });
    vi.stubGlobal('fetch', vi.fn(async () => reply(200, { friend: null })));
    let stop = askForFriend();
    await pass(10);
    expect(loaded).toEqual([]);
    stop();

    useNewYearFriend.setState({ friend: undefined });
    vi.stubGlobal('fetch', vi.fn(async () => reply(200, { friend: { name: 'Mika' } })));
    stop = askForFriend();
    await pass(10);
    expect(loaded).toEqual([FRIEND_STICKER]);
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
