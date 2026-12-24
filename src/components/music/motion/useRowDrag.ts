"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { haptic } from "@/lib/haptics";
import { cssExitEase } from "@/lib/motion/presets";
import { prefersReducedMotion } from "./play";
import "./row-drag.css";

/** A finger that rests this long on a row picks it up. Less is a tap or the start of a scroll. */
const HOLD_MS = 300;
/** A finger that moves more than this before that scrolls the list. */
const SLOP_PX = 8;
/** A mouse picks the row up as soon as it moves this far. */
const MOUSE_START_PX = 5;
/** Near the top and the bottom of the list it scrolls by itself, faster closer to the edge. */
const EDGE_PX = 72;
/** At the edge itself, in px per ms. */
const EDGE_SPEED = 0.85;
const DROP_MS = 170;
/** So far past the line between two places the row takes the next one. */
const SLACK_PX = 4;

const ROWS = ":scope > .mw-row:not([data-ghost])";
/** Buttons of a row keep their own job. The big play button of a phone row is the row itself. */
const OWN_JOB = "button:not(.mw-row-main), a, input, [role='button']";

interface Drag {
  list: HTMLElement;
  scroller: HTMLElement;
  row: HTMLElement;
  rows: { node: HTMLElement; top: number; height: number }[];
  /** The space between two rows. */
  gap: number;
  slot: HTMLElement;
  from: number;
  to: number;
  startY: number;
  lastY: number;
  startScroll: number;
  /** The frame of the scroll at an edge, and the time of the last one. */
  frame: number;
  frameAt: number;
  isFalling: boolean;
  fall?: Animation;
}

interface Attached {
  list: HTMLElement;
  detach: () => void;
  /** Drops everything at once: the list under the finger is not the same any more. */
  abort: () => void;
}

/**
 * The place of the held row when its middle is at `middle`: the nearest one. It leaves the place it has now
 * only when the row is a little past the line between the two, so a finger on that line does not flicker.
 */
export function placeFor(middle: number, now: number, rows: readonly { top: number; height: number }[]): number {
  const center = (i: number) => rows[i].top + rows[i].height / 2;
  let to = now;
  while (to < rows.length - 1 && middle > (center(to) + center(to + 1)) / 2 + SLACK_PX) to++;
  while (to > 0 && middle < (center(to) + center(to - 1)) / 2 - SLACK_PX) to--;
  return to;
}

/**
 * Hold a row and drag it to a new place: a finger holds first, so the list still scrolls, and a mouse just
 * drags. Alt + Up and Alt + Down do the same from the keyboard. The row follows the finger, the other rows make
 * room, and a dashed place shows where it lands. All of that is transforms on the elements: React hears of
 * the move once, when the row is down.
 *
 * `list` holds the rows (`.mw-row`) and must be `relative`. It scrolls in the nearest `.custom-scrollbar`.
 * `itemsKey` names the rows in their order: when it changes under the finger (the next song starts), the drag ends.
 * `onMove` gets the old and the new place in the list.
 */
export function useRowDrag(
  list: React.RefObject<HTMLElement | null>,
  { enabled, itemsKey, onMove }: { enabled: boolean; itemsKey: string; onMove: (from: number, to: number) => void }
): void {
  const latestMove = useRef(onMove);
  const attached = useRef<Attached | null>(null);

  // The list comes and goes with its tab, so each render looks if it is still the same element.
  useEffect(() => {
    latestMove.current = onMove;
    const el = enabled ? list.current : null;
    if ((attached.current?.list ?? null) === el) return;
    attached.current?.detach();
    attached.current = el ? attach(el, latestMove) : null;
  });

  // Before the browser draws: the rows have moved already.
  useLayoutEffect(() => () => attached.current?.abort(), [itemsKey]);

  useEffect(
    () => () => {
      attached.current?.detach();
      attached.current = null;
    },
    []
  );
}

