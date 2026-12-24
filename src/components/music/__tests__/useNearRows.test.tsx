import React from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useNearRows, useRowsFromTop } from '../useNearRows';

const ROW = 50;
let seen: ((gaps: Element[], place?: Partial<IntersectionObserverEntry>) => void) | undefined;
let root: Element | Document | null | undefined;

function List({ total }: { total: number }) {
  const drawRows = useNearRows(total);
  return (
    <div style={{ overflowY: 'auto' }} data-testid="scroller">
      <div>{drawRows((i) => <p key={i}>{i}</p>)}</div>
    </div>
  );
}
const rows = (box: HTMLElement) => [...box.querySelectorAll('p')].map((p) => Number(p.textContent));
const gaps = (box: HTMLElement) => [...box.querySelectorAll<HTMLElement>('[data-rows-gap]')];
/** The songs that lean to the other side: the even children of the list. */
const leaning = (box: HTMLElement) => [...box.querySelectorAll('p:nth-child(even)')].map((p) => Number(p.textContent));

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
      root = options?.root;
      seen = (targets, place) =>
        callback(targets.map((target) => ({ target, isIntersecting: true, ...place }) as unknown as IntersectionObserverEntry), this as unknown as IntersectionObserver);
    }
    observe() {}
    disconnect() {}
  });
  // Each element stands one row under the one before it.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const place = this.parentElement ? [...this.parentElement.children].indexOf(this) : 0;
    return { top: place * ROW } as DOMRect;
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('draws the first songs of a long list and keeps the height of the others', () => {
  const { container, getByTestId } = render(<List total={490} />);
  expect(rows(container)).toHaveLength(40);
  expect(gaps(container).map((gap) => gap.style.height)).toEqual([...Array(22).fill(`${20 * ROW}px`), `${10 * ROW}px`]);
  expect(root).toBe(getByTestId('scroller'));
});

it('a jump to the end draws the end, not all the songs before it', () => {
  const { container } = render(<List total={490} />);
  act(() => seen!(gaps(container).slice(-1)));
  expect(rows(container)).toHaveLength(50);
  expect(rows(container).at(-1)).toBe(489);
});

it('songs keep their lean when the songs above them come in', () => {
  const { container } = render(<List total={490} />);
  act(() => seen!(gaps(container).slice(-2)));
  const before = leaning(container);
  expect(before.every((i) => i % 2 === 1)).toBe(true);
  act(() => seen!(gaps(container).slice(3, 4)));
  expect(leaning(container)).toEqual(expect.arrayContaining(before));
  expect(leaning(container).every((i) => i % 2 === 1)).toBe(true);
});

it('a list of up to 100 songs opens with the first ones, and is whole a moment later', () => {
  vi.useFakeTimers();
  try {
    const { container } = render(<List total={47} />);
    expect(rows(container)).toHaveLength(40);
    act(() => vi.advanceTimersByTime(500));
    expect(rows(container)).toHaveLength(47);
    expect(gaps(container)).toHaveLength(0);

    const long = render(<List total={490} />);
    act(() => vi.advanceTimersByTime(5000));
    expect(rows(long.container)).toHaveLength(40);
  } finally {
    vi.useRealTimers();
  }
});

it('a short list is drawn whole', () => {
  const { container } = render(<List total={14} />);
  expect(rows(container)).toHaveLength(14);
  expect(gaps(container)).toHaveLength(0);
});

function Queue({ total }: { total: number }) {
  const { shown, rowsBelow } = useRowsFromTop(total);
  return (
    <div data-testid="queue">
      {Array.from({ length: shown }, (_, i) => <p key={i}>{i}</p>)}
      {rowsBelow}
    </div>
  );
}
const at = (top: number, bottom: number) => ({ rootBounds: { bottom } as DOMRect, boundingClientRect: { top } as DOMRect });

it('the queue grows downwards, with no gap between the songs, until all 500 are there', () => {
  const { container } = render(<Queue total={500} />);
  expect(rows(container)).toHaveLength(60);
  expect(gaps(container)[0].style.height).toBe(`${440 * ROW}px`);
  act(() => seen!(gaps(container), at(90, 100)));
  expect(rows(container)).toHaveLength(100);
  act(() => seen!(gaps(container), at(-14_000, 1000)));
  expect(rows(container)).toEqual(Array.from({ length: 400 }, (_, i) => i));
  act(() => seen!(gaps(container), at(-9000, 100)));
  expect(rows(container)).toHaveLength(500);
  expect(gaps(container)).toHaveLength(0);
});

it('the queue does not grow while a song is held, and grows after the drop', () => {
  vi.useFakeTimers();
  const { container, getByTestId } = render(<Queue total={500} />);
  getByTestId('queue').dataset.rowDrag = '';
  act(() => seen!(gaps(container), at(90, 100)));
  act(() => void vi.advanceTimersByTime(2000));
  expect(rows(container)).toHaveLength(60);
  delete getByTestId('queue').dataset.rowDrag;
  act(() => void vi.advanceTimersByTime(300));
  expect(rows(container)).toHaveLength(100);
  vi.useRealTimers();
});
