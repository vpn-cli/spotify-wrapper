import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isSeasonPreview, nextNewYear, seasonAt, seasonNow, waitBefore, type Season } from '@/lib/season';
import { useIsMobile } from '@/hooks/useIsMobile';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { cardStickerPlace, FriendLanding, type Box } from './FriendLanding';
import { COUNTDOWN_KITTY, MidnightShow } from './MidnightShow';
import { askForFriend, loadFriendShow, useOwnName } from './newYearFriend';
import { readySoundOnTap } from './newYearSong';
import { readyNewYearSounds } from './newYearSounds';
import { SeasonSnow } from './SeasonSnow';
import { FoilFall } from './Tinsel';
import { useSeasonStore } from './seasonStore';
import './season.css';

const LAST_SECONDS = 10;
const FOIL_AFTER_MS = 400;
/** The last strip has landed after 8.8 s. The rest is for the start of the app, which holds them back a little. */
const FOIL_MS = 12_000;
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
const markSeen = (year: number, isSeen = true) => {
  if (isSeasonPreview()) return;
  try {
    if (isSeen) localStorage.setItem(seenKey(year), '1');
    else localStorage.removeItem(seenKey(year));
  } catch {
    // Without storage the fireworks may come a second time.
  }
};
/** She has tapped the button for her surprise: the show of this year was hers. */
const hersKey = (year: number) => `${seenKey(year)}-hers`;
/** How often the show came back because she left in the middle of her dance. */
const backKey = (year: number) => `${seenKey(year)}-back`;
const stored = (key: string): string | null => {
  if (isSeasonPreview()) return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const store = (key: string, value: string | null) => {
  if (isSeasonPreview()) return;
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Without storage the show counts by the page alone.
  }
};
/**
 * A dance that ran this long before she left counts as seen: it does not come back.
 *
 * A phone that gives no "keep the screen on" locks its screen 30 s after her last touch, which is her tap on the
 * button: 2 s before the end of her dance. With a comeback for every cut, the greeting stood there again at each
 * unlock, it cannot be closed, and the next dance was cut at the same place (found in review, 31 Dec 2026).
 */
const SEEN_AFTER_MS = 20_000;
/** The show comes back this often at most. So no phone, whatever cuts its dance, gets the greeting again and again. */
const MOST_COMEBACKS = 2;

/** The last press on the Fireworks button that got its show. This layer goes away in the Widget view and comes back
    with the full app: an old press must not start the show once more then (found in review, 2 Jan 2027). */
let lastPress = 0;

