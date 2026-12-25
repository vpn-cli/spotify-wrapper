"use client";

import { useState, useEffect } from "react";

type LimitError = { status?: number; retryAfter?: number } | null | undefined;

/** The seconds until Spotify answers again, or null without a limit. A new limit starts a new count. */
export function useRateLimitTimer(errors: unknown[] = []): number | null {
  const limit = (errors as LimitError[]).find((error) => error?.status === 429 && error.retryAfter);
  const [count, setCount] = useState<{ limit: LimitError; seconds: number } | null>(null);

  useEffect(() => {
    if (!limit?.retryAfter) return;
    // From the clock, because a page in the background gets few ticks.
    const endsAt = Date.now() + limit.retryAfter * 1000;
    const interval = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setCount({ limit, seconds });
      if (seconds === 0) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [limit]);

  if (!limit) return null;
  return count && count.limit === limit ? count.seconds : limit.retryAfter ?? null;
}
