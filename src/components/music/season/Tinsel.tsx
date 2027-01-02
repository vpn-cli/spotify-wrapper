import React, { memo, useMemo, useState, useSyncExternalStore } from 'react';
import './season.css';

/**
 * The New Year look of the whole app (Vipin, 2 Jan 2027: "give the app the theme of new year with tensils and all in
 * the application itself"): gold tinsel under the header, foil strips that fall once when the app opens, and a small
 * party hat on the mini player. It is drawn from numbers, so there is no picture to load, and it takes the color of
 * the album. Everything lets each tap through, and each movement ends by itself.
 */

/** The same row of numbers each time, so the tinsel keeps its shape when it is drawn again. */
const numbers = (seed: number) => {
  let at = seed;
  return () => {
    at = (at * 16_807) % 2_147_483_647;
    return (at - 1) / 2_147_483_646;
  };
};

const PC_FROM = 1024;
/** How wide one swag is, about, how far it hangs down, and how much longer each next string is. On a phone the strings
    stay short: the words of the first card on Home begin 28 px under the header. */
const PHONE = { swag: 80, depth: 13, glints: 9, longer: 3 };
const PC = { swag: 120, depth: 15, glints: 22, longer: 5 };
const NEEDLE = 7.5;
/** A needle every 0.62 px: tinsel, not a brush. */
const NEEDLE_EVERY = 0.62;
/** The stars and baubles keep this far from the sides of the middle column. */
const SIDE_ROOM = 12;

interface Place { width: number; from: number; to: number }
interface Ornament { x: number; string: number; isStar: boolean }

/** Gold, dark gold, pale gold and the color of the album: one path for each, so a phone draws four shapes and not 600. */
const TONES = ['#d79c3b', 'var(--color-vibrant)', '#ffd06a', '#fff3cf'] as const;
const toneOf = (a: number, b: number, c: number) => (a < 0.34 ? 0 : b < 0.55 ? 2 : c < 0.6 ? 3 : 1);

export function hangTinsel({ width, from, to }: Place) {
  const { swag, depth, glints, longer } = width >= PC_FROM ? PC : PHONE;
  const swags = Math.max(2, Math.round(width / swag));
  const each = width / swags;
  const next = numbers(7);
  const hangsAt = (x: number) => {
    const along = (((x % each) + each) % each) / each;
    return { y: 4 * depth * along * (1 - along), slope: Math.atan2(4 * depth * (1 - 2 * along), each) };
  };

  let string = 'M0 0';
  for (let i = 0; i < swags; i++) string += `Q${((i + 0.5) * each).toFixed(1)} ${depth * 2} ${((i + 1) * each).toFixed(1)} 0`;

  const needles = ['', '', '', ''];
  for (let x = -2; x < width + 2; x += NEEDLE_EVERY) {
    const { y, slope } = hangsAt(x);
    // The needles stand out to both sides of the string and lean along it, as foil does.
    const angle = slope + (next() < 0.5 ? 1 : -1) * (0.5 + next() * 1.25);
    const length = NEEDLE * (0.55 + next() * 0.6);
    needles[toneOf(next(), next(), next())] += `M${x.toFixed(1)} ${y.toFixed(1)}l${(Math.cos(angle) * length).toFixed(1)} ${(Math.sin(angle) * length).toFixed(1)}`;
  }

  // Stars and baubles take turns where two swags meet. On a computer only over the middle column: at the sides they
  // would lie on the buttons of the player.
  const ornaments: Ornament[] = [];
  for (let i = 1; i < swags; i++) {
    const x = i * each;
    if (x > from + SIDE_ROOM && x < to - SIDE_ROOM) ornaments.push({ x, string: 11 + (i % 3) * longer, isStar: ornaments.length % 2 === 0 });
  }

  const shine = Array.from({ length: glints }, (_, i) => {
    const x = ((i + 0.5 + (next() - 0.5) * 0.7) / glints) * width;
    return { x, y: hangsAt(x).y + (next() - 0.5) * 6, wait: next() * 2.4 };
  });
  return { string, needles, ornaments, shine };
}

const STAR = Array.from({ length: 10 }, (_, i) => {
  const angle = (i * Math.PI) / 5 - Math.PI / 2 + 0.12;
  const far = i % 2 ? 5.5 : 10.5;
  return `${i ? 'L' : 'M'}${(14 + Math.cos(angle) * far).toFixed(1)} ${(14 + Math.sin(angle) * far).toFixed(1)}`;
}).join('') + 'Z';

