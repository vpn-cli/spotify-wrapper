import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useSpotifySession } from '../useSpotify';

const login = vi.hoisted(() => ({
  answer: null as { accessToken: string; expiresAt: number } | null,
  reason: 'none' as string,
}));
vi.mock('@/lib/spotifyClient', () => ({
  getSpotifySession: vi.fn(async () => login.answer),
  getLastSessionFailureReason: () => login.reason,
  proxyFetch: vi.fn(),
}));

const flush = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
function start() {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useSpotifySession(), { wrapper }).result;
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('a network that fails for a moment does not log the listener out', async () => {
  Object.assign(login, { answer: { accessToken: 'token', expiresAt: 0 }, reason: 'none' });
  const session = start();
  await flush();
  Object.assign(login, { answer: null, reason: 'unavailable' });
  await act(async () => { await session.current.refetch(); });
  expect(session.current.data?.accessToken).toBe('token');
  expect(session.current.isError).toBe(false);
});

it('opened without a network: it looks again until the login is there, then it rests', async () => {
  Object.assign(login, { answer: null, reason: 'unavailable' });
  const session = start();
  await flush();
  expect(session.current.data).toBeNull();
  Object.assign(login, { answer: { accessToken: 'token', expiresAt: 0 }, reason: 'none' });
  await flush(5_100);
  expect(session.current.data?.accessToken).toBe('token');
  const { getSpotifySession } = await import('@/lib/spotifyClient');
  vi.mocked(getSpotifySession).mockClear();
  await flush(20_000);
  expect(getSpotifySession).not.toHaveBeenCalled();
});

it('a login that has really ended is still an error', async () => {
  Object.assign(login, { answer: null, reason: 'expired' });
  const session = start();
  await flush();
  expect(session.current.isError).toBe(true);
});
