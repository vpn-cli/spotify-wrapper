import { useQuery } from '@tanstack/react-query';
import { getArtist, getArtistAlbums, getArtistAlbumsPage } from '@/lib/spotify/artists';
import { searchSpotify } from '@/lib/spotify/search';
import { useSpotifySession } from './useSpotify';
import { useRestOfList, useWholeList } from './useRestOfList';

/** Some artists have hundreds of releases. The newest ones come first. */
const MAX_RELEASES = 100;

export function useArtist(id?: string) {
  const { isSuccess, data: sessionData } = useSpotifySession();
  const isAuthenticated = isSuccess && !!sessionData?.accessToken;

  return useQuery({
    queryKey: ['spotify', 'artist', id],
    queryFn: async () => {
      if (!id) return null;
      return await getArtist(id);
    },
    enabled: isAuthenticated && !!id,
    staleTime: 5 * 60 * 1000,
    retry: (failureCount, error: any) => {
      if (error?.status === 403 || error?.status === 404) return false;
      return failureCount < 3;
    }
  });
}

export function useArtistAlbums(id?: string) {
  const { isSuccess, data: sessionData } = useSpotifySession();
  const isAuthenticated = isSuccess && !!sessionData?.accessToken;
  const queryKey = ['spotify', 'artistAlbums', id];

  const query = useQuery({
    queryKey,
    queryFn: async () => {
      if (!id) return null;
      return await getArtistAlbums(id);
    },
    enabled: isAuthenticated && !!id,
    staleTime: 5 * 60 * 1000,
    retry: (failureCount, error: any) => {
      if (error?.status === 403 || error?.status === 404) return false;
      return failureCount < 3;
    }
  });

  const first = query.data;
  const rest = useRestOfList({
    firstPageKey: queryKey,
    first: first?.items ? { count: first.items.length, total: first.total ?? 0 } : null,
    loadPage: (offset) => getArtistAlbumsPage(id!, offset),
    max: MAX_RELEASES,
  });
  return { ...query, data: useWholeList(first, rest.items) };
}

export function useArtistFeaturedTracks(artistName?: string) {
  const { isSuccess, data: sessionData } = useSpotifySession();
  const isAuthenticated = isSuccess && !!sessionData?.accessToken;

  return useQuery({
    queryKey: ['spotify', 'artistFeaturedTracks', artistName],
    queryFn: async () => {
      if (!artistName) return null;
      return await searchSpotify({ query: `artist:"${artistName}"`, type: ['track'], limit: 10, offset: 0 });
    },
    enabled: isAuthenticated && !!artistName,
    staleTime: 5 * 60 * 1000,
    retry: (failureCount, error: any) => {
      if (error?.status === 403 || error?.status === 404) return false;
      return failureCount < 3;
    }
  });
}
