import { existsSync, readFileSync } from 'node:fs';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playbackClock } from '@/components/music/playback/playbackClock';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { isInAndroidApp } from '../androidApp';
import { useWidgetSong } from '../useWidgetSong';
import { WidgetGuideSheet } from '../WidgetGuideSheet';
import { WidgetRow } from '../WidgetRow';
import { makeAndroidLink, makeWidgetScript, openWidgetGuide, useWidgetSetup, useWidgetStepsFromAddress } from '../widgetSetup';

const SCRIPT = readFileSync('public/widget/punkrose-widget.js', 'utf8');
const KEY = 'k'.repeat(43);
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) Chrome/143.0.0.0 Mobile';
/** Chrome names the app that shows this site. */
const openInTheApp = () => vi.spyOn(document, 'referrer', 'get').mockReturnValue('android-app://fm.punkrose.app/');
const calls: { url: string; method: string; body?: unknown }[] = [];
let hasWidget = true;
let keyStatus = 200;
/** What the server says about the buttons on the widget. */
let buttons: string | undefined;
let buttonsAsked = 0;
/** What the song meets, one for each call: a status, or no network. After the last one all is well. */
let trouble: (number | 'offline' | 'hangs' | 'slow')[] = [];

beforeEach(() => {
  trouble = [];
  calls.length = 0;
  hasWidget = true;
  keyStatus = 200;
  buttons = undefined;
  buttonsAsked = 0;
  window.sessionStorage.clear();
  useWidgetSetup.setState({ isGuideOpen: false, keysMade: 0 });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/widget/key' && !init?.method) {
      buttonsAsked++;
      return Response.json({ buttons });
    }
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body && JSON.parse(String(init.body)) });
    if (url.endsWith('.js')) return new Response(SCRIPT);
    if (url.startsWith('/api/widget/key')) return init?.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({ key: KEY }, { status: keyStatus });
    const met = trouble.shift();
    if (met === 'slow') {
      await new Promise((ready) => setTimeout(ready, 3_000));
      throw new TypeError('Failed to fetch');
    }
    if (met === 'offline') throw new TypeError('Failed to fetch');
    if (met === 'hangs') return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))));
    if (met) return Response.json({ error: 'no' }, { status: met, headers: met === 429 ? { 'Retry-After': '40' } : {} });
    return Response.json({ hasWidget });
  }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const onIphone = (writeText: () => Promise<void>) =>
  vi.stubGlobal('navigator', Object.create(window.navigator, { clipboard: { value: { writeText } }, userAgent: { value: 'iPhone' } }));

