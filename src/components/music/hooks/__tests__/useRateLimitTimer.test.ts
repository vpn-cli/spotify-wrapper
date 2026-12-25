import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useRateLimitTimer } from "../useRateLimitTimer";

const limit = (retryAfter: number) => Object.assign(new Error("Too Many Requests"), { status: 429, retryAfter });
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("counts down to 0 and stays there", () => {
  const { result } = renderHook(({ errors }) => useRateLimitTimer(errors), { initialProps: { errors: [null, limit(3)] } });
  expect(result.current).toBe(3);
  wait(1000);
  expect(result.current).toBe(2);
  wait(10_000);
  expect(result.current).toBe(0);
});

it("a second limit starts a new count, and a list that loads ends it", () => {
  const { result, rerender } = renderHook(({ errors }) => useRateLimitTimer(errors), {
    initialProps: { errors: [limit(2)] as unknown[] },
  });
  wait(5000);
  rerender({ errors: [limit(8)] });
  expect(result.current).toBe(8);
  wait(1000);
  expect(result.current).toBe(7);
  rerender({ errors: [null] });
  expect(result.current).toBeNull();
});

it("other errors do not count", () => {
  expect(renderHook(() => useRateLimitTimer([{ status: 500, retryAfter: 9 }])).result.current).toBeNull();
});
