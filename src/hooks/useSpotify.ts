import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { proxyFetch, getSpotifySession, getLastSessionFailureReason, type SpotifySessionPayload } from '@/lib/spotifyClient';
import { useSpotifyPlayerStore, type AccountTier } from '@/store/spotifyStore';
import { isSpotifyMockMode } from '@/mocks/spotify/config';
import { getMyPlaylists } from '@/lib/spotify/playlists';
import { getSongLikes, savedSongKey } from '@/lib/spotify/songLikes';
import { fetchLikedTracks } from './useLikedTracks';

const FREE_SPOTIFY_PRODUCTS = new Set(['free', 'open']);

/**
 * Resolves the Spotify account tier from `/v1/me`'s `product` field.
 * Accepts paid plans beyond `'premium'` (e.g. `'student'`) and treats an
 * omitted `product` field (removed in Spotify's Feb 2026 Dev Mode API) as
 * `'premium'` unless the session was already downgraded to `'free'` by the SDK
 * or a `403 PREMIUM_REQUIRED` response.
 */
export function resolveAccountTierFromProduct(
  product: unknown,
  currentTier: AccountTier,
): AccountTier {
  if (typeof product === 'string') {
    const normalized = product.trim().toLowerCase();
    if (normalized) {
      return FREE_SPOTIFY_PRODUCTS.has(normalized) ? 'free' : 'premium';
    }
  }
  return currentTier === 'free' ? 'free' : 'premium';
}

const SESSION_RETRY_MS = 5000;

export function useSpotifySession() {
  return useQuery({
    queryKey: ['spotifySession'],
    queryFn: async ({ client, queryKey }): Promise<SpotifySessionPayload | null> => {
      const session = await getSpotifySession();
      if (!session?.accessToken) {
        const reason = getLastSessionFailureReason();
        if (reason === 'expired') {
          throw new Error('Session expired');
        }
        // No network for a moment is not a logout: the player stays connected and the music plays on.
        if (reason === 'unavailable') return client.getQueryData<SpotifySessionPayload | null>(queryKey) ?? null;
        return null;
      }
      return session;
    },
    retry: false,
    // Opened without a network: look again until there is an answer, so nobody has to reload.
    refetchInterval: (query) =>
      query.state.data === null && getLastSessionFailureReason() === 'unavailable' ? SESSION_RETRY_MS : false,
    staleTime: 55 * 60 * 1000, // 55 minutes
  });
}

export async function fetchSpotifyMe() {
  try {
    const data = await proxyFetch('/me');
    const store = useSpotifyPlayerStore.getState();
    const tier = resolveAccountTierFromProduct(data?.product, store.accountTier);
    store.setAccountTier(tier);
    return data;
  } catch (err) {
    // On failure, keep 'unknown'. Only a successful /me or SDK account_error may set 'free'.
    throw err;
  }
}

export function useSpotifyMe(options?: {
  enabled?: boolean;
  refetchInterval?: number | false | ((query: any) => number | false | undefined);
  refetchIntervalInBackground?: boolean;
  retry?: boolean | number | ((failureCount: number, error: any) => boolean);
}) {
  const { isSuccess, data: sessionData } = useSpotifySession();
  const isAuthenticated = isSuccess && !!sessionData?.accessToken;
  const isEnabled = options?.enabled !== false && isAuthenticated;

  return useQuery({
    queryKey: ['spotify', 'me'],
    queryFn: fetchSpotifyMe,
    enabled: isEnabled,
    staleTime: 5 * 60 * 1000,
    retry: options?.retry ?? false,
    refetchInterval: options?.refetchInterval,
    refetchIntervalInBackground: options?.refetchIntervalInBackground ?? true,
  });
}

