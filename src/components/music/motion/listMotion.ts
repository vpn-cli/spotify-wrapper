import { useLayoutEffect, useRef } from "react";
import { makeGhost, play, prefersReducedMotion } from "./play";
import { cssExitEase, cssSpring } from "@/lib/motion/presets";

const ids = new WeakMap<object, number>();
let nextId = 1;

/**
 * A key for each row that stays with its song when the list changes: the queue keeps the same objects when
 * it moves, adds or removes songs. React then moves the row too, so the focus stays on it.
 */
export function rowKeys(items: readonly object[]): string[] {
  const used = new Set<string>();
  return items.map((item) => {
    let id = ids.get(item);
    if (!id) ids.set(item, (id = nextId++));
    let key = `row-${id}`;
    for (let copy = 2; used.has(key); copy++) key = `row-${id}-${copy}`;
    used.add(key);
    return key;
  });
}

interface Row {
  node: HTMLElement;
  top: number;
  height: number;
  left: number;
  width: number;
}

const LEAVE_MS = 170;

function measure(list: HTMLElement, keys: string[]): Map<string, Row> {
  const rows = new Map<string, Row>();
  const nodes = Array.from(list.children).filter((el): el is HTMLElement => el instanceof HTMLElement && !("ghost" in el.dataset));
  keys.forEach((key, i) => {
    const node = nodes[i];
    if (node) rows.set(key, { node, top: node.offsetTop, height: node.offsetHeight, left: node.offsetLeft, width: node.offsetWidth });
  });
  return rows;
}

/**
 * Moves the rows of a list with purpose when its keys change: a new song rises in, a removed one slides out,
 * a played one leaves at the top, and the others close or open the gap. Only transform and opacity, only the
 * rows on screen, and never on the first show, when a whole new list comes, or when a search picks the rows.
 *
 * `list` holds one element per key, in the same order, first (more may follow). It must be `relative`.
 * `place` is the place of the playing song: it says if a row left because the queue went on.
 * `search` is the text that picks the rows, if there is one.
 * A row that was dragged there (useRowDrag sets `data-settled`) lies in its new place already, and so do the others.
 */
export function useListMotion(list: React.RefObject<HTMLElement | null>, keys: string[], place: number, search = ""): void {
  const before = useRef<{ list: HTMLElement; id: string; search: string; rows: Map<string, Row>; place: number } | null>(null);
  const id = keys.join(" ");

  useLayoutEffect(() => {
    const el = list.current;
    if (!el || typeof el.animate !== "function") {
      before.current = null;
      return;
    }
    const last = before.current;
    // Another tab puts a new list on the page with the same rows, so this looks at the list too.
    if (last?.list === el && last.id === id) {
      Object.assign(last, { place, search });
      return;
    }
    const rows = measure(el, keys);
    before.current = { list: el, id, search, rows, place };
    if (last?.list !== el || last.search !== search || "settled" in el.dataset || prefersReducedMotion()) return;
    if (!keys.some((key) => last.rows.has(key))) return;

    const scroller = el.closest<HTMLElement>(".custom-scrollbar") ?? el;
    const base = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    const isSeen = (top: number, height: number) => base + top + height > -height && base + top < scroller.clientHeight + height;

    for (const [key, row] of rows) {
      const old = last.rows.get(key);
      if (!old) {
        if (isSeen(row.top, row.height)) {
          const from = place < last.place ? -row.height * 0.7 : 10;
          play(row.node, [{ opacity: 0, transform: `translateY(${from}px) scale(0.97)` }, { opacity: 1, transform: "none" }], {
            id: "row",
            ...cssSpring.snappy,
          });
        }
        continue;
      }
      // A row that still moves goes on from where the eye sees it.
      const running = row.node.getAnimations().find((a) => a.id === "row");
      const drift = running ? new DOMMatrixReadOnly(getComputedStyle(row.node).transform).m42 : 0;
      const shift = old.top - row.top + drift;
      if (Math.abs(shift) < 1 || !(isSeen(row.top, row.height) || isSeen(old.top, old.height))) continue;
      play(row.node, [{ transform: `translateY(${shift}px)` }, { transform: "none" }], { id: "row", ...cssSpring.snappy });
    }

    const played = place > last.place;
    for (const [key, old] of last.rows) {
      if (rows.has(key) || !isSeen(old.top, old.height)) continue;
      const ghost = makeGhost(old.node);
      Object.assign(ghost.style, {
        position: "absolute",
        left: `${old.left}px`,
        top: `${old.top}px`,
        width: `${old.width}px`,
        height: `${old.height}px`,
        margin: "0",
      });
      el.append(ghost);
      const gone = play(
        ghost,
        [{ opacity: 1, transform: "none" }, { opacity: 0, transform: played ? `translateY(${-old.height * 0.7}px)` : "translateX(28px)" }],
        { id: "row", duration: LEAVE_MS, easing: cssExitEase, fill: "forwards" }
      );
      const remove = () => ghost.remove();
      if (gone) gone.finished.then(remove, remove);
      else remove();
    }
  });
}

/** A list that comes from the side of its tab: from the right for the right tab, from the left for the left one. */
export function slideIn(el: HTMLElement | null, from: 1 | -1): void {
  const isStill = prefersReducedMotion();
  play(
    el,
    [{ opacity: 0, ...(isStill ? {} : { transform: `translateX(${from * 28}px)` }) }, { opacity: 1, ...(isStill ? {} : { transform: "none" }) }],
    { id: "side", ...(isStill ? { duration: 150 } : cssSpring.snappy) }
  );
}
