import React from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TapHaptics } from '../TapHaptics';
import { haptic, isHapticsOn, setHapticsOn } from '@/lib/haptics';

const vibrate = vi.fn(() => true);
let now = 0;

function tap(el: Element, pointerType = 'touch') {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  el.dispatchEvent(event);
  vi.runAllTimers();
}

beforeEach(() => {
  vi.useFakeTimers();
  now += 10_000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true });
  vibrate.mockClear();
  setHapticsOn(true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  setHapticsOn(true);
});

describe('TapHaptics', () => {
  it('answers a finger on a button or a link, and nothing else', () => {
    render(
      <>
        <TapHaptics />
        <button><span>Play</span></button>
        <a href="#x">Open</a>
        <p>Text</p>
      </>
    );
    tap(screen.getByText('Text'));
    tap(screen.getByText('Play'), 'mouse');
    expect(vibrate).not.toHaveBeenCalled();
    tap(screen.getByText('Play'));
    expect(vibrate).toHaveBeenLastCalledWith(10);
    now += 1000;
    tap(screen.getByText('Open'));
    expect(vibrate).toHaveBeenCalledTimes(2);
  });

  it("does not cut short the control's own feeling", () => {
    render(
      <>
        <TapHaptics />
        <button onClick={() => haptic('like')}>Like</button>
      </>
    );
    tap(screen.getByText('Like'));
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledWith([12, 55, 26]);
  });

  it('follows data-haptic', () => {
    render(
      <>
        <TapHaptics />
        <button data-haptic="tap">Strong</button>
        <button data-haptic="none">Quiet</button>
      </>
    );
    tap(screen.getByText('Strong'));
    expect(vibrate).toHaveBeenLastCalledWith(14);
    now += 1000;
    tap(screen.getByText('Quiet'));
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('stays silent when the person switched it off', () => {
    setHapticsOn(false);
    expect(isHapticsOn()).toBe(false);
    render(
      <>
        <TapHaptics />
        <button onClick={() => haptic('like')}>Like</button>
      </>
    );
    tap(screen.getByText('Like'));
    expect(vibrate).not.toHaveBeenCalled();
  });
});
