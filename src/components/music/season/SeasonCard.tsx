/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useState } from 'react';
import { daysToNewYear, nextNewYear, seasonNow, type Season } from '@/lib/season';
import { haptic } from '@/lib/haptics';
import { Snowflake } from './Snowflake';
import { FriendSticker } from './FriendSticker';
import { useOwnName } from './newYearFriend';
import { useSeasonStore } from './seasonStore';
import './season.css';

const Sticker = ({ file, className, height }: { file: string; className: string; height: number }) => (
  <img src={`/stickers/snoopy-winter/${file}.webp`} alt="" aria-hidden="true" draggable={false} className={`mw-season-friend ${className}`} style={{ height }} />
);

const Pine = ({ at, size }: { at: string; size: number }) => (
  <svg className="absolute" style={{ left: at, bottom: '27%' }} width={size} height={size * 1.4} viewBox="0 0 20 28" fill="none">
    <path d="M10 24v4" stroke="var(--color-dark)" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M10 1 4 10h3L2.5 17H6L1 25h18l-5-8h3.500L13 10h3z" fill="var(--season-pine)" strokeLinejoin="round" />
    <circle cx="10" cy="1.800" r="1.700" fill="var(--color-yellow)" />
    <path d="M10 1 6.800 5.800 10 7l3.200-1.200zM4.300 14.300 2.500 17H6l2 1.200zM15.700 14.300l1.800 2.700H14l-2 1.200z" fill="var(--color-paper)" />
  </svg>
);

function Hills() {
  return (
    <svg className="absolute inset-0 w-full h-full" viewBox="0 0 340 132" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 132V84C34 60 70 62 104 74 140 86 160 58 204 56 250 54 276 82 340 66V132Z" fill="var(--season-hill)" />
      <path d="M0 132V104C46 88 92 96 136 98 196 101 262 84 340 96V132Z" fill="var(--color-paper)" />
    </svg>
  );
}

const BULBS = ['var(--color-yellow)', 'var(--color-vibrant)', 'var(--color-paper)', 'var(--color-mint)'];
/** A string of paper lights along the top edge. The lights blink for a while and then stay on. */
function Lights() {
  return (
    <div aria-hidden="true" className="mw-season-lights">
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 400 24" preserveAspectRatio="none" fill="none">
        <path d="M0 2Q50 22 100 5T200 5T300 5T400 2" stroke="var(--color-dark)" strokeWidth="1.500" vectorEffect="non-scaling-stroke" opacity="0.55" />
      </svg>
      {Array.from({ length: 13 }, (_, i) => {
        const x = (i + 0.5) / 13;
        // The bulbs hang on the wire: each quarter of it is one bow, down and up in turn.
        const bow = Math.sin(((x * 4) % 1) * Math.PI) * (Math.floor(x * 4) % 2 ? -4 : 9);
        return <i key={i} style={{ left: `${x * 100}%`, top: 4 + bow, background: BULBS[i % 4], animationDelay: `${(i % 4) * 0.45}s` }} />;
      })}
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The time to midnight, on three paper tiles. It asks for the time once a second, and not at all in the background. */
function Countdown() {
  const [now, setNow] = useState(seasonNow);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      const at = seasonNow();
      setNow(at);
      timer = setTimeout(tick, 1000 - at.getMilliseconds() + 5);
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  const left = Math.max(0, Math.ceil((nextNewYear(now).getTime() - now.getTime()) / 1000));
  const parts: [string, string][] = [
    [pad(Math.floor(left / 3600)), 'hours'],
    [pad(Math.floor(left / 60) % 60), 'min'],
    [pad(left % 60), 'sec'],
  ];
  return (
    <div role="timer" aria-label={`${parts[0][0]} hours and ${parts[1][0]} minutes to the New Year`} className="mw-season-clock">
      {parts.map(([value, unit]) => (
        <span key={unit} aria-hidden="true" className="mw-season-tile">
          <b key={value} className="mw-season-digits">{value}</b>
          <small>{unit}</small>
        </span>
      ))}
    </div>
  );
}

/**
 * May the Fireworks button on the card start the show of the new year again? Not for now (Vipin, 31 Dec 2026): the
 * show comes once, and whoever misses it does not see it. The rest of the way stays: `startShow` and the show
 * that a tap closes. Set this to true to bring the button back.
 */
const CAN_SHOW_AGAIN = false as boolean;

/** The holiday scene on Home: a snowman and skaters, the countdown, or the first days of the year. */
export function SeasonCard({ season }: { season: Season }) {
  const letItSnow = useSeasonStore((s) => s.letItSnow);
  const startShow = useSeasonStore((s) => s.startShow);
  const flurry = useSeasonStore((s) => s.flurry);
  // She comes from her stage into this sticker: it waits unseen in her last pose, and it stays in that pose after.
  const isLanding = useSeasonStore((s) => s.isLanding);
  const landings = useSeasonStore((s) => s.landings);
  const [landingsBefore] = useState(() => useSeasonStore.getState().landings);
  const ownName = useOwnName();
  const today = seasonNow();
  const days = daysToNewYear(today);

  return (
    <section data-testid="season-card" data-season={season} aria-label={season === 'christmas' ? 'Christmas' : 'New Year'} className="mw-season mw-paper-edge font-pixel">
      {season !== 'christmas' && <span aria-hidden="true" className="mw-season-stars" />}
      <Hills />
      {season === 'christmas' && <Lights />}
      <div aria-hidden="true" className="contents">
        <Pine at={season === 'eve' ? '3%' : '24%'} size={24} />
        <Pine at={season === 'eve' ? '11%' : '31%'} size={17} />
        {season !== 'newyear' && <Pine at="91%" size={22} />}
      </div>
      <div className="mw-season-words">
        <h2 className="mw-season-title">
          {season === 'christmas' ? 'Merry Christmas' : season === 'eve' ? 'New Year in' : `Happy New Year ${ownName ? `${ownName}!` : today.getFullYear()}`}
        </h2>
        {season === 'christmas' && <p className="mw-season-line">New Year in {days} {days === 1 ? 'day' : 'days'}</p>}
        {season === 'eve' && <Countdown />}
      </div>
      {season === 'christmas' && (
        <>
          <span aria-hidden="true" className="mw-season-ice" />
          <Sticker file="snowman" height={70} className="mw-season-snowman" />
          <span key={flurry} aria-hidden="true" className="mw-season-skate">
            <Sticker file="skating" height={62} className="mw-season-skaters" />
          </span>
        </>
      )}
      {season === 'eve' && <Sticker file="birthday-cake" height={78} className="mw-season-right" />}
      {season === 'newyear' && (
        <>
          <Sticker file="pompoms" height={66} className="mw-season-left" />
          {ownName ? (
            <FriendSticker height={90} className="mw-season-middle" isResting={isLanding || landings !== landingsBefore} isHidden={isLanding} />
          ) : (
            <Sticker file="happy-dance" height={72} className="mw-season-middle" />
          )}
        </>
      )}
      {(season === 'christmas' || (season === 'newyear' && CAN_SHOW_AGAIN)) && (
        <button
          type="button"
          className="mw-btn mw-paper-btn mw-season-btn"
          onClick={() => {
            haptic('tap');
            if (season === 'christmas') letItSnow();
            else startShow();
          }}
        >
          {season === 'christmas' ? <><Snowflake size={15} />Let it snow</> : 'Fireworks'}
        </button>
      )}
    </section>
  );
}
