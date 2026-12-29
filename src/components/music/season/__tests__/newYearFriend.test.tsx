import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetSeasonForTesting } from '@/lib/season';
import * as spotifyClient from '@/lib/spotifyClient';
import * as fireworksModule from '../fireworks';
import { DANCE_MS } from '../FriendDance';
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
  for (const name of ['currentTime', 'paused'] as const) {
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

  it('starts the film at the place of the song, and brings it back onto the beat when it has left it', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockReturnValue(false);
    const jump = vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'set');
    const filmAt = vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'get');
    // The song sounds 300 ms after the dance screen came, and it is 250 ms far then.
    let songStart = 0;
    const song = () => 250 + Date.now() - songStart;
    vi.spyOn(songModule, 'startNewYearSong').mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      songStart = Date.now();
      return song;
    });
    const hear = vi.spyOn(songModule, 'hearNewYearSong').mockImplementation(async () => song);
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    expect(jump).not.toHaveBeenCalled();
    await pass(350);
    // The film starts where the song is.
    expect(jump).toHaveBeenCalledTimes(1);
    expect(jump.mock.calls[0][0]).toBeGreaterThanOrEqual(0.25);
    expect(jump.mock.calls[0][0]).toBeLessThan(0.36);

    // First look: the film is on the beat. Nothing moves.
    filmAt.mockImplementation(() => song() / 1000);
    await pass(900);
    expect(hear).toHaveBeenCalledTimes(1);
    expect(jump).toHaveBeenCalledTimes(1);
    // Second look: a slow phone, the film is 400 ms late. It jumps to the place of the song.
    filmAt.mockImplementation(() => (song() - 400) / 1000);
    await pass(2_000);
    expect(jump).toHaveBeenCalledTimes(2);
    // It jumps 90 ms further than the song, for the time a jump takes. This line runs 50 ms after the jump.
    expect(jump.mock.calls[1][0] * 1000 - song()).toBeGreaterThan(0);
    expect(jump.mock.calls[1][0] * 1000 - song()).toBeLessThanOrEqual(90);
    // Third look: she stopped the song. The film goes on as it is.
    hear.mockResolvedValue(null);
    await pass(4_000);
    expect(hear).toHaveBeenCalledTimes(3);
    expect(jump).toHaveBeenCalledTimes(2);
    // The show still ends with the dance.
    await pass(DANCE_MS - 5_900);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
  });

  it('allows more time for a jump only at the look right after a jump, not for a stutter later in the dance', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockReturnValue(false);
    const jump = vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'set');
    const filmAt = vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'get');
    let songStart = 0;
    const song = () => 250 + Date.now() - songStart;
    vi.spyOn(songModule, 'startNewYearSong').mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      songStart = Date.now();
      return song;
    });
    vi.spyOn(songModule, 'hearNewYearSong').mockImplementation(async () => song);
    /** How far past the song the last jump went. Each look runs 50 ms before its `pass` ends. */
    const pastTheSong = () => jump.mock.calls[jump.mock.calls.length - 1][0] * 1000 - song() + 50;
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    await pass(350);
    expect(jump).toHaveBeenCalledTimes(1);

    // First look: the film is 400 ms late. It jumps 90 ms past the song, the time a jump takes.
    filmAt.mockImplementation(() => (song() - 400) / 1000);
    await pass(900);
    expect(jump).toHaveBeenCalledTimes(2);
    expect(pastTheSong()).toBeCloseTo(90, 0);
    // The look right after that jump: still 200 ms late. This phone needs 290 ms for a jump.
    filmAt.mockImplementation(() => (song() - 200) / 1000);
    await pass(2_000);
    expect(jump).toHaveBeenCalledTimes(3);
    expect(pastTheSong()).toBeCloseTo(290, 0);
    // Now it is on the beat.
    filmAt.mockImplementation(() => song() / 1000);
    await pass(4_000);
    expect(jump).toHaveBeenCalledTimes(3);
    // Much later the phone stutters, and the film is 300 ms late. That is not the time of a jump:
    // the jump still allows 290 ms. With 590 ms the film would run ahead of the song to the end.
    filmAt.mockImplementation(() => (song() - 300) / 1000);
    await pass(8_000);
    expect(jump).toHaveBeenCalledTimes(4);
    expect(pastTheSong()).toBeCloseTo(290, 0);
  });

  it('takes the dance to the beat of a song that starts after the film', async () => {
    useNewYearFriend.setState({ friend: { name: 'Mika' } });
    vi.spyOn(friendModule, 'loadFriendDance').mockResolvedValue('blob:the-film');
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockReturnValue(false);
    const jump = vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'set');
    const filmStart = { at: 0 };
    vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'get').mockImplementation(() => (Date.now() - filmStart.at) / 1000);
    // No sound in time: the film starts without the song.
    vi.spyOn(songModule, 'startNewYearSong').mockResolvedValue(null);
    const hear = vi.spyOn(songModule, 'hearNewYearSong').mockResolvedValue(null);
    at(new Date(2027, 0, 1, 0, 0, 1));
    render(<SeasonLayer season="newyear" />);
    await pass(6_100);
    await tapGo();
    filmStart.at = Date.now();
    await pass(1_000);
    expect(hear).toHaveBeenCalledTimes(1);
    expect(jump).not.toHaveBeenCalled();
    // The song begins 2.5 s after the film. At the next look the film goes back to the place of the song.
    await pass(1_500);
    const songStart = Date.now();
    hear.mockResolvedValue(() => Date.now() - songStart);
    await pass(500);
    expect(jump).toHaveBeenCalledTimes(1);
    expect(jump.mock.calls[0][0]).toBeGreaterThan(0.3);
    expect(jump.mock.calls[0][0]).toBeLessThan(0.7);
    // The whole dance still plays from there, and then the show closes.
    await pass(DANCE_MS - 1_400);
    expect(screen.getByTestId('midnight-show')).toBeTruthy();
    await pass(1_600);
    expect(screen.queryByTestId('midnight-show')).toBeNull();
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
    expect(jump.mock.calls[0][0]).toBeGreaterThanOrEqual(5);
    expect(jump.mock.calls[0][0]).toBeLessThan(5.2);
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
    await pass(3_500);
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