export function usePlaylists(options?: { enabled?: boolean }) {
  const queryClient = useQueryClient();
  const queryKey = ['spotify', 'playlists'];
  const { isSuccess, data: sessionData } = useSpotifySession();
  const isAuthenticated = isSuccess && !!sessionData?.accessToken;
  const isEnabled = options?.enabled !== false && isAuthenticated;

  return useQuery({
    queryKey,
    queryFn: async () => {
      const userId = queryClient
        .ensureQueryData({
          queryKey: ['spotify', 'me'],
          queryFn: fetchSpotifyMe,
          staleTime: 5 * 60 * 1000,
        })
        .then((me) => me?.id)
        // Without the profile the list only can't tell which playlists are your own.
        .catch(() => undefined);
      return getMyPlaylists(userId, (firstPage) => {
        if (!queryClient.getQueryData(queryKey)) queryClient.setQueryData(queryKey, firstPage);
      });
    },
    enabled: isEnabled,
    staleTime: 60 * 1000,
  });
}

export function useBirthdayMix(options?: { enabled?: boolean }) {
  const queryClient = useQueryClient();
  const { isSuccess, data: sessionData } = useSpotifySession();
  const isAuthenticated = isSuccess && !!sessionData?.accessToken;
  const isEnabled = options?.enabled !== false && isAuthenticated;

  return useQuery({
    queryKey: ['spotify', 'birthdayMix'],
    queryFn: async () => {
      const [likedData, recentData, medTop] = await Promise.all([
        queryClient.ensureQueryData({
          queryKey: ['spotify', 'likedTracks', 0, 50],
          queryFn: () => fetchLikedTracks(0, 50),
          staleTime: 5 * 60 * 1000,
        }).catch(() => ({ tracks: [] })),
        queryClient.ensureQueryData({
          queryKey: ['spotify', 'recentlyPlayed'],
          queryFn: () => fetchRecentlyPlayed(50),
          staleTime: 2 * 60 * 1000,
        }).catch(() => []),
        proxyFetch('/me/top/tracks?limit=50&time_range=medium_term').catch(() => ({ items: [] })),
      ]);

      const medTracks = medTop?.items || [];
      const savedTracks = likedData?.tracks || [];
      // Birthday mix takes the first 30 of recently played (fetched with limit=50)
      const recentTracks = (recentData || []).slice(0, 30).map((i: any) => i?.track).filter(Boolean);

      const seen = new Set<string>();
      const merged = [...medTracks, ...recentTracks, ...savedTracks].filter((t: any) => {
        if (!t?.id || !t?.uri || seen.has(t.id)) return false;
        seen.add(t.id);
        return true;
      });

      // Fisher-Yates shuffle
      for (let i = merged.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [merged[i], merged[j]] = [merged[j], merged[i]];
      }

      return merged.slice(0, 35);
    },
    enabled: isEnabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function usePlayerQueue(options?: { enabled?: boolean }) {
  const { isSuccess, data: sessionData } = useSpotifySession();
  const isAuthenticated = isSuccess && !!sessionData?.accessToken;
  const isEnabled = options?.enabled === true && isAuthenticated;

  return useQuery({
    queryKey: ['spotify', 'playerQueue'],
    queryFn: async () => {
      const { getPlayerQueue } = await import('@/lib/spotify/player');
      return await getPlayerQueue();
    },
    enabled: isEnabled,
    refetchInterval: false,
    staleTime: 10_000,
  });
}

export function useTrackSavedStatus(trackId?: string) {
  const { isSuccess, data: sessionData } = useSpotifySession();
  const isAuthenticated = isSuccess && !!sessionData?.accessToken;
  const isMockTrack = Boolean(trackId && trackId.startsWith('track_mock_'));

  return useQuery({
    queryKey: savedSongKey(trackId ?? ''),
    queryFn: async () => {
      if (!trackId) return false;
      const data = await proxyFetch(`/me/library/contains?uris=spotify:track:${trackId}`, { isPolling: true });
      return data && data.length > 0 ? data[0] : false;
    },
    enabled: isAuthenticated && !!trackId && !(isMockTrack && !isSpotifyMockMode()),
    staleTime: 5 * 60 * 1000,
  });
}

export function useSpotifyMutations() {
  const queryClient = useQueryClient();

  const play = useMutation({
    mutationFn: async ({ uris, context_uri, offset, device_id }: { uris?: string[], context_uri?: string, offset?: { uri?: string, position?: number }, device_id?: string }) => {
      let url = '/me/player/play';
      if (device_id) url += `?device_id=${device_id}`;
      const body: Record<string, unknown> = {};
      if (uris) body.uris = uris;
      if (context_uri) body.context_uri = context_uri;
      if (offset) body.offset = offset;
      
      const payload = Object.keys(body).length > 0 ? JSON.stringify(body) : undefined;
      
      const { PLAYBACK_DEBUG } = await import('@/components/music/playback/playbackHelpers');
      if (PLAYBACK_DEBUG) {
        console.debug('[PLAYBACK_DEBUG] PUT /me/player/play request:', {
          url,
          body,
          clickedUri: uris?.[0] || offset?.uri || context_uri,
        });
      }

      await proxyFetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
    }
  });

  const toggleSave = getSongLikes(queryClient);

  const toggleShuffle = useMutation({
    mutationFn: async ({ state, device_id }: { state: boolean, device_id?: string }) => {
      let url = `/me/player/shuffle?state=${state}`;
      if (device_id) url += `&device_id=${device_id}`;
      await proxyFetch(url, { method: 'PUT' });
    }
  });

  const toggleRepeat = useMutation({
    mutationFn: async ({ state, device_id }: { state: 'off' | 'context' | 'track', device_id?: string }) => {
      let url = `/me/player/repeat?state=${state}`;
      if (device_id) url += `&device_id=${device_id}`;
      await proxyFetch(url, { method: 'PUT' });
    }
  });

  return { play, toggleSave, toggleShuffle, toggleRepeat };
}

export async function fetchRecentlyPlayed(limit: number = 50) {
  const { getRecentlyPlayed } = await import('@/lib/spotify/player');
  const data = await getRecentlyPlayed(limit);
  return data?.items || [];
}

export function useRecentlyPlayed(options?: { enabled?: boolean }) {
  const { isSuccess, data: sessionData } = useSpotifySession();
  const isAuthenticated = isSuccess && !!sessionData?.accessToken;
  const isEnabled = options?.enabled !== false && isAuthenticated;

  return useQuery({
    queryKey: ['spotify', 'recentlyPlayed'],
    queryFn: () => fetchRecentlyPlayed(50),
    enabled: isEnabled,
    staleTime: 2 * 60 * 1000, // 2 minutes (recently played can update frequently)
  });
}

export function useTopTracks(timeRange: 'short_term' | 'medium_term' | 'long_term' = 'medium_term', options?: { enabled?: boolean, limit?: number }) {
  const { isSuccess, data: sessionData } = useSpotifySession();
  const isAuthenticated = isSuccess && !!sessionData?.accessToken;
  const isEnabled = options?.enabled !== false && isAuthenticated;
  const limit = options?.limit || 10;

  return useQuery({
    queryKey: ['spotify', 'topTracks', timeRange, limit],
    queryFn: async () => {
      const data = await proxyFetch(`/me/top/tracks?limit=${limit}&time_range=${timeRange}`);
      return data?.items || [];
    },
    enabled: isEnabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useTopArtists(timeRange: 'short_term' | 'medium_term' | 'long_term' = 'medium_term', options?: { enabled?: boolean, limit?: number }) {
  const { isSuccess, data: sessionData } = useSpotifySession();
  const isAuthenticated = isSuccess && !!sessionData?.accessToken;
  const isEnabled = options?.enabled !== false && isAuthenticated;
  const limit = options?.limit || 10;

  return useQuery({
    queryKey: ['spotify', 'topArtists', timeRange, limit],
    queryFn: async () => {
      const data = await proxyFetch(`/me/top/artists?limit=${limit}&time_range=${timeRange}`);
      return data?.items || [];
    },
    enabled: isEnabled,
    staleTime: 5 * 60 * 1000,
  });
}
