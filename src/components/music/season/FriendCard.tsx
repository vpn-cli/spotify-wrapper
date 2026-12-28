/* eslint-disable @next/next/no-img-element */
import React, { useSyncExternalStore } from 'react';
import { seasonNow } from '@/lib/season';
import { isNewYearThere, useNewYearFriend, type FarFriend } from './newYearFriend';
import './season.css';

const MINUTE = 60_000;
/** Looks again at each full minute, and when the app comes back to the front (a phone stops timers). */
function subscribe(onChange: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  const wait = () => {
    timer = setTimeout(() => {
      onChange();
      wait();
    }, MINUTE - (seasonNow().getTime() % MINUTE) + 20);
  };
  wait();
  document.addEventListener('visibilitychange', onChange);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onChange);
  };
}

function Card({ name, place, zone }: FarFriend) {
  const isThere = useSyncExternalStore(subscribe, () => isNewYearThere(zone, seasonNow()), () => false);
  if (!isThere) return null;
  return (
    <section data-testid="friend-card" aria-label={`New Year in ${place}`} className="mw-friend mw-paper-edge font-pixel">
      <span aria-hidden="true" className="mw-friend-sun" />
      <img src="/stickers/snoopy-winter/pompoms.webp" alt="" aria-hidden="true" draggable={false} className="mw-friend-snoopy" />
      <h2 className="mw-friend-title">Happy New Year {name}!</h2>
      <p className="mw-friend-line">It’s {seasonNow().getFullYear() + 1} in {place} now</p>
    </section>
  );
}

/** On New Year's Eve: a small card from the minute in which a friend far away has the new year, until it is here. */
export function FriendCard() {
  const friend = useNewYearFriend((s) => s.friend);
  return friend && 'zone' in friend ? <Card {...friend} /> : null;
}
