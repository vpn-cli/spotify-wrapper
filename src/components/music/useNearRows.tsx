import React, { startTransition, useLayoutEffect, useRef, useState } from 'react';

/** Even, so that the rows keep their left and right lean when a block above them is drawn. */
const BLOCK = 20;
/** A block is drawn when it is this near to the screen. */
const NEAR_PX = 800;
/** Up to this many songs the whole list comes, a moment after it opens: then the browser's own search finds each song. */
const WHOLE_LIST = 100;
const REST_AFTER_MS = 400;

function scrollParent(element: HTMLElement): HTMLElement | null {
  for (let el = element.parentElement; el; el = el.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  }
  return null;
}

/**
 * Long song lists: only the blocks of rows near the screen are drawn, also after a jump far down the list. A drawn
 * row stays. A block that is not there yet keeps its height, so the scroll bar is right and a saved scroll place
 * can be reached at once. A list of up to 100 songs is whole a moment after it opens. Use: `const drawRows = useNearRows(songs.length)`, then `{drawRows((i) => <Row key=... />)}`.
 */
export function useNearRows(total: number): (row: (index: number) => React.ReactNode) => React.ReactNode[] {
  const [drawn, setDrawn] = useState<ReadonlySet<number>>(() => new Set([0, 1]));
  const gapsRef = useRef(new Map<number, HTMLElement>());

  useLayoutEffect(() => {
    const gaps = [...gapsRef.current].sort(([a], [b]) => a - b);
    if (gaps.length === 0) return;
    const draw = (blocks: number[]) => setDrawn((old) => new Set([...old, ...blocks]));
    if (typeof IntersectionObserver === 'undefined') {
      draw(gaps.map(([block]) => block));
      return;
    }
    // All the rows above the first gap are drawn: they give the height of one row.
    const [firstBlock, firstGap] = gaps[0];
    const firstRow = firstGap.parentElement!.firstElementChild!;
    const rowHeight = (firstGap.getBoundingClientRect().top - firstRow.getBoundingClientRect().top) / (firstBlock * BLOCK) || 64;
    for (const [block, gap] of gaps) gap.style.height = `${Math.round(Math.min(BLOCK, total - block * BLOCK) * rowHeight)}px`;

    const blockOf = new Map<Element, number>(gaps.map(([block, gap]) => [gap, block]));
    const observer = new IntersectionObserver(
      (entries) => {
        const near = entries.filter((entry) => entry.isIntersecting).map((entry) => blockOf.get(entry.target)!);
        if (near.length > 0) startTransition(() => draw(near));
      },
      { root: scrollParent(firstGap), rootMargin: `${NEAR_PX}px 0px` }
    );
    for (const [, gap] of gaps) observer.observe(gap);
    const rest = total <= WHOLE_LIST ? setTimeout(() => startTransition(() => draw(gaps.map(([block]) => block))), REST_AFTER_MS) : undefined;
    return () => {
      clearTimeout(rest);
      observer.disconnect();
    };
  }, [drawn, total]);

  return (row) => {
    const out: React.ReactNode[] = [];
    for (let block = 0; block * BLOCK < total; block++) {
      if (drawn.has(block)) {
        const end = Math.min(total, (block + 1) * BLOCK);
        for (let i = block * BLOCK; i < end; i++) out.push(row(i));
        continue;
      }
      // Two elements for an even number of rows: `:nth-child(even)` keeps its meaning for the rows after them.
      out.push(
        <div
          key={`gap-${block}`}
          ref={(el) => {
            if (el) gapsRef.current.set(block, el);
            else gapsRef.current.delete(block);
          }}
          aria-hidden="true"
          data-rows-gap=""
          className="shrink-0"
        />,
        <div key={`gap-${block}-end`} aria-hidden="true" hidden />
      );
    }
    return out;
  };
}

/** The queue starts with this many rows and grows by so many. */
const FIRST_ROWS = 60;
const STEP = 40;

/**
 * The queue: its motion and its drag count the rows from the top, so there is no gap between them. The list grows
 * downwards as the scroll comes near its end. `rowsBelow` goes right after the last row and keeps the height of the
 * songs that are not there yet. While a song is held (useRowDrag), nothing grows: a new list would end the drag.
 */
export function useRowsFromTop(total: number): { shown: number; rowsBelow: React.ReactNode } {
  const [drawn, setDrawn] = useState(FIRST_ROWS);
  const belowRef = useRef<HTMLDivElement>(null);
  const shown = Math.min(total, drawn);

  useLayoutEffect(() => {
    const below = belowRef.current;
    if (!below) return;
    if (typeof IntersectionObserver === 'undefined') {
      setDrawn(total);
      return;
    }
    const list = below.parentElement!;
    const rowHeight = (below.getBoundingClientRect().top - list.firstElementChild!.getBoundingClientRect().top) / shown || 64;
    below.style.height = `${Math.round((total - shown) * rowHeight)}px`;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        clearTimeout(timer);
        const near = entries.at(-1)!;
        if (!near.isIntersecting) return;
        // A jump far down: enough rows for that place in one go.
        const missing = near.rootBounds ? Math.ceil((near.rootBounds.bottom - near.boundingClientRect.top) / rowHeight) : 0;
        const grow = () => {
          if ('rowDrag' in list.dataset) timer = setTimeout(grow, 300);
          else startTransition(() => setDrawn(shown + Math.max(STEP, missing)));
        };
        grow();
      },
      { root: scrollParent(below), rootMargin: `${NEAR_PX}px 0px` }
    );
    observer.observe(below);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [shown, total]);

  return { shown, rowsBelow: shown < total ? <div ref={belowRef} aria-hidden="true" data-rows-gap="" className="shrink-0" /> : null };
}
