import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installGuideFor } from '../installSteps';

// Safari keeps "iPhone OS 18_6" for ever; its own version number is the true one.
const iphone = (tail: string) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${tail}`;
const SAFARI_27 = iphone('Version/27.0 Mobile/15E148 Safari/604.1');
const SAFARI_26 = iphone('Version/26.4 Mobile/15E148 Safari/604.1');
const SAFARI_18 = iphone('Version/18.6 Mobile/15E148 Safari/604.1');
const CHROME_ON_IPHONE = iphone('CriOS/143.0.0.0 Mobile/15E148 Safari/604.1');
const INSTAGRAM = iphone('Mobile/15E148 Instagram 410.0.0.29.70 (iPhone17,1; iOS 26_1; en_US)');
const ANY_APP = iphone('Mobile/15E148');
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const words = (ua: string, touch = 0) =>
  installGuideFor(ua, touch).steps.map((s) => [s.text, s.note?.text].filter(Boolean).join(' ')).join(' ');

describe('the install steps', () => {
  it('follow the version of Safari on an iPhone', () => {
    expect(words(SAFARI_27)).toMatch(/three lines.*then Share.*View More, then Add to Home Screen.*Open as Web App on, then tap Add/);
    expect(words(SAFARI_26)).toMatch(/three dots.*then Share.*View More, then Add to Home Screen.*Open as Web App on, then tap Add/);
    // Safari's bar can also be set so that Share is in it.
    for (const ua of [SAFARI_26, SAFARI_27]) expect(words(ua)).toMatch(/Or tap Share, if you see it in the bar/);
    expect(words(SAFARI_18)).toMatch(/Share, the square with the arrow, at the bottom.*Add to Home Screen.*Tap Add\./);
    expect(words(SAFARI_18)).not.toMatch(/Open as Web App|three dots|three lines/);
  });

  it('know the other browsers on an iPhone', () => {
    expect(words(CHROME_ON_IPHONE)).toMatch(/Share, at the right end of the address.*Add to Home Screen/);
    expect(words(iphone('FxiOS/145.0 Mobile/15E148 Safari/605.1.15'))).toMatch(/Open the menu and tap Share.*Add to Home Screen/);
  });

  it('send the browser inside another app to Safari or Chrome, with the link to copy', () => {
    for (const ua of [INSTAGRAM, ANY_APP]) {
      const guide = installGuideFor(ua);
      expect(guide.intro).toMatch(/inside this app can't install punkrose\. Safari can/);
      expect(guide.steps[0].copiesLink).toBe(true);
    }
    expect(installGuideFor(ANDROID.replace('K)', 'K; wv)')).intro).toMatch(/Chrome can/);
  });

  it('fit Android and a computer', () => {
    expect(words(ANDROID)).toMatch(/three dots.*Install and create shortcut.*Tap Install\./);
    expect(words(MAC)).toMatch(/File menu.*Add to Dock/);
    expect(words(ANDROID.replace('Linux; Android 10; K', 'Windows NT 10.0'))).toMatch(/install icon/);
  });

  it('read an iPad, which says that it is a Mac, as a touch device', () => {
    expect(installGuideFor(MAC, 5).place).toBe('phone');
    expect(installGuideFor(MAC, 0).place).toBe('computer');
  });

  it('are two or three', () => {
    const windows = 'Mozilla/5.0 (Windows NT 10.0; rv:145.0) Gecko/20100101 Firefox/145.0';
    for (const ua of [SAFARI_27, SAFARI_26, SAFARI_18, CHROME_ON_IPHONE, INSTAGRAM, MAC, ANDROID, `${ANDROID} SamsungBrowser/29`, windows]) {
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
    window.localStorage.clear();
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

  it('stay away in a later visit in a normal tab, until the browser offers the app again', async () => {
    (await load())();
    act(() => { window.dispatchEvent(new Event('appinstalled')); });
    vi.resetModules();
    const { unmount } = (await load())();
    expect(screen.queryByRole('button', { name: 'Install punkrose' })).toBeNull();
    unmount();

    // Chrome offers an app only while it is not installed: it was removed.
    window.__mwInstallPrompt = offer('dismissed') as never;
    vi.resetModules();
    (await load())();
    expect(screen.getByRole('button', { name: 'Install punkrose' })).toBeInTheDocument();
  });

  it('do not show in the installed app', async () => {
    setInstalled(true);
    (await load())();
    expect(screen.queryByRole('button', { name: 'Install punkrose' })).toBeNull();
  });
});

describe('the install button on Android', () => {
  const load = async (userAgent: string, referrer = '') => {
    vi.resetModules();
    window.sessionStorage.clear();
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(userAgent);
    vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer);
    const [link, setup, store] = await Promise.all([import('../InstallLink'), import('../widgetSetup'), import('../installStore')]);
    render(<link.InstallLink />);
    return { setup, store };
  };
  afterEach(() => {
    window.__mwInstallPrompt = null;
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('leads to the one app, not to the web app that the browser offers', async () => {
    const early = offer('accepted');
    window.__mwInstallPrompt = early as never;
    const { setup } = await load(ANDROID);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Install punkrose' })); });
    expect(early.prompt).not.toHaveBeenCalled();
    expect(setup.useWidgetSetup.getState().isGuideOpen).toBe(true);
  });

  it('still shows for a person with the old web app, and not in the new app', async () => {
    window.localStorage.setItem('punkrose_installed', '1');
    await load(ANDROID);
    expect(screen.getByRole('button', { name: 'Install punkrose' })).toBeInTheDocument();
    document.body.innerHTML = '';
    await load(ANDROID, 'android-app://fm.punkrose.app/');
    expect(screen.queryByRole('button', { name: 'Install punkrose' })).toBeNull();
  });

  it('sends the browser inside another app to Chrome first', async () => {
    const { store, setup } = await load(ANDROID.replace('K)', 'K; wv)'));
    expect(store.hasAndroidApp()).toBe(false);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Install punkrose' })); });
    expect(setup.useWidgetSetup.getState().isGuideOpen).toBe(false);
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
