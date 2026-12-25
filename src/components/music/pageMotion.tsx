"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { morphStore } from "@/lib/motion/morphStore";
import { stagger } from "@/lib/motion/presets";
import "./pages.css";

/**
 * The motion of the pages (Home, the tabs, the detail pages and Search). The CSS is in pages.css.
 * CSS starts and ends every entrance, so the content shows even if this code never loads.
 */

/** The last of 8 items has come to rest: 7 steps of 40 ms and 220 ms. */
const ARRIVAL_MS = 7 * stagger.each * 1000 + 220 + 120;

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * True on a page that Back shows again. It finds the cover of the detail page that it comes from as the
 * active morph; a page that a tab opens finds none. `ownId` is the id of a detail page, whose own cover
 * is the active morph while it opens.
 */
export function useCameBack(ownId?: string): boolean {
  const [cameBack] = useState(() => {
    const active = morphStore.getSnapshot();
    return active !== null && active.entityId !== ownId;
  });
  return cameBack;
}

/**
 * True while the first items of a page come in: from the first moment the content is ready until they
 * rest. Once for each visit: a data refresh does not start it again, and neither does Back.
 */
export function useArrival(ready: boolean, ownId?: string): boolean {
  const isReturn = useCameBack(ownId);
  const [isOver, setIsOver] = useState(isReturn);
  useEffect(() => {
    if (!ready || isOver) return;
    const timer = window.setTimeout(() => setIsOver(true), ARRIVAL_MS);
    return () => window.clearTimeout(timer);
  }, [ready, isOver]);
  return ready && !isOver;
}

/** The class and the delay of one item that comes in (at most 8). Item 0 is the page title. */
export function arriveItem(isArriving: boolean, index: number, className = ""): { className?: string; style?: React.CSSProperties } {
  if (!isArriving || index >= stagger.maxItems) return { className: className || undefined };
  return {
    className: className ? `mw-stagger-item ${className}` : "mw-stagger-item",
    style: { "--i": index } as React.CSSProperties,
  };
}

/** The lines of a detail header (name, numbers, buttons) come in one after the other. CSS does it. */
export function arriveLines(isArriving: boolean): { "data-arriving"?: "" } {
  return isArriving ? { "data-arriving": "" } : {};
}

/**
 * A list of song rows that comes in. While it waits, `skeleton` holds its place, and then fades out over
 * the rows. Only this wrapper renders again at the end, not the rows: a list can have hundreds.
 */
