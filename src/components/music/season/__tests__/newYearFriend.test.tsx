import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetSeasonForTesting } from '@/lib/season';
import * as spotifyClient from '@/lib/spotifyClient';
import { FriendCard } from '../FriendCard';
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

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SEASON', '');
  vi.useFakeTimers();
  localStorage.clear();
  useNewYearFriend.setState({ friend: undefined });
});
afterEach(() => {
  cleanup();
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
    // In the fireworks and on the Home card, in place of the dancing Snoopy.
    expect(stickers()).toBe(2);
    expect(dancers()).toBe(0);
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
