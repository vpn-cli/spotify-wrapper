import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAccountTier } from '../useAccountTier';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useSpotifyLockStore } from '@/store/spotifyLockStore';
import { proxyFetch } from '@/lib/spotifyClient';

vi.mock('@/lib/spotifyClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/spotifyClient')>()),
  proxyFetch: vi.fn(),
}));

const asked = () => vi.mocked(proxyFetch).mock.calls.length;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' });
  act(() => void document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
}

describe('useAccountTier: the check while Spotify does not answer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(proxyFetch).mockReset().mockRejectedValue(new Error('Spotify error'));
    useSpotifyPlayerStore.setState({ accountTier: 'unknown' });
    useSpotifyLockStore.getState().clearLock();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } }); // as in QueryProvider
    client.setQueryData(['spotifySession'], { accessToken: 'valid_access_token' });
    renderHook(() => useAccountTier(), {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
  });
  afterEach(() => {
    setHidden(false);
    vi.useRealTimers();
  });

  it('asks nothing while the page is hidden', async () => {
    await wait(1);
    expect(asked()).toBe(1);
    setHidden(true);
    await wait(10 * 60_000);
    expect(asked()).toBe(1);
  });

  it('asks at once when the page comes back after more than 30 seconds, and only once', async () => {
    await wait(1);
    setHidden(true);
    await wait(100_000);
    setHidden(false);
    await wait(5);
    expect(asked()).toBe(2);
  });

  it('a quick look away and back does not ask earlier than 30 seconds', async () => {
    await wait(1);
    setHidden(true);
    await wait(5_000);
    setHidden(false);
    await wait(5);
    expect(asked()).toBe(1);
    await wait(25_000);
    expect(asked()).toBe(2);
  });

  it('the wait that Spotify asked for also counts when the page comes back', async () => {
    await wait(1);
    act(() => useSpotifyLockStore.getState().setLock(120));
    setHidden(true);
    await wait(60_000);
    setHidden(false);
    await wait(5);
    expect(asked()).toBe(1);
  });

  it('a known account is not asked again', async () => {
    await wait(1);
    act(() => useSpotifyPlayerStore.setState({ accountTier: 'premium' }));
    setHidden(true);
    await wait(100_000);
    setHidden(false);
    await wait(60_000);
    expect(asked()).toBe(1);
  });
});
