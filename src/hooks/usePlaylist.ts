import { useQuery } from '@tanstack/react-query';
import { getPlaylist, getPlaylistItems, getPlaylistItemsPage } from '@/lib/spotify/playlists';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useRestOfList, useWholeList } from './useRestOfList';
import { useSpotifySession } from './useSpotify';

export function usePlaylist(id: string | null) {
  const { isSuccess, data: sessionData } = useSpotifySession();
  const isAuthenticated = isSuccess && !!sessionData?.accessToken;

  return useQuery({
    queryKey: ['spotify', 'playlist', id],
    queryFn: async () => {
      if (!id) return null;
      return await getPlaylist(id);
    },
    enabled: isAuthenticated && !!id,
    staleTime: 5 * 60 * 1000,
  });
}

export function usePlaylistItems(id: string | null) {
  const { isSuccess, data: sessionData } = useSpotifySession();
  const isAuthenticated = isSuccess && !!sessionData?.accessToken;
  const queryKey = ['spotify', 'playlistItems', id];

  const query = useQuery({
    queryKey,
    queryFn: async () => {
      if (!id) return null;
      return await getPlaylistItems(id);
    },
    enabled: isAuthenticated && !!id,
    staleTime: 5 * 60 * 1000,
    retry: (failureCount, error: any) => {
      if (error?.status === 403 || error?.status === 401 || error?.status === 429) return false;
      return failureCount < 3;
    },
  });

  const first = query.data;
  const rest = useRestOfList({
    firstPageKey: queryKey,
    first: isAuthenticated && id && first ? { count: first.count ?? 0, total: first.total } : null,
    loadPage: (offset) => getPlaylistItemsPage(id!, offset),
    onPage: (items) => {
      // The playlist can already play from its first page: its queue gets the other songs too.
      const contextUri = `spotify:playlist:${id}`;
      useSpotifyPlayerStore
        .getState()
        .extendQueue(contextUri, [...(first?.items ?? []), ...items].map((track) => ({ track, contextUri })));
    },
  });
  return {
    ...query,
    data: useWholeList(first, rest.items),
    isRestError: rest.isError,
    refetchRest: rest.refetch,
  };
}