/** The snow, and the show at New Year. It is loaded only on the holidays. */
export function SeasonLayer({ season }: { season: Season }) {
  const isMobile = useIsMobile();
  const reducedMotion = usePrefersReducedMotion();
  const show = useSeasonStore((s) => s.show);
  const [count, setCount] = useState<number | null>(null);
  // The show that comes by itself stays under a tap. The one that the button on Home starts again closes with a tap.
  const [isAgain, setIsAgain] = useState(false);

  // Whom to greet at New Year. The answer is there long before midnight.
  useEffect(() => (season === 'christmas' ? undefined : askForFriend()), [season]);

  // The sounds of the night are only for the person who is greeted by name. Her taps keep the phone ready
  // for them, for as long as the look of the night is there.
  const ownName = useOwnName();
  useEffect(() => {
    if (!ownName) return;
    const endSounds = readyNewYearSounds();
    const endTaps = readySoundOnTap();
    return () => {
      endSounds();
      endTaps();
    };
  }, [ownName]);

  // The fireworks of the new year, once. While another app is in front or the screen is off, nobody would see
  // them: they wait, and they are not counted as seen, until the app is in front again.
  // A phone that cannot store anything still gets them only once while the app stays open.
  const hasBegunRef = useRef(false);
  const begin = useCallback(() => {
    if (document.visibilityState === 'hidden') return;
    const year = seasonNow().getFullYear();
    // Seen before: no fireworks, and a last number of the countdown goes.
    if (hasBegunRef.current || wasSeen(year)) return setCount(noNumber);
    hasBegunRef.current = true;
    markSeen(year);
    setIsAgain(false);
    setCount(0);
  }, []);

  // The last ten seconds of the year. One timer waits for them, so nothing runs before.
  useEffect(() => {
    if (season !== 'eve') return;
    // Hello Kitty of the countdown: her pictures are there before the first number.
    if (typeof Image !== 'undefined') for (const picture of COUNTDOWN_KITTY) new Image().src = picture;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      const now = seasonNow();
      // Midnight is past: the fireworks take the place of the "1" on the same dark screen. This does not wait
      // until the look of the day changes: that has a timer of its own, which can be late.
      if (seasonAt(now) === 'newyear') return begin();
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
      // The year is over: a last number goes, also when no fireworks follow it.
      setCount(noNumber);
    };
  }, [season, begin]);

  // The first time that the app opens, or comes to the front, in the new year.
  useEffect(() => {
    if (season !== 'newyear') return;
    begin();
    document.addEventListener('visibilitychange', begin);
    return () => document.removeEventListener('visibilitychange', begin);
  }, [season, begin]);

  useEffect(() => {
    const isNewPress = show > lastPress;
    lastPress = show;
    if (!isNewPress) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the button on Home asks for the show
    setIsAgain(true);
    setCount(0);
  }, [show]);

  // The button also shows the dance to the one other person who knows her name. Their phone loads it only now.
  useEffect(() => {
    if (show > 0 && ownName) loadFriendShow();
  }, [show, ownName]);

  const close = useCallback(() => setCount(null), []);

  // The friend can never miss her surprise (Vipin, 31 Dec 2026: "just in case that she never opens it in the New
  // Year itself [...] so that she can never miss the experience"). The show that comes by itself waits for her tap,
  // and until she has tapped it does not count as seen: when she closes the app on the greeting, the show comes
  // again at her next opening, on any day of January.
  const waitsForHer = count === 0 && !isAgain && Boolean(ownName) && !reducedMotion;
  const hasGoneRef = useRef(false);
  useEffect(() => {
    if (waitsForHer && !hasGoneRef.current) markSeen(seasonNow().getFullYear(), false);
  }, [waitsForHer]);
  /** She closed the show herself, with Escape on a computer: it does not come back in this opening of the app. */
  const hasClosedRef = useRef(false);
  const isShowOpenRef = useRef(false);
  useEffect(() => {
    isShowOpenRef.current = count === 0;
  }, [count]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isShowOpenRef.current) hasClosedRef.current = true;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const go = useCallback(() => {
    const year = seasonNow().getFullYear();
    hasGoneRef.current = true;
    markSeen(year);
    store(hersKey(year), '1');
  }, []);
  // She left the app in the middle of her dance: nobody sees the stage, so the show goes at once. It is not seen,
  // and it comes again when she is back. The show that the button on Home starts stays over: she can press again.
  // A dance that was nearly over stays seen, and the show comes back only a few times (see `SEEN_AFTER_MS`).
  const comebacksRef = useRef(0);
  const cut = useCallback((ranMs: number) => {
    const year = seasonNow().getFullYear();
    const comebacks = Math.max(comebacksRef.current, Number(stored(backKey(year))) || 0);
    if (isAgain || ranMs >= SEEN_AFTER_MS || comebacks >= MOST_COMEBACKS) return;
    comebacksRef.current = comebacks + 1;
    store(backKey(year), String(comebacks + 1));
    hasBegunRef.current = false;
    hasGoneRef.current = false;
    markSeen(year, false);
    store(hersKey(year), null);
    setCount(null);
  }, [isAgain]);

  // Her name can come after the fireworks for everybody have closed (a weak network at the first opening of the
  // year), or only at a later opening. The fireworks then count as seen, and she has not had her surprise: the
  // show comes for her now (found in review, 31 Dec 2026). A greeting that she has closed herself (Escape on a
  // computer) does not come back at once: it comes at her next opening. After the button on Home nothing comes by
  // itself: whoever pressed it has the show, and the other person who knows her name gets it only that way.
  useEffect(() => {
    if (show > 0 || season !== 'newyear' || !ownName || reducedMotion || count !== null || isAgain || hasGoneRef.current || hasClosedRef.current) return;
    const year = seasonNow().getFullYear();
    if (stored(hersKey(year)) === '1') return;
    hasBegunRef.current = false;
    markSeen(year, false);
    begin();
  }, [show, season, ownName, reducedMotion, count, isAgain, begin]);

  // Her dance has ended: she goes from her last step into her sticker on the card of the New Year, when that card
  // is in view. Without it the stage only fades, as before.
  const [landing, setLanding] = useState<{ from: Box; to: Box } | null>(null);
  const land = useCallback((from: Box) => {
    const to = cardStickerPlace();
    if (!to) return;
    useSeasonStore.getState().setLanding(true);
    setLanding({ from, to });
  }, []);
  const landed = useCallback(() => {
    setLanding(null);
    useSeasonStore.getState().setLanding(false);
  }, []);
  // Foil strips fall once when the app opens in the New Year. Behind a show or on a hidden page nobody would see
  // them: they wait then, and begin anew when a show has come in the middle of their way.
  const isClearForFoil = season === 'newyear' && !reducedMotion && count === null && !landing;
  const [isFoilFalling, setIsFoilFalling] = useState(false);
  useEffect(() => {
    if (!isClearForFoil) return;
    let timer: ReturnType<typeof setTimeout>;
    const look = () => {
      clearTimeout(timer);
      if (useSeasonStore.getState().hasFoilFallen) return;
      if (document.visibilityState === 'hidden') return setIsFoilFalling(false);
      timer = setTimeout(() => {
        setIsFoilFalling(true);
        timer = setTimeout(() => {
          useSeasonStore.setState({ hasFoilFallen: true });
          setIsFoilFalling(false);
        }, FOIL_MS);
      }, FOIL_AFTER_MS);
    };
    look();
    document.addEventListener('visibilitychange', look);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', look);
      setIsFoilFalling(false);
    };
  }, [isClearForFoil]);

  // The sticker of the card never stays unseen when this layer goes in the middle of her way.
  useEffect(() => () => useSeasonStore.getState().setLanding(false), []);

  return createPortal(
    <>
      {!reducedMotion && season !== 'newyear' && <SeasonSnow count={isMobile ? 18 : 40} />}
      {isClearForFoil && isFoilFalling && <FoilFall count={isMobile ? 16 : 34} />}
      {count !== null && <MidnightShow count={count} year={count === 0 ? seasonNow().getFullYear() : 0} canClose={isAgain} onClose={close} onLand={reducedMotion ? undefined : land} onGo={go} onCut={cut} />}
      {landing && <FriendLanding from={landing.from} to={landing.to} onDone={landed} />}
    </>,
    document.body,
  );
}
