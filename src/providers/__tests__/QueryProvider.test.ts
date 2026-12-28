// @vitest-environment node
import { QueryObserver } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createQueryClient } from '../QueryProvider';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('lists that Spotify refused load again by themselves, once, after the longest wait', async () => {
  const client = createQueryClient();
  let isResting = true;
  const load = (retryAfter: number) =>
    vi.fn(async () => {
      if (isResting) throw Object.assign(new Error('Too Many Requests'), { status: 429, retryAfter });
      return 'songs';
    });
  const [short, long, hidden] = [load(3), load(10), load(3)];
  const stops = [short, long].map((queryFn, i) =>
    new QueryObserver(client, { queryKey: ['list', i], queryFn }).subscribe(() => {})
  );
  await client.fetchQuery({ queryKey: ['hidden'], queryFn: hidden }).catch(() => {});
  await vi.advanceTimersByTimeAsync(10_000);
  expect(short).toHaveBeenCalledTimes(1);

  isResting = false;
  await vi.advanceTimersByTimeAsync(600);
  expect([short, long, hidden].map((fn) => fn.mock.calls.length)).toEqual([2, 2, 1]);
  expect(client.getQueryData(['list', 1])).toBe('songs');

  await vi.advanceTimersByTimeAsync(60_000);
  expect(short).toHaveBeenCalledTimes(2);
  stops.forEach((stop) => stop());
});