function attach(list: HTMLElement, latestMove: React.RefObject<(from: number, to: number) => void>): Attached {
  let drag: Drag | null = null;
  let hold: { timer: number; frame: number; x: number; y: number } | null = null;
  let mouse: { row: HTMLElement; x: number; y: number } | null = null;
  let skipClick = false;
  let skipTimer = 0;

  const rowOf = (target: EventTarget | null) => {
    if (!(target instanceof Element) || target.closest(OWN_JOB)) return null;
    const row = target.closest<HTMLElement>(".mw-row");
    return row?.parentElement === list ? row : null;
  };

  const draw = () => {
    if (!drag || drag.isFalling) return;
    const { rows, from, row, slot, gap } = drag;
    const own = rows[from];
    const last = rows[rows.length - 1];
    const wish = drag.lastY - drag.startY + drag.scroller.scrollTop - drag.startScroll;
    const dy = Math.max(rows[0].top - own.top - 10, Math.min(wish, last.top + last.height - own.top - own.height + 10));
    // `translate` and not `transform`: the tilt of the row would turn a transform too, and the row would drift sideways.
    row.style.translate = `0 ${dy}px`;

    const to = placeFor(own.top + dy + own.height / 2, drag.to, rows);
    if (to === drag.to) return;
    drag.to = to;
    haptic("select");
    const step = own.height + gap;
    rows.forEach(({ node }, i) => {
      if (i === from) return;
      const shift = i > from && i <= to ? -step : i < from && i >= to ? step : 0;
      node.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : "";
    });
    slot.style.transform = `translate3d(0, ${landing(drag) - own.top}px, 0)`;
  };

  const scrollAtEdge = (time: number) => {
    if (!drag || drag.isFalling) return;
    const box = drag.scroller.getBoundingClientRect();
    const above = box.top + EDGE_PX - drag.lastY;
    const below = drag.lastY - (box.bottom - EDGE_PX);
    const pull = above > 0 ? -above : below > 0 ? below : 0;
    if (!pull) {
      drag.frame = 0;
      return;
    }
    const ms = drag.frameAt ? Math.min(time - drag.frameAt, 40) : 16;
    drag.frameAt = time;
    const share = Math.min(1, Math.abs(pull) / EDGE_PX);
    drag.scroller.scrollTop += Math.sign(pull) * share * share * EDGE_SPEED * ms;
    draw();
    drag.frame = requestAnimationFrame(scrollAtEdge);
  };

  const moveTo = (y: number) => {
    if (!drag || drag.isFalling) return;
    drag.lastY = y;
    draw();
    if (drag.frame) return;
    drag.frameAt = 0;
    drag.frame = requestAnimationFrame(scrollAtEdge);
  };

  const pickUp = (row: HTMLElement, y: number) => {
    const nodes = Array.from(list.querySelectorAll<HTMLElement>(ROWS));
    const from = nodes.indexOf(row);
    if (from < 0 || nodes.length < 2) return;
    const rows = nodes.map((node) => ({ node, top: node.offsetTop, height: node.offsetHeight }));
    const scroller = list.closest<HTMLElement>(".custom-scrollbar") ?? list;
    const slot = document.createElement("div");
    slot.dataset.ghost = "";
    slot.setAttribute("aria-hidden", "true");
    slot.className = "mw-drop-slot";
    slot.style.top = `${rows[from].top}px`;
    slot.style.height = `${rows[from].height}px`;
    list.append(slot);
    list.dataset.rowDrag = "";
    row.dataset.lifted = "";
    drag = {
      list,
      scroller,
      row,
      rows,
      gap: Math.max(0, rows[1].top - rows[0].top - rows[0].height),
      slot,
      from,
      to: from,
      startY: y,
      lastY: y,
      startScroll: scroller.scrollTop,
      frame: 0,
      frameAt: 0,
      isFalling: false,
    };
    haptic("grip");
    window.getSelection()?.removeAllRanges();
    scroller.addEventListener("scroll", draw, { passive: true }); // the wheel of a mouse, while the button is down
    window.addEventListener("keydown", onEscape, true);
    window.addEventListener("blur", cancel);
  };

  /** Takes every trace of the drag away at once: the rows then stand where React puts them. */
  const clear = () => {
    if (!drag) return;
    cancelAnimationFrame(drag.frame);
    drag.fall?.cancel();
    window.removeEventListener("keydown", onEscape, true);
    window.removeEventListener("blur", cancel);
    drag.scroller.removeEventListener("scroll", draw);
    drag.slot.remove();
    delete list.dataset.rowDrag;
    delete list.dataset.rowDrop;
    delete drag.row.dataset.lifted;
    drag.row.style.translate = "";
    for (const { node } of drag.rows) node.style.transform = "";
    drag = null;
  };

  const putDown = (isCancelled: boolean) => {
    const now = drag;
    if (!now || now.isFalling) return;
    now.isFalling = true;
    cancelAnimationFrame(now.frame);
    // The click of this press comes right after it, or not at all.
    window.clearTimeout(skipTimer);
    skipTimer = window.setTimeout(() => (skipClick = false), 60);
    if (isCancelled) {
      now.to = now.from;
      for (const { node } of now.rows) if (node !== now.row) node.style.transform = "";
      now.slot.style.transform = "";
    }
    list.dataset.rowDrop = "";
    const done = () => {
      if (drag !== now) return;
      const { from, to } = now;
      // The rows already stand in their new places, so the list motion has nothing to show.
      if (from !== to) list.dataset.settled = "";
      flushSync(() => {
        clear();
        if (from !== to) latestMove.current(from, to);
      });
      delete list.dataset.settled;
    };
    if (prefersReducedMotion() || typeof now.row.animate !== "function") return done();
    now.fall = now.row.animate(
      [{ translate: now.row.style.translate || "0 0px" }, { translate: `0 ${landing(now) - now.rows[now.from].top}px` }],
      { duration: DROP_MS, easing: cssExitEase, fill: "forwards" }
    );
    now.fall.finished.then(done, () => {});
    haptic("tap");
  };
  const cancel = () => {
    endMouse();
    putDown(true);
  };

  const stopHold = () => {
    if (hold) {
      window.clearTimeout(hold.timer);
      cancelAnimationFrame(hold.frame);
    }
    hold = null;
    window.removeEventListener("touchmove", onHoldMove, true);
  };

  // --- Finger ---
  const onTouchStart = (e: TouchEvent) => {
    stopHold();
    skipClick = false;
    if (e.touches.length !== 1) return cancel();
    const row = rowOf(e.target);
    if (!row || drag) return;
    const { clientX: x, clientY: y } = e.touches[0];
    const press = { timer: 0, frame: 0, x, y };
    const lift = () => {
      stopHold();
      skipClick = true;
      takeFinger();
      pickUp(row, y);
    };
    // On a busy phone this timer can run before moves that came earlier. They come with the next frame, so it
    // waits for that one and the task after it: a swipe has then ended the hold.
    press.timer = window.setTimeout(() => {
      press.frame = requestAnimationFrame(() => {
        press.timer = window.setTimeout(lift, 0);
      });
    }, HOLD_MS);
    hold = press;
    window.addEventListener("touchmove", onHoldMove, { passive: true, capture: true });
  };
  // First in line on the window until the finger is up, also when the drag ended before that: the sheet and the
  // list must not follow the finger that held a row.
  const onTouchMove = (e: TouchEvent) => {
    if (e.cancelable) e.preventDefault();
    e.stopImmediatePropagation();
    if (e.touches[0]) moveTo(e.touches[0].clientY);
  };
  // The end of a touch on a row that is gone does not reach the window, so the next touch frees it too.
  const FREES = ["touchend", "touchcancel", "touchstart"] as const;
  const takeFinger = () => {
    window.addEventListener("touchmove", onTouchMove, { passive: false, capture: true });
    for (const type of FREES) window.addEventListener(type, freeFinger, true);
  };
  function freeFinger() {
    window.removeEventListener("touchmove", onTouchMove, { capture: true });
    for (const type of FREES) window.removeEventListener(type, freeFinger, true);
  }
  // On the window: when the finger pulls the sheet, the sheet keeps the moves for itself, and the list hears nothing.
  function onHoldMove(e: TouchEvent) {
    if (!hold || !e.touches[0]) return;
    if (Math.hypot(e.touches[0].clientX - hold.x, e.touches[0].clientY - hold.y) > SLOP_PX) stopHold();
  }
  // Not passive, and there from the start: Safari asks at the first touch if a move may be stopped.
  const mayStopMoves = () => {};
  const onTouchEnd = (e: TouchEvent) => {
    stopHold();
    if (!drag) return;
    if (e.cancelable) e.preventDefault(); // no click after a drag
    putDown(e.type === "touchcancel");
  };

  // --- Mouse ---
  const onMouseDown = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || drag) return;
    skipClick = false;
    const row = rowOf(e.target);
    if (!row) return;
    mouse = { row, x: e.clientX, y: e.clientY };
    window.addEventListener("pointermove", onMouseMove);
    window.addEventListener("pointerup", onMouseUp);
  };
  const onMouseMove = (e: PointerEvent) => {
    if (!mouse) return;
    if (!drag && Math.hypot(e.clientX - mouse.x, e.clientY - mouse.y) > MOUSE_START_PX) {
      skipClick = true;
      pickUp(mouse.row, mouse.y);
    }
    moveTo(e.clientY);
  };
  const onMouseUp = () => {
    endMouse();
    putDown(false);
  };
  function endMouse() {
    mouse = null;
    window.removeEventListener("pointermove", onMouseMove);
    window.removeEventListener("pointerup", onMouseUp);
  }

  // --- Keyboard ---
  function onEscape(e: KeyboardEvent) {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopImmediatePropagation(); // the sheet stays open
    cancel();
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!step || !e.altKey || drag) return;
    const row = (e.target as Element).closest<HTMLElement>(".mw-row");
    const nodes = Array.from(list.querySelectorAll<HTMLElement>(ROWS));
    const from = row ? nodes.indexOf(row) : -1;
    if (from < 0 || !nodes[from + step]) return;
    e.preventDefault();
    haptic("select");
    latestMove.current(from, from + step);
  };

  const onClick = (e: MouseEvent) => {
    if (!skipClick) return;
    skipClick = false;
    e.preventDefault();
    e.stopPropagation();
  };
  /** The browser's own menu on a long press, and its own drag of a picture. */
  const onOwnGesture = (e: Event) => {
    if (drag || hold || e.type === "dragstart") e.preventDefault();
  };

  list.addEventListener("touchstart", onTouchStart, { passive: true });
  list.addEventListener("touchmove", mayStopMoves, { passive: false });
  list.addEventListener("touchend", onTouchEnd);
  list.addEventListener("touchcancel", onTouchEnd);
  list.addEventListener("pointerdown", onMouseDown);
  list.addEventListener("keydown", onKeyDown);
  list.addEventListener("click", onClick, true);
  list.addEventListener("contextmenu", onOwnGesture);
  list.addEventListener("dragstart", onOwnGesture);

  const abort = () => {
    stopHold();
    endMouse();
    clear();
  };
  const detach = () => {
    abort();
    window.clearTimeout(skipTimer);
    list.removeEventListener("touchstart", onTouchStart);
    list.removeEventListener("touchmove", mayStopMoves);
    list.removeEventListener("touchend", onTouchEnd);
    list.removeEventListener("touchcancel", onTouchEnd);
    list.removeEventListener("pointerdown", onMouseDown);
    list.removeEventListener("keydown", onKeyDown);
    list.removeEventListener("click", onClick, true);
    list.removeEventListener("contextmenu", onOwnGesture);
    list.removeEventListener("dragstart", onOwnGesture);
  };
  return { list, detach, abort };
}

/** The top edge of the place where the held row lands. */
function landing({ rows, from, to }: Pick<Drag, "rows" | "from" | "to">): number {
  return to > from ? rows[to].top + rows[to].height - rows[from].height : rows[to].top;
}
