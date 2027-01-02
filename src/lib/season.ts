import { useSyncExternalStore } from 'react';

/**
 * The holiday looks: Christmas (23 to 30 December), New Year's Eve (31 December) and New Year (all of January).
 * The date on the phone decides, every year, so nobody has to switch anything on or off.
 *
 * New Year was two days long. Now the card with its fireworks stays for the month, and the show of the new year
 * comes at the first opening on any of its days (Vipin, 31 Dec 2026: "the fireworks will be there [...] throughout
 * the January month itself", and, about a friend who opens the app days later: "so that she can never miss the experience").
 */
export type Season = 'christmas' | 'eve' | 'newyear';

export function seasonAt(now: Date): Season | null {
  const month = now.getMonth();
  const day = now.getDate();
  if (month === 11 && day === 31) return 'eve';
  if (month === 11 && day >= 23) return 'christmas';
  if (month === 0) return 'newyear';
  return null;
}

/** The next 1 January, 00:00, on the phone's own clock. */
export const nextNewYear = (now: Date) => new Date(now.getFullYear() + 1, 0, 1);

export const daysToNewYear = (now: Date) =>
  Math.round((nextNewYear(now).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);

/** `?season=christmas|eve|friend|midnight|dance|night|newyear|off` shows a look on another day. It moves only this clock.
    The tests set NEXT_PUBLIC_SEASON=off, so they give the same answer in December and in June. */
function previewOffset(now: Date): number {
  if (typeof window === 'undefined') return 0;
  const year = now.getFullYear();
  const at: Record<string, Date> = {
    christmas: new Date(year, 11, 25, 18, 0),
    eve: new Date(year, 11, 31, 18, 17, 42),
    // In India it is 20:35 then, and in Japan the new year is five minutes old: the card about a friend there.
    friend: new Date(year, 11, 31, 20, 35),
    midnight: new Date(nextNewYear(now).getTime() - 16_000),
    // Three seconds before midnight, and as the friend sees it (see isFriendPreview).
    dance: new Date(nextNewYear(now).getTime() - 3_500),
    // Her whole night, as the friend sees it: ten seconds for one tap, then the countdown from 10. The tap lets
    // a phone shout the numbers, so this is the look for a test of the sounds on a real phone.
    night: new Date(nextNewYear(now).getTime() - 20_000),
    newyear: new Date(year + 1, 0, 1, 10, 0),
    off: new Date(year, 5, 1),
  };
  const wanted = new URLSearchParams(window.location.search).get('season') ?? process.env.NEXT_PUBLIC_SEASON;
  return wanted && at[wanted] ? at[wanted].getTime() - now.getTime() : 0;
}

let offset: number | null = null;
export function seasonNow(): Date {
  const now = new Date();
  offset ??= previewOffset(now);
  return new Date(now.getTime() + offset);
}

/** `?season=dance` and `?season=night` show the friend's own New Year to the one other person who knows the name: a look before the night. */
const FRIEND_PREVIEWS = ['dance', 'night'];
export const isFriendPreview = () =>
  typeof window !== 'undefined' && FRIEND_PREVIEWS.includes(new URLSearchParams(window.location.search).get('season') ?? '');

/** A look that `?season=` shows must not use up the real show of the new year. */
export const isSeasonPreview = () => offset !== null && offset !== 0;

export function _resetSeasonForTesting() {
  offset = null;
}

const DAY_CHECK_MS = 60 * 60 * 1000;
/** A phone that sleeps holds a waiting timer back by the time it slept. So close to midnight the waits are one
    second long: then the clock is read again at most a second after the phone wakes up. */
export const NEAR_MIDNIGHT_MS = 2 * 60 * 1000;
/** How long to wait before the clock is read again, when something comes in `left` ms. */
export const waitBefore = (left: number, longest: number) =>
  left > NEAR_MIDNIGHT_MS ? Math.min(left - NEAR_MIDNIGHT_MS, longest) : Math.max(1, Math.min(left, 1000));

/** Looks again at midnight, each hour, and when the app comes back to the front (a phone stops timers). */
function subscribe(onChange: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  const wait = () => {
    const now = seasonNow();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const midnight = tomorrow.getTime() - now.getTime();
    // The short waits are only for the few nights on which the look changes; on all other nights nothing would change.
    const isChangeNight = seasonAt(tomorrow) !== seasonAt(now);
    timer = setTimeout(() => {
      onChange();
      wait();
    }, isChangeNight ? waitBefore(midnight + 50, DAY_CHECK_MS) : Math.min(midnight + 50, DAY_CHECK_MS));
  };
  // Back in front: the old timer may be late, so it starts again from the clock.
  const look = () => {
    clearTimeout(timer);
    onChange();
    wait();
  };
  wait();
  document.addEventListener('visibilitychange', look);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', look);
  };
}

export function useSeason(): Season | null {
  // The server does not know the date on the phone, so its page has no holiday look.
  return useSyncExternalStore(subscribe, () => seasonAt(seasonNow()), () => null);
}
