import { describe, it, expect, vi, afterEach } from 'vitest';
import { haptic } from '../haptics';

describe('haptic', () => {
  const originalVibrate = navigator.vibrate;

  afterEach(() => {
    Object.defineProperty(navigator, 'vibrate', {
      value: originalVibrate,
      configurable: true,
      writable: true,
    });
    vi.restoreAllMocks();
  });

  it('calls navigator.vibrate(8) when navigator.vibrate exists', () => {
    const vibrateSpy = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', {
      value: vibrateSpy,
      configurable: true,
      writable: true,
    });

    haptic();
    expect(vibrateSpy).toHaveBeenCalledTimes(1);
    expect(vibrateSpy).toHaveBeenCalledWith(8);
  });

  it('does nothing when navigator.vibrate is unavailable (e.g. iOS)', () => {
    Object.defineProperty(navigator, 'vibrate', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    expect(() => haptic()).not.toThrow();
  });

  it('swallows errors thrown by navigator.vibrate', () => {
    Object.defineProperty(navigator, 'vibrate', {
      value: () => {
        throw new Error('Blocked');
      },
      configurable: true,
      writable: true,
    });

    expect(() => haptic()).not.toThrow();
  });
});
