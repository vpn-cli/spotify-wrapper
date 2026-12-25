/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo } from 'react';
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { loadRestOfPages, type Page } from '@/lib/spotify/pages';

const NOTHING: any[] = [];

/**
 * Spotify gives lists in pages. The first page is on screen at once; this adds the others as they come in.
 * The key lies under the key of the first page, so a change of the list reloads both.
 */
export function useRestOfList(options: {
  firstPageKey: QueryKey;
  first: { count: number; total: number } | null | undefined;
  loadPage: (offset: number) => Promise<Page | null>;
  onPage?: (items: any[]) => void;
  max?: number;
}) {
  const { firstPageKey, first, loadPage, onPage, max } = options;
  const queryClient = useQueryClient();
  const queryKey = [...firstPageKey, 'rest'];
  const hasMore = Boolean(first && first.count > 0 && first.count < first.total);

  const query = useQuery<any[]>({
    queryKey,
    enabled: hasMore,
    staleTime: 5 * 60 * 1000,
    queryFn: () =>
      loadRestOfPages({
        startAt: first!.count,
        total: first!.total,
        loadPage,
        max,
        onPage: (items) => {
          // After a change the old list stays on screen until the new one is as long.
          const shown = queryClient.getQueryData<any[]>(queryKey);
          if (!shown || shown.length < items.length) queryClient.setQueryData(queryKey, items);
          onPage?.(items);
        },
      }),
    retry: (failureCount, error: any) =>
      error?.status !== 401 && error?.status !== 403 && error?.status !== 429 && failureCount < 2,
  });

  return {
    items: hasMore ? query.data ?? NOTHING : NOTHING,
    isLoading: hasMore && query.isFetching,
    isError: hasMore && query.isError,
    refetch: query.refetch,
  };
}

/** The first page and the rest as one list. The list stays the same object while nothing changes. */
export function useWholeList<T extends { items: any[] }>(first: T | null | undefined, rest: any[]) {
  return useMemo(
    () => (first && rest.length > 0 ? { ...first, items: [...first.items, ...rest] } : first),
    [first, rest]
  );
}