describe('the script for the iPhone', () => {
  it('gets the key of the person and the address of this site', async () => {
    const script = await makeWidgetScript();
    expect(script).toContain(`const KEY = "${KEY}";`);
    expect(script).toContain(`const SITE = "${window.location.origin}";`);
    // The first lines must stay at the top: Scriptable reads the icon from them.
    expect(script.startsWith('// Variables used by Scriptable.')).toBe(true);
  });

  it('has no key in the file that everybody can load', () => {
    expect(SCRIPT).toContain('const KEY = "";');
  });

  it('is copied with a tap, and a second tap makes no second key', async () => {
    const writeText = vi.fn(async () => {});
    onIphone(writeText);
    render(<WidgetGuideSheet />);
    act(() => openWidgetGuide());
    fireEvent.click(await screen.findByRole('button', { name: 'Copy script' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Copied' }));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(1);
  });

  it('says so when no key comes, and the next tap tries again', async () => {
    keyStatus = 503;
    onIphone(vi.fn(async () => {}));
    render(<WidgetGuideSheet />);
    act(() => openWidgetGuide());
    fireEvent.click(await screen.findByRole('button', { name: 'Copy script' }));
    const again = await screen.findByRole('button', { name: 'Try again' });
    keyStatus = 200;
    fireEvent.click(again);
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
  });

  it('can be turned off', async () => {
    render(<WidgetGuideSheet />);
    act(() => openWidgetGuide());
    fireEvent.click(await screen.findByRole('button', { name: 'Turn the widget off' }));
    expect(await screen.findByRole('button', { name: 'The widget is off' })).toBeTruthy();
    expect(calls).toEqual([{ url: '/api/widget/key', method: 'DELETE', body: undefined }]);
  });
});

describe('the Android app', () => {
  beforeEach(() => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(ANDROID);
  });

  it('gets its own key, for that one app only, and Chrome downloads the app when it is not there', async () => {
    const link = await makeAndroidLink();
    expect(calls.map((call) => call.url)).toEqual(['/api/widget/key?phone=android']);
    const [address, extras] = link.split('#');
    expect(address).toBe('intent://connect');
    expect(extras.split(';')).toEqual([
      'Intent', 'scheme=punkrose', 'package=fm.punkrose.app', `S.key=${KEY}`,
      `S.browser_fallback_url=${encodeURIComponent(`${window.location.origin}/widget/punkrose.apk`)}`, 'end',
    ]);
    expect(useWidgetSetup.getState().keysMade).toBe(1);
  });

  it('has the name and the address that the app itself has', () => {
    const manifest = readFileSync('android/AndroidManifest.xml', 'utf8');
    expect(manifest).toContain('package="fm.punkrose.app"');
    expect(manifest).toContain('android:scheme="punkrose" android:host="connect"');
    expect(manifest).not.toContain('NOTIFICATION');
  });

  it('is one app: the site offers its download, and says to remove the two old ones', async () => {
    render(<WidgetGuideSheet />);
    act(() => openWidgetGuide());
    expect((await screen.findByRole('link', { name: 'Download' })).getAttribute('href')).toBe('/widget/punkrose.apk');
    expect(existsSync('public/widget/punkrose.apk')).toBe(true);
    expect(screen.getByText(/Remove the old punkrose icon and the old widget app/)).toBeTruthy();
    expect(screen.queryByText(/Scriptable/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add the widget' })).toBeNull();
  });

  it('adds the widget with one button, and asks for no second download', async () => {
    openInTheApp();
    render(<WidgetGuideSheet />);
    act(() => openWidgetGuide());
    expect(await screen.findByRole('button', { name: 'Add the widget' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Download' })).toBeNull();
  });

  it('is still known after a login, which goes through Spotify', () => {
    const referrer = openInTheApp();
    expect(isInAndroidApp()).toBe(true);
    referrer.mockReturnValue('https://accounts.spotify.com/');
    expect(isInAndroidApp()).toBe(true);
    window.sessionStorage.clear();
    expect(isInAndroidApp()).toBe(false);
  });

  it('says so when no key comes', async () => {
    openInTheApp();
    keyStatus = 503;
    render(<WidgetGuideSheet />);
    act(() => openWidgetGuide());
    fireEvent.click(await screen.findByRole('button', { name: 'Add the widget' }));
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('shows no address bar: the site names the app and the fingerprint of its key', () => {
    const [{ relation, target }] = JSON.parse(readFileSync('public/.well-known/assetlinks.json', 'utf8'));
    expect(relation).toContain('delegate_permission/common.handle_all_urls');
    expect(target).toMatchObject({ namespace: 'android_app', package_name: 'fm.punkrose.app' });
    expect(target.sha256_cert_fingerprints[0]).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  });
});

it('the row has the name of the phone, and a computer has no row', () => {
  const agent = vi.spyOn(window.navigator, 'userAgent', 'get');
  agent.mockReturnValue('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0.0.0');
  const { container, rerender } = render(<WidgetRow onStart={() => {}} />);
  expect(container.textContent).toBe('');
  // On Android the widget is in the app, so in a browser the install row stands alone.
  agent.mockReturnValue(ANDROID);
  rerender(<WidgetRow onStart={() => {}} />);
  expect(container.textContent).toBe('');
  openInTheApp();
  rerender(<WidgetRow key="in the app" onStart={() => {}} />);
  expect(screen.getByRole('button', { name: /Android widget/ })).toBeTruthy();
  agent.mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) Version/27.0 Safari/604.1');
  const onStart = vi.fn();
  rerender(<WidgetRow onStart={onStart} />);
  fireEvent.click(screen.getByRole('button', { name: /iPhone widget/ }));
  expect(onStart).toHaveBeenCalled();
  expect(useWidgetSetup.getState().isGuideOpen).toBe(true);
});

it('an iPad has the row of the iPhone, and a Mac has none', () => {
  const device = (userAgent: string, maxTouchPoints: number) =>
    vi.stubGlobal('navigator', Object.create(window.navigator, { userAgent: { value: userAgent }, maxTouchPoints: { value: maxTouchPoints } }));
  const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
  const IPADS = {
    Safari: `${MAC} Version/26.1 Safari/605.1.15`,
    'Chrome, which says Mac': `${MAC} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`,
    'Chrome, which says iPad': 'Mozilla/5.0 (iPad; CPU OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1',
  };
  for (const [browser, userAgent] of Object.entries(IPADS)) {
    device(userAgent, 5);
    useWidgetSetup.setState({ isGuideOpen: false });
    const { unmount } = render(<WidgetRow onStart={() => {}} />);
    const row = screen.queryByRole('button', { name: /iPhone widget/ });
    expect(row, browser).toBeTruthy();
    fireEvent.click(row!);
    expect(useWidgetSetup.getState().isGuideOpen, browser).toBe(true);
    unmount();
  }
  device(IPADS.Safari, 0);
  expect(render(<WidgetRow onStart={() => {}} />).container.textContent).toBe('');
});

describe('the song for the widget', () => {
  const Host = () => { useWidgetSong(); return null; };
  const play = (id: string) => useSpotifyPlayerStore.setState({ currentTrack: { id, name: `Song ${id}`, artists: [{ name: 'A' }, { name: 'B' }], album: { images: [{ url: 'https://i.scdn.co/image/a' }] } } as never, duration: 200_000, isPaused: false });
  const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(3100); });

  beforeEach(() => vi.useFakeTimers());

  it('goes out once, after the skips', async () => {
    play('1');
    render(<Host />);
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    act(() => play('2'));
    await settle();
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toMatchObject({ id: '2', title: 'Song 2', artist: 'A, B', cover: 'https://i.scdn.co/image/a', durationMs: 200_000, isPlaying: true });
    act(() => useSpotifyPlayerStore.setState({ isPaused: true }));
    await settle();
    expect(calls).toHaveLength(2);
    expect(calls[1].body).toMatchObject({ isPlaying: false });
  });

  const pass = (seconds: number) => act(async () => { await vi.advanceTimersByTimeAsync(seconds * 1000); });

  it('goes out again after a seek and when it starts again, but not after a small correction', async () => {
    const position = () => (calls.at(-1)?.body as { positionMs: number }).positionMs;
    playbackClock.sync(30_000, false, 200_000);
    play('1');
    render(<Host />);
    await settle();
    expect(calls).toHaveLength(1);
    playbackClock.sync(playbackClock.getPositionMs() + 900, false);
    await pass(20);
    expect(calls).toHaveLength(1);
    for (const target of [90_000, 120_000, 150_000]) playbackClock.seek(target); // a finger on the bar
    await pass(20);
    expect(calls).toHaveLength(2);
    expect(position()).toBe(153_000);
    playbackClock.sync(0, false); // repeat
    await pass(20);
    expect(calls).toHaveLength(3);
    expect(position()).toBe(3_000);
  });

  it('never sends the old song after a new one, also after a seek during a slow call', async () => {
    playbackClock.sync(0, false, 200_000);
    trouble = ['slow', 503];
    play('1');
    render(<Host />);
    await pass(4);
    playbackClock.seek(90_000); // during the first call, which fails 2 seconds later
    await pass(3.5);
    act(() => play('2'));
    await pass(300);
    const ids = calls.map((call) => (call.body as { id: string }).id);
    expect(ids).toContain('2');
    expect(ids.lastIndexOf('1')).toBeLessThan(ids.indexOf('2'));
  });

  it('goes out again when the network was away, at once when it is back', async () => {
    trouble = ['offline'];
    play('1');
    render(<Host />);
    await settle();
    expect(calls).toHaveLength(1);
    act(() => void window.dispatchEvent(new Event('online')));
    await pass(1);
    expect(calls).toHaveLength(2);
    expect(calls[1].body).toMatchObject({ id: '1' });
    // It is there now, so nothing more goes out.
    act(() => void window.dispatchEvent(new Event('online')));
    await pass(300);
    expect(calls).toHaveLength(2);
  });

  it('tries a busy server a few times, then waits for the next song', async () => {
    trouble = [503, 'hangs', 503, 503, 503, 503, 503];
    play('1');
    render(<Host />);
    await pass(600);
    expect(calls.length).toBeGreaterThan(2);
    expect(calls.length).toBeLessThan(6);
    const before = calls.length;
    trouble = [];
    act(() => play('2'));
    await settle();
    expect(calls).toHaveLength(before + 1);
    expect(calls.at(-1)?.body).toMatchObject({ id: '2' });
  });

  it('waits as long as the server says, and does not repeat what the server refuses', async () => {
    trouble = [429, 400];
    play('1');
    render(<Host />);
    await pass(38);
    expect(calls).toHaveLength(1);
    await pass(10);
    expect(calls).toHaveLength(2);
    await pass(600);
    expect(calls).toHaveLength(2);
  });

  it('never sends the old song after a new one', async () => {
    trouble = ['offline'];
    play('1');
    render(<Host />);
    await settle();
    act(() => play('2'));
    await settle();
    act(() => void window.dispatchEvent(new Event('online')));
    await pass(300);
    expect(calls.map((call) => (call.body as { id: string }).id)).toEqual(['1', '2']);
  });

  it('sends the cover that is large enough for a widget, not the largest', async () => {
    const images = [640, 300, 64].map((width) => ({ url: `https://i.scdn.co/image/${width}`, width, height: width }));
    useSpotifyPlayerStore.setState({ currentTrack: { id: '1', name: 'Song 1', artists: [], album: { images } } as never, duration: 200_000, isPaused: false });
    render(<Host />);
    await settle();
    expect(calls[0].body).toMatchObject({ cover: 'https://i.scdn.co/image/300' });
  });

  it('stops after one call for a person without a widget, and starts again with a new key', async () => {
    hasWidget = false;
    play('1');
    render(<Host />);
    await settle();
    act(() => play('2'));
    await settle();
    expect(calls).toHaveLength(1);
    hasWidget = true;
    act(() => useWidgetSetup.setState({ keysMade: 1 }));
    await settle();
    expect(calls).toHaveLength(2);
  });
});

it('every Snoopy that the widget asks for is a file of punkrose', () => {
  const script = readFileSync('public/widget/punkrose-widget.js', 'utf8');
  const files = [...script.matchAll(/"(snoopy[a-z0-9-]*\/[^"]+)"/g)].map((match) => match[1]);
  expect(files).toHaveLength(6);
  expect(files.filter((file) => !existsSync(`public/stickers/${file}`))).toEqual([]);
});

describe('a widget with an old script', () => {
  const Host = ({ isLoggedIn }: { isLoggedIn: boolean }) => { useWidgetStepsFromAddress(isLoggedIn); return null; };
  const isOpen = () => useWidgetSetup.getState().isGuideOpen;
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('opens the steps, and only once', () => {
    window.history.replaceState(null, '', '/?widget=steps&screen=mix');
    const { unmount } = render(<Host isLoggedIn />);
    expect(isOpen()).toBe(true);
    expect(window.location.search).toBe('?screen=mix');
    unmount();
    useWidgetSetup.setState({ isGuideOpen: false });
    render(<Host isLoggedIn />);
    expect(isOpen()).toBe(false);
  });

  it('waits for the login, which comes back to another address', () => {
    window.history.replaceState(null, '', '/?widget=steps');
    const { unmount } = render(<Host isLoggedIn={false} />);
    expect(isOpen()).toBe(false);
    unmount();
    window.history.replaceState(null, '', '/?spotify_auth=success');
    const { rerender } = render(<Host isLoggedIn={false} />);
    expect(isOpen()).toBe(false);
    rerender(<Host isLoggedIn />);
    expect(isOpen()).toBe(true);
  });

  it('leaves everybody else alone', () => {
    window.history.replaceState(null, '', '/?view=widget');
    render(<Host isLoggedIn />);
    expect(isOpen()).toBe(false);
    expect(window.location.search).toBe('?view=widget');
  });
});

describe('the buttons on the iPhone widget', () => {
  const steps = () => screen.getAllByRole('listitem').map((step) => step.textContent);

  it('are a step before the script, when the server offers them', async () => {
    onIphone(vi.fn());
    buttons = 'ask';
    render(<WidgetGuideSheet />);
    act(() => openWidgetGuide());
    expect(await screen.findByRole('button', { name: 'Allow the buttons' })).toBeTruthy();
    expect(steps()[2]).toContain('Let the buttons on the widget work.');
    expect(steps()[3]).toContain('Copy your script.');
  });

  it('are not named when the server does not offer them', async () => {
    onIphone(vi.fn());
    render(<WidgetGuideSheet />);
    act(() => openWidgetGuide());
    await vi.waitFor(() => expect(buttonsAsked).toBe(1));
    expect(steps()).toHaveLength(7);
    expect(steps()[0]).toContain('Add punkrose to your Home Screen');
    expect(screen.queryByText(/buttons/)).toBeNull();
  });

  it('open the steps again after Spotify, say what happened, and only once', async () => {
    onIphone(vi.fn());
    buttons = 'ask';
    window.history.replaceState(null, '', '/?widget_login=other-account&screen=mix');
    render(<WidgetGuideSheet />);
    expect(await screen.findByText(/another Spotify account/)).toBeTruthy();
    expect(window.location.search).toBe('?screen=mix');
    window.history.replaceState(null, '', '/');
  });

  it('say that they work after a yes', async () => {
    onIphone(vi.fn());
    buttons = 'on';
    window.history.replaceState(null, '', '/?widget_login=success');
    render(<WidgetGuideSheet />);
    expect(await screen.findByText('The buttons on the widget work.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Allow the buttons' })).toBeNull();
    window.history.replaceState(null, '', '/');
  });
});
