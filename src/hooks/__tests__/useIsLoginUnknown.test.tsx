import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useIsLoginUnknown } from '../useIsLoginUnknown';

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
  return {
    client,
    unknown: renderHook(() => useIsLoginUnknown(), { wrapper }).result,
  };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('no network: true', async () => {
  Object.assign(login, { answer: null, reason: 'unavailable' });
  const { unknown } = start();
  await flush();
  expect(unknown.current).toBe(true);
});

it('the login comes 5 seconds later: false, and the token is there', async () => {
  Object.assign(login, { answer: null, reason: 'unavailable' });
  const { client, unknown } = start();
  await flush();
  expect(unknown.current).toBe(true);
  Object.assign(login, { answer: { accessToken: 'token', expiresAt: 0 }, reason: 'none' });
  await flush(5_100);
  expect(unknown.current).toBe(false);
  expect(client.getQueryData<{ accessToken: string }>(['spotifySession'])?.accessToken).toBe('token');
});

it('the network comes back and the person is really logged out: false', async () => {
  Object.assign(login, { answer: null, reason: 'unavailable' });
  const { unknown } = start();
  await flush();
  expect(unknown.current).toBe(true);
  Object.assign(login, { answer: null, reason: 'no-session' });
  await flush(5_100);
  expect(unknown.current).toBe(false);
});

it('a login that has ended is false', async () => {
  Object.assign(login, { answer: null, reason: 'expired' });
  const { unknown } = start();
  await flush();
  expect(unknown.current).toBe(false);
});

it('a login that ends after no network becomes false', async () => {
  Object.assign(login, { answer: null, reason: 'unavailable' });
  const { unknown } = start();
  await flush();
  expect(unknown.current).toBe(true);
  Object.assign(login, { answer: null, reason: 'expired' });
  await flush(5_100);
  expect(unknown.current).toBe(false);
});
