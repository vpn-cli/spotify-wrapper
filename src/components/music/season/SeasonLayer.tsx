import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { isSeasonPreview, nextNewYear, seasonNow, waitBefore, type Season } from '@/lib/season';
import { useIsMobile } from '@/hooks/useIsMobile';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { MidnightShow } from './MidnightShow';
import { askForFriend } from './newYearFriend';
import { SeasonSnow } from './SeasonSnow';
import { useSeasonStore } from './seasonStore';
import './season.css';

const LAST_SECONDS = 10;
/** Takes a number of the countdown away, and leaves the fireworks (0) alone. */
const noNumber = (count: number | null) => (count ? null : count);
const seenKey = (year: number) => `newyear-show-${year}`;
const wasSeen = (year: number) => {
  if (isSeasonPreview()) return false;
  try {
    return localStorage.getItem(seenKey(year)) === '1';
  } catch {
    return false;
  }
};
const markSeen = (year: number) => {
  if (isSeasonPreview()) return;
  try {
    localStorage.setItem(seenKey(year), '1');
  } catch {
    // Without storage the fireworks may come a second time.
  }
};

/** The snow, and the show at New Year. It is loaded only on the holidays. */
export function SeasonLayer({ season }: { season: Season }) {
  const isMobile = useIsMobile();
  const reducedMotion = usePrefersReducedMotion();
  const show = useSeasonStore((s) => s.show);
  const [count, setCount] = useState<number | null>(null);

  // Whom to greet at New Year. The answer is there long before midnight.
  useEffect(() => (season === 'christmas' ? undefined : askForFriend()), [season]);

  // The last ten seconds of the year. One timer waits for them, so nothing runs before.
  useEffect(() => {
    if (season !== 'eve') return;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      const now = seasonNow();
      const left = nextNewYear(now).getTime() - now.getTime();
      const seconds = Math.ceil(left / 1000);
      if (seconds > LAST_SECONDS) {
        // The countdown cannot be closed by hand, so a number never stays when the clock was set back.
        setCount(noNumber);
        timer = setTimeout(step, waitBefore(left - LAST_SECONDS * 1000 + 5, 60_000));
        return;
      }
      setCount(seconds);
      timer = setTimeout(step, left % 1000 || 1000);
    };
    // Back in front after the phone slept: the old timer may be late, so it starts again from the clock.
    const look = () => {
      clearTimeout(timer);
      step();
    };
    step();
    document.addEventListener('visibilitychange', look);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', look);
      // The year is over: the last number goes, also when no fireworks follow it.
      setCount(noNumber);
    };
  }, [season]);

  // Midnight, or the first time that the app opens in the new year.
  useEffect(() => {
    if (season !== 'newyear') return;
    const year = seasonNow().getFullYear();
    // While another app is in front or the screen is off, nobody would see the fireworks.
    // They wait, and they are not counted as seen, until the app is in front again.
    const start = () => {
      if (document.visibilityState === 'hidden') return;
      document.removeEventListener('visibilitychange', start);
      if (wasSeen(year)) return;
      markSeen(year);
      setCount(0);
    };
    start();
    if (document.visibilityState === 'hidden') document.addEventListener('visibilitychange', start);
    return () => document.removeEventListener('visibilitychange', start);
  }, [season]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the button on Home asks for the show
    if (show > 0) setCount(0);
  }, [show]);

  const close = useCallback(() => setCount(null), []);

  return createPortal(
    <>
      {!reducedMotion && season !== 'newyear' && <SeasonSnow count={isMobile ? 18 : 40} />}
      {count !== null && <MidnightShow count={count} year={count === 0 ? seasonNow().getFullYear() : 0} onClose={close} />}
    </>,
    document.body,
  );
}
