import { existsSync, readFileSync } from 'node:fs';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useWidgetSong } from '../useWidgetSong';
import { WidgetGuideSheet } from '../WidgetGuideSheet';
import { WidgetRow } from '../WidgetRow';
import { makeAndroidLink, makeWidgetScript, openWidgetGuide, useWidgetSetup } from '../widgetSetup';

const SCRIPT = readFileSync('public/widget/punkrose-widget.js', 'utf8');
const KEY = 'k'.repeat(43);
const calls: { url: string; method: string; body?: unknown }[] = [];
let hasWidget = true;
let keyStatus = 200;

beforeEach(() => {
  calls.length = 0;
  hasWidget = true;
  keyStatus = 200;
  useWidgetSetup.setState({ isGuideOpen: false, keysMade: 0 });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body && JSON.parse(String(init.body)) });
    if (url.endsWith('.js')) return new Response(SCRIPT);
    if (url.startsWith('/api/widget/key')) return init?.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({ key: KEY }, { status: keyStatus });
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
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 10; K) Chrome/143.0.0.0 Mobile');
  });

  it('gets its own key, for that one app only, and Chrome downloads the app when it is not there', async () => {
    const link = await makeAndroidLink();
    expect(calls.map((call) => call.url)).toEqual(['/api/widget/key?phone=android']);
    const [address, extras] = link.split('#');
    expect(address).toBe('intent://connect');
    expect(extras.split(';')).toEqual([
      'Intent', 'scheme=punkrose', 'package=fm.punkrose.widget.test', `S.key=${KEY}`,
      `S.browser_fallback_url=${encodeURIComponent(`${window.location.origin}/widget/punkrose-widget.apk`)}`, 'end',
    ]);
    expect(useWidgetSetup.getState().keysMade).toBe(1);
  });

  it('has the name and the address that the app itself has', () => {
    const manifest = readFileSync('android/AndroidManifest.xml', 'utf8');
    expect(manifest).toContain('package="fm.punkrose.widget.test"');
    expect(manifest).toContain('android:scheme="punkrose" android:host="connect"');
    expect(manifest).not.toContain('NOTIFICATION');
  });

  it('has its own steps, with a download', async () => {
    render(<WidgetGuideSheet />);
    act(() => openWidgetGuide());
    expect((await screen.findByRole('link', { name: 'Download' })).getAttribute('href')).toBe('/widget/punkrose-widget.apk');
    expect(existsSync('public/widget/punkrose-widget.apk')).toBe(true);
    expect(screen.queryByText(/Scriptable/)).toBeNull();
  });

  it('says so when no key comes', async () => {
    keyStatus = 503;
    render(<WidgetGuideSheet />);
    act(() => openWidgetGuide());
    fireEvent.click(await screen.findByRole('button', { name: 'Connect' }));
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

it('the row has the name of the phone, and a computer has no row', () => {
  const agent = vi.spyOn(window.navigator, 'userAgent', 'get');
  agent.mockReturnValue('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0.0.0');
  const { container, rerender } = render(<WidgetRow onStart={() => {}} />);
  expect(container.textContent).toBe('');
  agent.mockReturnValue('Mozilla/5.0 (Linux; Android 10; K) Chrome/143.0.0.0 Mobile');
  rerender(<WidgetRow onStart={() => {}} />);
  expect(screen.getByRole('button', { name: /Android widget/ })).toBeTruthy();
  agent.mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) Version/27.0 Safari/604.1');
  const onStart = vi.fn();
  rerender(<WidgetRow onStart={onStart} />);
  fireEvent.click(screen.getByRole('button', { name: /iPhone widget/ }));
  expect(onStart).toHaveBeenCalled();
  expect(useWidgetSetup.getState().isGuideOpen).toBe(true);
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
  expect(files).toHaveLength(5);
  expect(files.filter((file) => !existsSync(`public/stickers/${file}`))).toEqual([]);
});
