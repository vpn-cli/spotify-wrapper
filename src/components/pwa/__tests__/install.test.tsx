import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installGuideFor } from '../installSteps';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const words = (ua: string, touch = 0) => installGuideFor(ua, touch).steps.map((s) => s.text).join(' ');

describe('the install steps', () => {
  it('fit the browser', () => {
    expect(words(IPHONE)).toMatch(/Share in Safari.*Add to Home Screen/);
    expect(words(IPHONE.replace('Version/26.1', 'CriOS/143.0'))).toMatch(/end of the address bar/);
    expect(words(ANDROID)).toMatch(/three dots.*Tap Install\./);
    expect(words(MAC)).toMatch(/File menu.*Add to Dock/);
    expect(words(ANDROID.replace('Linux; Android 10; K', 'Windows NT 10.0'))).toMatch(/install icon/);
  });

  it('read an iPad, which says that it is a Mac, as a touch device', () => {
    expect(installGuideFor(MAC, 5).place).toBe('phone');
    expect(installGuideFor(MAC, 0).place).toBe('computer');
  });

  it('are two or three', () => {
    for (const ua of [IPHONE, MAC, ANDROID, `${ANDROID} SamsungBrowser/29`, 'Mozilla/5.0 (Windows NT 10.0; rv:145.0) Gecko/20100101 Firefox/145.0']) {
      expect(installGuideFor(ua).steps.length).toBeGreaterThanOrEqual(2);
      expect(installGuideFor(ua).steps.length).toBeLessThanOrEqual(3);
    }
  });
});

function offer(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & Record<string, unknown>;
  event.prompt = vi.fn().mockResolvedValue(undefined);
  event.userChoice = Promise.resolve({ outcome, platform: 'web' });
  return event as unknown as Event & { prompt: ReturnType<typeof vi.fn> };
}

describe('the install buttons', () => {
  const origMatchMedia = window.matchMedia;
  const setInstalled = (installed: boolean) => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: installed && query.includes('standalone'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;
  };
  // The store reads the window once, when it loads, so each test loads its own.
  const load = async () => {
    const [store, link] = await Promise.all([import('../installStore'), import('../InstallLink')]);
    function State() {
      return <output>{String(store.useInstallState().isGuideOpen)}</output>;
    }
    return () => render(<><link.InstallLink /><State /></>);
  };

  beforeEach(() => {
    vi.resetModules();
    window.__mwInstallPrompt = null;
    setInstalled(false);
  });
  afterEach(() => {
    window.matchMedia = origMatchMedia;
  });

  it('uses the offer that came before the app loaded, once', async () => {
    const early = offer('dismissed');
    window.__mwInstallPrompt = early as never;
    (await load())();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Install punkrose' })); });
    expect(early.prompt).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toBe('false');

    // The browser takes one call for each offer. The next tap shows the steps.
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Install punkrose' })); });
    expect(early.prompt).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toBe('true');
  });

  it('keeps the browser from showing its own bar, and hides after an install', async () => {
    (await load())();
    const late = offer('accepted');
    act(() => { window.dispatchEvent(late); });
    expect(late.defaultPrevented).toBe(true);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Install punkrose' })); });
    expect(screen.queryByRole('button', { name: 'Install punkrose' })).toBeNull();
  });

  it('do not show in the installed app', async () => {
    setInstalled(true);
    (await load())();
    expect(screen.queryByRole('button', { name: 'Install punkrose' })).toBeNull();
  });
});

describe('the Vibration row', () => {
  const origMatchMedia = window.matchMedia;
  const setDevice = (touch: boolean, vibrate: unknown) => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({ matches: touch && query.includes('coarse'), media: query })) as never;
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true });
  };
  afterEach(() => {
    window.matchMedia = origMatchMedia;
    window.localStorage.clear();
    Reflect.deleteProperty(navigator, 'vibrate');
  });

  it('switches the vibration off and on, and says yes with a buzz', async () => {
    const { HapticsRow } = await import('../HapticsRow');
    const vibrate = vi.fn();
    setDevice(true, vibrate);
    render(<HapticsRow />);
    const sw = screen.getByRole('switch', { name: /Vibration/ }) as HTMLInputElement;
    expect(sw.checked).toBe(true);
    fireEvent.click(sw);
    expect(sw.checked).toBe(false);
    expect(window.localStorage.getItem('punkrose_haptics')).toBe('off');
    expect(vibrate).not.toHaveBeenCalled();
    fireEvent.click(sw);
    expect(window.localStorage.getItem('punkrose_haptics')).toBeNull();
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a computer: it has the function but nothing that vibrates', false, vi.fn()],
    ['an iPhone: no vibration in the browser', true, undefined],
  ])('does not show on %s', async (_, touch, vibrate) => {
    const { HapticsRow } = await import('../HapticsRow');
    setDevice(touch, vibrate);
    render(<HapticsRow />);
    expect(screen.queryByRole('switch')).toBeNull();
  });
});
