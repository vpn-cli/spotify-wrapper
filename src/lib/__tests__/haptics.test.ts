import { describe, it, expect, vi, afterEach } from 'vitest';
import { haptic, isHapticsOn, setHapticsOn } from '../haptics';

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

  it('stays off until the page closes when the browser refuses to store the choice', () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true });
    const refuse = () => { throw new Error('denied'); };
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(refuse);
    setHapticsOn(false);
    haptic('tap');
    expect(isHapticsOn()).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();
    setHapticsOn(true);
    expect(isHapticsOn()).toBe(true);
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
