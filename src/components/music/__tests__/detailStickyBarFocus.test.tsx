import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import React, { useRef } from 'react';
import { DetailStickyBar, DETAIL_STICKY_SLOT_ID } from '../DetailStickyBar';

/** PR-29: WebKit does not scroll a partly hidden row on focus, so the bar moves it clear itself. */
let showBar: (() => void) | undefined;

class FakeObserver {
  constructor(callback: IntersectionObserverCallback) {
    showBar = () =>
      callback(
        [{ isIntersecting: false, boundingClientRect: { height: 20, bottom: -40 }, rootBounds: { top: 0 } } as unknown as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      );
  }
  observe() {}
  disconnect() {}
}

function Page() {
  const titleRef = useRef<HTMLHeadingElement>(null);
  return (
    <div>
      <div id={DETAIL_STICKY_SLOT_ID} />
      <div className="mw-content-column" data-testid="column">
        <h1 ref={titleRef}>Late Night Vibes</h1>
        <button type="button">Row</button>
      </div>
      <DetailStickyBar titleRef={titleRef} title="Late Night Vibes" onBack={() => {}} />
    </div>
  );
}

const box = (top: number, bottom: number) => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) });

function setUp({ rowTop, focusVisible }: { rowTop: number; focusVisible: boolean }) {
  const { rerender } = render(<Page />);
  rerender(<Page />);
  const column = screen.getByTestId('column');
  const row = screen.getByRole('button', { name: 'Row' });
  column.scrollTop = 1400;
  row.getBoundingClientRect = () => box(rowTop, rowTop + 64);
  row.matches = (selector: string) => (selector === ':focus-visible' ? focusVisible : Element.prototype.matches.call(row, selector));
  screen.getByTestId('detail-sticky-bar').getBoundingClientRect = () => box(0, 52);
  return { column, row };
}

describe('DetailStickyBar keyboard focus', () => {
  beforeEach(() => vi.stubGlobal('IntersectionObserver', FakeObserver));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    showBar = undefined;
  });

  it('moves a row that is partly under the shown bar to 4px below it', () => {
    const { column, row } = setUp({ rowTop: -10, focusVisible: true });
    act(() => showBar!());
    act(() => row.focus());
    expect(column.scrollTop).toBe(1400 - 66);
  });

  it('leaves a row that is already clear of the bar where it is', () => {
    const { column, row } = setUp({ rowTop: 56, focusVisible: true });
    act(() => showBar!());
    act(() => row.focus());
    expect(column.scrollTop).toBe(1400);
  });

  it('does not move the page for a tap, or while the bar is hidden', () => {
    const tapped = setUp({ rowTop: -10, focusVisible: false });
    act(() => showBar!());
    act(() => tapped.row.focus());
    expect(tapped.column.scrollTop).toBe(1400);
    cleanup();

    const hidden = setUp({ rowTop: -10, focusVisible: true });
    act(() => hidden.row.focus());
    expect(hidden.column.scrollTop).toBe(1400);
  });
});
