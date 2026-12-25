"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "../icons";
import "../pages.css";

/**
 * A row of cards that scrolls sideways. On a computer with a mouse, two arrow stickers come in while the
 * pointer is on the row: each press goes one view further, and at an end of the row its arrow goes away.
 * The arrows are for the mouse only. A keyboard goes from card to card, and the row follows the focus.
 */
export function Shelf({
  scrollRef,
  className = "",
  children,
}: {
  scrollRef: React.RefObject<HTMLDivElement | null>;
  className?: string;
  children: React.ReactNode;
}) {
  const [edges, setEdges] = useState({ left: false, right: false });

  const readEdges = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdges((was) => (was.left === left && was.right === right ? was : { left, right }));
  }, [scrollRef]);

  // The row gets its width from the page, and its length from the cards.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(readEdges);
    observer.observe(el);
    return () => observer.disconnect();
  }, [scrollRef, readEdges]);
  const count = React.Children.count(children);
  useEffect(readEdges, [readEdges, count]);

  const go = (side: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: side * Math.max(200, el.clientWidth - 160), behavior: reduced ? "auto" : "smooth" });
  };

  const arrow = (side: "left" | "right", Icon: typeof ChevronLeftIcon) => (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      data-testid={`shelf-arrow-${side}`}
      data-on={edges[side]}
      // The arrow never takes the focus, so it can stay out of the reading order.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => go(side === "left" ? -1 : 1)}
      className={`mw-paper-btn pg-shelf-arrow pg-shelf-arrow-${side}`}
    >
      <Icon size={20} />
    </button>
  );

  return (
    <div className="pg-shelf relative w-full min-w-0">
      <div ref={scrollRef} onScroll={readEdges} className={className}>
        {children}
      </div>
      {arrow("left", ChevronLeftIcon)}
      {arrow("right", ChevronRightIcon)}
    </div>
  );
}
