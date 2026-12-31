import { afterEach, describe, expect, it, vi } from 'vitest';
import { _resetSeasonForTesting, daysToNewYear, isFriendPreview, isSeasonPreview, nextNewYear, seasonAt, seasonNow } from '../season';

const day = (month: number, date: number, hour = 12, year = 2026) => new Date(year, month - 1, date, hour);

describe('seasonAt', () => {
  it('starts Christmas on 23 December and ends it on 30 December', () => {
    expect(seasonAt(day(12, 22, 23))).toBeNull();
    expect(seasonAt(day(12, 23, 0))).toBe('christmas');
    expect(seasonAt(day(12, 30, 23))).toBe('christmas');
  });

  it('is New Year’s Eve for one day, then New Year for all of January', () => {
    expect(seasonAt(day(12, 31, 0))).toBe('eve');
    expect(seasonAt(day(12, 31, 23))).toBe('eve');
    expect(seasonAt(day(1, 1, 0))).toBe('newyear');
    expect(seasonAt(day(1, 2, 23))).toBe('newyear');
    // Somebody who opens the app days later still gets the card and the show.
    expect(seasonAt(day(1, 3, 0))).toBe('newyear');
    expect(seasonAt(day(1, 31, 23))).toBe('newyear');
    expect(seasonAt(day(2, 1, 0))).toBeNull();
  });

  it('comes back each year and stays away on the other days', () => {
    for (const year of [2026, 2027, 2031]) expect(seasonAt(day(12, 25, 9, year))).toBe('christmas');
    for (let month = 2; month <= 11; month++) expect(seasonAt(day(month, 15))).toBeNull();
  });
});

describe('the way to the New Year', () => {
  it('counts whole days, also late in the evening', () => {
    expect(daysToNewYear(day(12, 24, 0))).toBe(8);
    expect(daysToNewYear(day(12, 24, 23))).toBe(8);
    expect(daysToNewYear(day(12, 30, 23))).toBe(2);
  });

  it('ends at 00:00 on 1 January', () => {
    expect(nextNewYear(day(12, 31, 23)).getTime()).toBe(new Date(2027, 0, 1, 0, 0, 0, 0).getTime());
  });
});

describe('a look before the night (`?season=`)', () => {
  /** Opens the app at this address, two days before the end of the year. Gives the ms that are left to midnight. */
  const leftAt = (address: string) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 29, 21, 0));
    window.history.replaceState(null, '', address);
    _resetSeasonForTesting();
    const now = seasonNow();
    return nextNewYear(now).getTime() - now.getTime();
  };
  afterEach(() => {
    vi.useRealTimers();
    window.history.replaceState(null, '', '/');
    _resetSeasonForTesting();
  });

  it('opens `night` ten seconds before the countdown from 10: time for the one tap that lets a phone shout', () => {
    expect(leftAt('/?season=night')).toBe(20_000);
    expect(seasonAt(seasonNow())).toBe('eve');
    expect(isSeasonPreview()).toBe(true);
  });

  it('opens `dance` three seconds before midnight, and `midnight` sixteen', () => {
    expect(leftAt('/?season=dance')).toBe(3_500);
    expect(leftAt('/?season=midnight')).toBe(16_000);
  });

  it('shows the friend’s own night only with `dance` and `night`', () => {
    for (const [look, isHers] of [['dance', true], ['night', true], ['midnight', false], ['eve', false], ['newyear', false], ['nights', false]] as const) {
      leftAt(`/?season=${look}`);
      expect(isFriendPreview(), look).toBe(isHers);
    }
    leftAt('/');
    expect(isFriendPreview()).toBe(false);
  });
});