/** Stickers like the others in the app: a white paper edge around them. */
const Star = () => (
  <svg width={28} height={28} viewBox="0 0 28 28" fill="none">
    <path d={STAR} fill="#fff" stroke="#fff" strokeWidth={5} strokeLinejoin="round" />
    <path d={STAR} fill="#ffd25e" stroke="#ffd25e" strokeWidth={1.5} strokeLinejoin="round" />
    <path d="M10 12l3-4" stroke="#fff6d8" strokeWidth={1.8} strokeLinecap="round" />
  </svg>
);
const Bauble = () => (
  <svg width={28} height={28} viewBox="0 0 28 28" fill="none">
    <circle cx={14} cy={14} r={10.5} fill="#fff" />
    <circle cx={14} cy={14} r={8.3} fill="var(--color-vibrant)" />
    <path d="M6 15q8 4 16 0" stroke="#fff" strokeOpacity={0.75} strokeWidth={1.6} />
    <path d="M9.5 11q1.3-3 4-3.4" stroke="#fff" strokeWidth={1.7} strokeLinecap="round" />
    <rect x={11.4} y={2.6} width={5.2} height={3.6} rx={1} fill="#e0aa48" />
  </svg>
);

const onResize = (onChange: () => void) => {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
};
/** One text, so React sees that nothing has changed while the numbers stay the same. */
const readPlace = () => {
  const width = document.documentElement.clientWidth || window.innerWidth;
  const column = document.querySelector('.mw-content-column')?.getBoundingClientRect();
  return column?.width ? `${width} ${Math.round(column.left)} ${Math.round(column.right)}` : `${width} 0 ${width}`;
};

/** The tinsel hangs from the line under the header, on every page. Its stars and baubles hang there on Home: on the
    other pages a title or the Back button stands in their place. */
export const Tinsel = memo(function Tinsel({ hasOrnaments }: { hasOrnaments: boolean }) {
  const place = useSyncExternalStore(onResize, readPlace);
  const { string, needles, ornaments, shine, width } = useMemo(() => {
    const [width, from, to] = place.split(' ').map(Number);
    return { width, ...hangTinsel({ width, from, to }) };
  }, [place]);
  return (
    <div aria-hidden="true" data-testid="tinsel" className="mw-tinsel">
      {hasOrnaments && ornaments.map((o, i) => (
        <span key={o.x} className="mw-tinsel-drop" data-kind={o.isStar ? 'star' : 'bauble'} style={{ left: o.x, animationDelay: `${-i * 0.7}s` }}>
          <i style={{ height: o.string }} />
          {o.isStar ? <Star /> : <Bauble />}
        </span>
      ))}
      <svg className="mw-tinsel-string" width={width} height={30} viewBox={`0 0 ${width} 30`} fill="none" strokeLinecap="round" strokeWidth={1.1}>
        <path d={string} stroke="#b9822f" strokeWidth={4.2} />
        {needles.map((d, i) => <path key={TONES[i]} d={d} stroke={TONES[i]} />)}
      </svg>
      {shine.map((s) => <i key={s.x} className="mw-tinsel-glint" style={{ left: s.x, top: s.y, animationDelay: `${s.wait.toFixed(2)}s` }} />)}
    </div>
  );
});

const FOIL = ['#ffd06a', '#fff3cf', 'var(--color-vibrant)', '#d79c3b', 'var(--color-paper)'];
/** Foil strips fall over the app once, as the snow does at Christmas: in front of the pages, behind menus and dialogs. */
export const FoilFall = memo(function FoilFall({ count }: { count: number }) {
  const [strips] = useState(() =>
    Array.from({ length: count }, (_, i) => ({
      // One strip in each part of the screen, so there are no holes and no heaps.
      left: ((i + Math.random()) / count) * 100,
      fall: 3.6 + Math.random() * 2.6,
      wait: Math.random() * 2.6,
      turn: Math.random() * 180,
      width: 4 + (i % 3),
      height: 11 + Math.random() * 9,
      color: FOIL[i % FOIL.length],
    })),
  );
  return (
    <div aria-hidden="true" data-testid="foil-fall" className="mw-snow">
      {strips.map((s, i) => (
        <span key={i} className="mw-foil" style={{ left: `${s.left}%`, animationDuration: `${s.fall}s`, animationDelay: `${s.wait}s` }}>
          <i style={{ width: s.width, height: s.height, rotate: `${s.turn}deg`, background: s.color, animationDelay: `${s.wait}s` }} />
        </span>
      ))}
    </div>
  );
});

/** A small party hat on the corner of the cover in the mini player. */
export const PartyHat = () => (
  <svg aria-hidden="true" data-testid="party-hat" className="mw-party-hat" viewBox="0 0 40 46" fill="none">
    <path d="M20 7L34 37Q20 43 6 37Z" fill="#fff" stroke="#fff" strokeWidth={6} strokeLinejoin="round" />
    <circle cx={20} cy={7} r={8} fill="#fff" />
    <path d="M20 7L34 37Q20 43 6 37Z" fill="var(--color-vibrant)" />
    <path d="M16 15.5Q20 18 24 15.5L27 22Q20 26 13 22ZM10 28.5Q20 34 30 28.5L32.5 34Q20 40 7.5 34Z" fill="#ffd25e" />
    <circle cx={20} cy={7} r={5} fill="#ffd25e" />
  </svg>
);