export function Arrive({
  ready,
  ownId,
  skeleton,
  className = "",
  children,
}: {
  ready: boolean;
  ownId?: string;
  skeleton?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const isArriving = useArrival(ready, ownId);
  const [hasWaited] = useState(!ready);
  return (
    <div className={`pg-list relative min-w-0 ${className}`} data-arriving={isArriving ? "" : undefined}>
      {ready && children}
      {skeleton && (!ready || (hasWaited && isArriving)) && (
        <div key="wait" className={ready ? "pg-wait-out" : undefined} aria-hidden={ready || undefined}>
          {skeleton}
        </div>
      )}
    </div>
  );
}

/**
 * Two class names that take turns: "a", "b", "a"... Each change of `value` gives the other one, so a CSS
 * animation starts again without a new element. Empty until the first change: nothing plays on first show.
 */
export function useReplay(value: string | number | boolean | null | undefined): "" | "a" | "b" {
  const [state, setState] = useState({ value, run: 0 });
  if (state.value !== value) setState({ value, run: state.run + 1 });
  return state.run === 0 ? "" : state.run % 2 ? "a" : "b";
}

/**
 * Content that changes with a choice (a time range, a page, a sort). It comes in from the side of the
 * new choice: `at` is its place in the row of choices. With text it comes from below. `isBusy` softens
 * the old content while the new one loads.
 */
export function Swap({
  at,
  isBusy = false,
  className = "",
  children,
  ...rest
}: {
  at: number | string;
  isBusy?: boolean;
} & React.HTMLAttributes<HTMLDivElement>) {
  const [state, setState] = useState({ at, run: 0, direction: 0 });
  if (state.at !== at) {
    const direction = typeof at === "number" && typeof state.at === "number" ? Math.sign(at - state.at) : 0;
    setState({ at, run: state.run + 1, direction });
  }
  return (
    <div
      {...rest}
      className={`pg-swap min-w-0 ${className}`}
      data-swap={state.run === 0 ? undefined : state.run % 2 ? "a" : "b"}
      data-busy={isBusy ? "" : undefined}
      aria-busy={isBusy}
      style={{ "--pg-dx": `${state.direction * 14}px`, "--pg-dy": state.direction === 0 ? "8px" : "0px" } as React.CSSProperties}
    >
      {children}
    </div>
  );
}

/**
 * The newest value that has loaded, with the choice it belongs to. While the next choice loads, the old
 * content stays in its place, so the page does not shrink to one line and grow again.
 */
export function useKept<T, K>(value: T | undefined, choice: K): { value: T | undefined; choice: K; isOld: boolean } {
  const kept = useRef<{ value: T; choice: K } | null>(null);
  useEffect(() => {
    if (value !== undefined) kept.current = { value, choice };
  });
  if (value !== undefined) return { value, choice, isOld: false };
  const last = kept.current;
  return last ? { ...last, isOld: true } : { value: undefined, choice, isOld: false };
}

/** Only what is near the screen moves, and never more than this. */
const MAX_MOVING = 24;

function canAnimate(box: HTMLElement): boolean {
  return typeof box.animate === "function" && !prefersReducedMotion();
}

function isNearScreen(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.bottom > -120 && r.top < window.innerHeight + 120;
}

/** The same curves as --ease-out and --ease-sheet in globals.css. */
const GLIDE = { duration: 280, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };
const LEAVE = { duration: 220, easing: "cubic-bezier(0.32, 0.72, 0, 1)" };

/**
 * The children of a list or grid glide to their new places when `order` changes (a filter, a sort, a
 * deleted card), and a new child comes up. React keeps the element of a child with the same key.
 * It measures after each draw: a card that only got taller also moves the cards under it.
 */
export function useGlide(ref: React.RefObject<HTMLElement | null>, order: string): void {
  const places = useRef(new Map<Element, { x: number; y: number }>());
  const width = useRef(0);
  const lastOrder = useRef(order);
  useLayoutEffect(() => {
    const isSameOrder = lastOrder.current === order;
    lastOrder.current = order;
    const box = ref.current;
    if (!box) {
      places.current.clear();
      return;
    }
    // After a resize the old places say nothing about the new ones.
    const before = width.current === box.clientWidth ? places.current : new Map<Element, { x: number; y: number }>();
    width.current = box.clientWidth;
    const after = new Map<Element, { x: number; y: number }>();
    const children = Array.from(box.children).filter((el): el is HTMLElement => el instanceof HTMLElement && !el.dataset.ghost);
    for (const el of children) after.set(el, { x: el.offsetLeft, y: el.offsetTop });
    places.current = after;
    if (isSameOrder || before.size === 0 || !canAnimate(box)) return;
    let moving = 0;
    for (const el of children) {
      if (moving >= MAX_MOVING) break;
      const from = before.get(el);
      const to = after.get(el)!;
      if (from && from.x === to.x && from.y === to.y) continue;
      if (!isNearScreen(el)) continue;
      moving += 1;
      const dx = from ? from.x - to.x : 0;
      const dy = from ? from.y - to.y : 0;
      // A long way is not a move that an eye can follow: such a card comes up in its new place.
      if (from && Math.abs(dy) < 700) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], GLIDE);
      else el.animate([{ opacity: 0, transform: "scale(0.96)" }, { opacity: 1, transform: "none" }], GLIDE);
    }
  });
}

