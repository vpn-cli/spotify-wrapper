"use client";

import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { useState } from 'react';

type SpotifyError = Error & { status?: number; retryAfter?: number };

/** Lists that Spotify refused with "too many requests" load again by themselves when the wait is over. */
export function createQueryClient(): QueryClient {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let loadAt = 0;
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        const { status, retryAfter } = error as SpotifyError;
        if (status !== 429) return;
        // One moment for all of them, after the longest wait.
        const at = Date.now() + (retryAfter ?? 60) * 1000 + 500;
        if (timer && at <= loadAt) return;
        clearTimeout(timer);
        loadAt = at;
        timer = setTimeout(() => {
          timer = undefined;
          void client.refetchQueries({
            type: 'active',
            predicate: (query) => (query.state.error as SpotifyError | null)?.status === 429,
          });
        }, at - Date.now());
      },
    }),
    defaultOptions: {
      queries: {
        retry: (failureCount, error: SpotifyError) => {
          if (error?.status === 403 || error?.status === 401 || error?.status === 429) return false;
          return failureCount < 2;
        },
        refetchOnWindowFocus: false, // Prevent spamming API on tab focus
        staleTime: 60 * 1000, // 1 minute default stale time
        gcTime: 30 * 60 * 1000, // A list opened again within half an hour shows at once
      },
    },
  });
  return client;
}

export default function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(createQueryClient);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
