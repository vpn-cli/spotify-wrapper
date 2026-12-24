import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useSwipeDown } from '../useSwipeDown';

const onStart = vi.fn();
const onTap = vi.fn();

function Sheet({ enabled = true }: { enabled?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useSwipeDown(ref, enabled, onStart);
  return (
    <div className="mw-now-playing-panel" data-testid="panel">
      <div ref={ref}>
        <button type="button" onClick={onTap}>Record</button>
        <div role="slider" aria-label="Time" aria-valuenow={0} tabIndex={0} />
        <button type="button" data-own-gesture>Snoopy</button>
      </div>
    </div>
  );
}

const finger = { pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch' };
function press(target: Element, x = 100, y = 100) {
  fireEvent.pointerDown(target, { ...finger, clientX: x, clientY: y });
}
function move(x: number, y: number) {
  fireEvent.pointerMove(window, { ...finger, button: -1, clientX: x, clientY: y });
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('useSwipeDown', () => {
  it('starts once, when the move down is clear, also on a button', () => {
    render(<Sheet />);
    press(screen.getByText('Record'));
    move(100, 106);
    expect(onStart).not.toHaveBeenCalled();
    move(101, 113);
    move(101, 160);
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onStart.mock.calls[0][0].clientY).toBe(113);
  });

  it('gives no click to the button after a swipe, and the next tap works', () => {
    render(<Sheet />);
    const record = screen.getByText('Record');
    press(record);
    move(100, 140);
    fireEvent.pointerUp(window, finger);
    fireEvent.click(record);
    expect(onTap).not.toHaveBeenCalled();
    press(record);
    fireEvent.pointerUp(window, finger);
    fireEvent.click(record);
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['up', 100, 60],
    ['to the side', 160, 104],
    ['at a slant that is more side than down', 150, 140],
  ])('does not start %s, and a later move down does not count', (_name, x, y) => {
    render(<Sheet />);
    press(screen.getByText('Record'));
    move(x, y);
    move(100, 200);
    expect(onStart).not.toHaveBeenCalled();
  });

  it('leaves the time line and the Snoopy menu alone', () => {
    render(<Sheet />);
    press(screen.getByRole('slider'));
    move(100, 160);
    press(screen.getByText('Snoopy'));
    move(100, 160);
    expect(onStart).not.toHaveBeenCalled();
  });

  it('lets the finger scroll a player that is not at its top', () => {
    render(<Sheet />);
    screen.getByTestId('panel').scrollTop = 40;
    press(screen.getByText('Record'));
    move(100, 160);
    expect(onStart).not.toHaveBeenCalled();
  });

  it('keeps the browser from scrolling for a move down, but not for a move up', () => {
    render(<Sheet />);
    const record = screen.getByText('Record');
    press(record);
    // fireEvent gives false when the handler called preventDefault().
    expect(fireEvent.touchMove(record, { cancelable: true, touches: [{ clientX: 100, clientY: 95 }] })).toBe(true);
    expect(fireEvent.touchMove(record, { cancelable: true, touches: [{ clientX: 100, clientY: 108 }] })).toBe(false);
  });

  it('does nothing when it is off (a computer, or a closed player)', () => {
    render(<Sheet enabled={false} />);
    press(screen.getByText('Record'));
    move(100, 160);
    expect(onStart).not.toHaveBeenCalled();
  });
});