/** New rows at the end of a list ("Show all") come up one after the other, at most 8. */
export function useRowsAdded(ref: React.RefObject<HTMLElement | null>, count: number): void {
  const previous = useRef(count);
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = count;
    const rows = ref.current?.querySelector<HTMLElement>(".mw-song-rows");
    if (!rows || from === 0 || count <= from || !canAnimate(rows)) return;
    Array.from(rows.children)
      .slice(from, from + stagger.maxItems)
      .forEach((row, i) => {
        row.animate(
          [{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }],
          { ...GLIDE, duration: 220, delay: i * stagger.each * 1000, fill: "backwards" }
        );
      });
  }, [ref, count]);
}

/**
 * A card that is deleted peels off like a sticker. The app removes the card at once; a copy of it plays
 * the exit in its place. The copy takes no input, and screen readers don't find it.
 */
export function peelOff(card: HTMLElement | null): void {
  const box = card?.offsetParent;
  if (!card || !(box instanceof HTMLElement) || !canAnimate(card)) return;
  const copy = card.cloneNode(true) as HTMLElement;
  for (const el of [copy, ...Array.from(copy.querySelectorAll<HTMLElement>("[data-testid], [id]"))]) {
    el.removeAttribute("data-testid");
    el.removeAttribute("id");
  }
  copy.dataset.ghost = "";
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  Object.assign(copy.style, {
    position: "absolute",
    left: `${card.offsetLeft}px`,
    top: `${card.offsetTop}px`,
    width: `${card.offsetWidth}px`,
    height: `${card.offsetHeight}px`,
    transform: getComputedStyle(card).transform,
    margin: "0",
    pointerEvents: "none",
    zIndex: "1",
  });
  box.append(copy);
  const exit = copy.animate(
    [
      { opacity: 1, translate: "0 0", rotate: "0deg", scale: "1" },
      { opacity: 0, translate: "0 28px", rotate: "5deg", scale: "0.94" },
    ],
    { ...LEAVE, fill: "forwards" }
  );
  const clean = () => copy.remove();
  exit.finished.then(clean, clean);
}

/** Rows that hold the place of songs while they load: the same height and paper as the real ones. */
export function RowsLoading({
  label,
  rows = 6,
  isRound = false,
  framed = true,
  coverClass = "",
}: {
  label: string;
  rows?: number;
  isRound?: boolean;
  /** False when the list is already inside a panel. */
  framed?: boolean;
  /** Album songs have no covers on phones. */
  coverClass?: string;
}) {
  return (
    <div role="status" className="min-w-0">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className={`mw-song-lines flex flex-col animate-pulse motion-reduce:animate-none ${framed ? "mw-song-panel" : ""}`}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="pg-wait-row">
            <span className={`pg-wait-cover ${isRound ? "rounded-full" : "rounded-[var(--radius-thumb)]"} ${coverClass}`} />
            <span className="flex-1 min-w-0 flex flex-col gap-2">
              <span className="pg-wait-line" style={{ width: `${62 - ((i * 17) % 28)}%` }} />
              <span className="pg-wait-line pg-wait-line-2" style={{ width: `${38 - ((i * 11) % 16)}%` }} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Cushions that hold the place of sticker cards while they load. */
export function CardsLoading({ label, cards = 6, className = "", cardClassName = "" }: { label: string; cards?: number; className?: string; cardClassName?: string }) {
  return (
    <div role="status" className="min-w-0">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className={`animate-pulse motion-reduce:animate-none ${className}`}>
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className={cardClassName}>
            <div className="mw-cushion pg-wait-fill aspect-square w-full" />
            <div className="pt-2.5 pb-1 px-1 flex flex-col gap-1.5">
              <span className="pg-wait-line pg-wait-title" style={{ width: `${78 - ((i * 13) % 30)}%` }} />
              <span className="pg-wait-line pg-wait-line-2" style={{ width: "44%" }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
