import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  redis,
  hashToken,
  getSpotifyApiLock,
  setSpotifyApiLock,
  reserveSpotifyRateLimit,
  deleteByPattern,
  keyPrefix,
} from '@/lib/server/redis';
import { recordUpstreamSpotifyRequest } from '@/lib/server/spotifyLogger';
import { ownAccessToken } from '@/lib/server/loginCookies';
import { isFromThisApp } from '@/lib/server/sameOrigin';
import {
  inFlightGetRequests,
  InFlightResult,
} from '@/lib/server/spotifyInFlight';
import { isSpotifyMockMode, MOCK_USER_ID, getMockSpotifyProduct } from '@/mocks/spotify/config';
import tracksFixture from '@/mocks/spotify/fixtures/tracks.json';
import playlistsFixture from '@/mocks/spotify/fixtures/playlists.json';
import playerFixture from '@/mocks/spotify/fixtures/player.json';
import artistsFixture from '@/mocks/spotify/fixtures/artists.json';

/** Every address that this app asks for. A path cannot lead out of Spotify's own `/v1/`. */
const PATH_PART = /^[\w-]+$/;
/** Without a limit, one silent request keeps the screen and the server waiting. */
const SPOTIFY_TIMEOUT_MS = 10_000;

export interface EndpointCacheRule {
  exact?: string;
  prefix?: string;
  ttl: number | null;
}

export const ENDPOINT_CACHE_RULES: EndpointCacheRule[] = [
  // me/player/queue: never cached in Redis
  { exact: 'me/player/queue', ttl: null },
  // me/top/tracks and me/top/artists: 6 hours (21600 seconds)
  { prefix: 'me/top/tracks', ttl: 21600 },
  { prefix: 'me/top/artists', ttl: 21600 },
  // me/player/recently-played: 60 seconds
  { prefix: 'me/player/recently-played', ttl: 60 },
  // Existing cached endpoints (1 hour = 3600 seconds)
  { exact: 'me', ttl: 3600 },
  { prefix: 'me/playlists', ttl: 3600 },
  { prefix: 'search', ttl: 3600 },
  { prefix: 'me/tracks', ttl: 3600 },
  { prefix: 'me/library', ttl: 3600 },
  { prefix: 'playlists/', ttl: 3600 },
];

export function getEndpointTtl(pathString: string): number | null {
  for (const rule of ENDPOINT_CACHE_RULES) {
    if (rule.exact !== undefined && pathString === rule.exact) {
      return rule.ttl;
    }
    if (rule.prefix !== undefined && pathString.startsWith(rule.prefix)) {
      return rule.ttl;
    }
  }
  return null;
}

export const _inFlightGetRequestsForTesting = inFlightGetRequests;

/** The page needs no more of Spotify's headers. Its cookies and cache rules are not for this site. */
function passedHeaders(response: Response): Record<string, string> {
  const passed: Record<string, string> = {};
  for (const name of ['content-type', 'retry-after']) {
    const value = response.headers?.get?.(name);
    if (value) passed[name] = value;
  }
  return passed;
}

function toNextResponse(result: InFlightResult): NextResponse {
  if (result.isNoContent) {
    return new NextResponse(null, { status: 204 });
  }
  if (result.isJson) {
    return NextResponse.json(result.body, {
      status: result.status,
      headers: result.headers,
    });
  }
  return new NextResponse(result.body, {
    status: result.status,
    statusText: result.statusText,
    headers: result.headers,
  });
}

async function executeUpstreamRequest(
  request: Request,
  spotifyUrl: string,
  accessToken: string,
  isCacheable: boolean,
  ttl: number | null,
  cacheKey: string,
  tokenHash: string,
  pathString: string,
  url: URL,
): Promise<InFlightResult> {
  const headers = new Headers();
  headers.set('Authorization', `Bearer ${accessToken}`);
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('Content-Type', contentType);

  const options: RequestInit = {
    method: request.method,
    headers,
    signal: AbortSignal.timeout(SPOTIFY_TIMEOUT_MS),
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const body = await request.text();
    if (body) options.body = body;
  }

  recordUpstreamSpotifyRequest(spotifyUrl);
  const response = await fetch(spotifyUrl, options);

  // 4. Handle 401: return 401 directly so client wrapper's single-flight getFreshToken refreshes via /api/spotify/session
  if (response.status === 401) {
    console.warn(
      `[${new Date().toISOString()}] [Spotify Proxy] Upstream 401 Unauthorized for ${request.method} ${spotifyUrl}. Returning 401 to client.`,
    );
    return {
      status: 401,
      isJson: true,
      isNoContent: false,
      body: { error: 'Unauthorized' },
      headers: {},
    };
  }

  // Log status code and response body for every failed Spotify API call
  if (!response.ok && response.status !== 204) {
    const cloned =
      typeof response.clone === 'function' ? response.clone() : null;
    const bodyText = cloned ? await cloned.text().catch(() => '') : '';
    console.error(
      `[${new Date().toISOString()}] [Spotify API Failed] ${request.method} ${spotifyUrl} - Status: ${response.status}, Body:`,
      bodyText,
    );
  }

  // 5. Handle 403 (Pass directly to client, no retry)
  if (response.status === 403) {
    const data = await response.json().catch(() => ({}));
    console.error(
      `[Spotify API 403 Forbidden] URL: ${spotifyUrl}`,
      JSON.stringify(data, null, 2),
    );
    return {
      status: 403,
      isJson: true,
      isNoContent: false,
      body: data,
      headers: {},
    };
  }

  // 6. Handle 429 (Set Circuit Breaker)
  if (response.status === 429) {
    const retryAfterStr = response.headers.get('Retry-After');
    let retryAfter = retryAfterStr ? parseInt(retryAfterStr, 10) : 60;
    if (isNaN(retryAfter)) retryAfter = 60;

    await setSpotifyApiLock(retryAfter);

    return {
      status: 429,
      isJson: true,
      isNoContent: false,
      body: { error: 'Too Many Requests', retryAfter },
      headers: { 'Retry-After': String(retryAfter) },
    };
  }

  // 6b. Bust playlist and track cache after successful write operations
  if (
    response.ok &&
    request.method !== 'GET' &&
    request.method !== 'HEAD' &&
    redis
  ) {
    const isLibraryPlaylistWrite =
      pathString === 'me/library' &&
      !!url.searchParams.get('uris')?.includes('spotify:playlist:');
    const isPlaylistWrite =
      pathString.startsWith('me/playlists') ||
      pathString.startsWith('playlists/') ||
      isLibraryPlaylistWrite;
    if (isPlaylistWrite) {
      try {
        // Bust playlist caches using SCAN pattern deletes
        await deleteByPattern(
          `${keyPrefix()}spotify_cache:${tokenHash}:https://api.spotify.com/v1/me/playlists*`,
        );

        // Targeted cache invalidation for specific playlist operations
        let playlistId = null;
        const match = pathString.match(/^playlists\/([^/]+)/);
        if (match && match[1]) {
          playlistId = match[1];
        } else if (isLibraryPlaylistWrite) {
          const uris = url.searchParams.get('uris');
          const pMatch = uris?.match(/spotify:playlist:([^,&]+)/);
          if (pMatch && pMatch[1]) {
            playlistId = pMatch[1];
          }
        }

        if (playlistId) {
          await deleteByPattern(
            `${keyPrefix()}spotify_cache:${tokenHash}:https://api.spotify.com/v1/playlists/${playlistId}*`,
          );
        }
      } catch (e: any) {
        console.error(
          'Redis error busting playlist cache:',
          e?.message || JSON.stringify(e),
        );
      }
    }

    const isTrackWrite =
      pathString.startsWith('me/tracks') ||
      (pathString.startsWith('me/library') && !isLibraryPlaylistWrite);
    if (isTrackWrite) {
      try {
        await deleteByPattern(
          `${keyPrefix()}spotify_cache:${tokenHash}:https://api.spotify.com/v1/me/tracks*`,
        );
        await deleteByPattern(
          `${keyPrefix()}spotify_cache:${tokenHash}:https://api.spotify.com/v1/me/library/contains*`,
        );
      } catch (e: any) {
        console.error(
          'Redis error busting track cache:',
          e?.message || JSON.stringify(e),
        );
      }
    }
  }

  // 7. Parse and Cache Success Responses
  if (response.ok && isCacheable && ttl !== null) {
    const clonedResponse = response.clone();
    const text = await clonedResponse.text();
    let data;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (data) {
      if (redis) {
        redis.set(cacheKey, data, { ex: ttl }).catch(console.error);
        if (pathString === 'me' && data && data.id) {
          redis
            .set(`${keyPrefix()}spotify_user:${tokenHash}`, data.id, {
              ex: ttl,
            })
            .catch(console.error);
        }
      }
      return {
        status: 200,
        isJson: true,
        isNoContent: false,
        body: data,
        headers: { 'X-Cache': 'MISS' },
      };
    }
  }

  if (response.status === 204) {
    return {
      status: 204,
      isJson: false,
      isNoContent: true,
      body: null,
      headers: {},
    };
  }

  const responseContentType = response.headers?.get
    ? response.headers.get('content-type') || ''
    : '';
  if (responseContentType.includes('application/json')) {
    const data = await response.json().catch(() => null);
    return {
      status: response.status,
      isJson: true,
      isNoContent: false,
      body: data,
      headers: passedHeaders(response),
    };
  }

  // Forward non-JSON or uncacheable responses
  const responseBody = await response.arrayBuffer();

  return {
    status: response.status,
    statusText: response.statusText,
    isJson: false,
    isNoContent: false,
    body: responseBody,
    headers: passedHeaders(response),
  };
}

async function handleReq(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  if (request.method !== 'GET' && !isFromThisApp(request)) {
    return NextResponse.json({ error: 'Forbidden: Origin mismatch' }, { status: 403 });
  }

  const { path } = await params;
  if (!path.every((part) => PATH_PART.test(part))) {
    return NextResponse.json({ error: 'Not an address of Spotify' }, { status: 400 });
  }
  const pathString = path.join('/');
  const url = new URL(request.url);

  // In mock mode: short-circuit allowlisted GET endpoints. Writes (POST/PUT/DELETE)
  // fall through to the 501 below, except play.
  if (isSpotifyMockMode()) {
    if (getMockSpotifyProduct() === 'free') {
      if (pathString === 'me/player' || pathString.startsWith('me/player/')) {
        return NextResponse.json(
          {
            error: {
              status: 403,
              message: 'Player command failed: Premium required',
              reason: 'PREMIUM_REQUIRED',
            },
          },
          { status: 403 },
        );
      }
    }

    if (request.method === 'GET') {
      if (pathString === 'me') {
        console.info('[Spotify Proxy] Mock served:', pathString);
        return NextResponse.json({
          id: MOCK_USER_ID,
          display_name: 'Mock User',
          product: getMockSpotifyProduct(),
        });
      }

      if (pathString === 'me/playlists') {
        console.info('[Spotify Proxy] Mock served:', pathString);
        return NextResponse.json({
          items: playlistsFixture,
          total: playlistsFixture.length,
          limit: 50,
          offset: 0,
        });
      }

      if (pathString === 'me/player/recently-played') {
        console.info('[Spotify Proxy] Mock served:', pathString);
        return NextResponse.json({
          items: tracksFixture.slice(0, 6).map((t, i) => ({
            track: t,
            played_at: new Date(1700000000000 - i * 180000).toISOString(),
            context: null,
          })),
          total: 6,
          limit: 50,
          cursors: null,
        });
      }

      if (pathString === 'me/tracks') {
        console.info('[Spotify Proxy] Mock served:', pathString);
        return NextResponse.json({
          items: tracksFixture.slice(0, 5).map((t, i) => ({
            added_at: new Date(1700000000000 + i * 3600000).toISOString(),
            track: t,
          })),
          total: 5,
          limit: 50,
          offset: 0,
        });
      }

      if (pathString === 'me/library/contains') {
        console.info('[Spotify Proxy] Mock served:', pathString);
        const urisList = url.searchParams.getAll('uris');
        const idsList = url.searchParams.getAll('ids');
        const combined = [...urisList, ...idsList]
          .flatMap((s) => s.split(','))
          .filter(Boolean);
        const count = combined.length > 0 ? combined.length : 1;
        return NextResponse.json(new Array(count).fill(false));
      }

      if (pathString === 'me/top/tracks') {
        console.info('[Spotify Proxy] Mock served:', pathString);
        return NextResponse.json({
          items: tracksFixture.slice(0, 8),
          total: 8,
          limit: 20,
          offset: 0,
        });
      }

      if (pathString === 'me/top/artists') {
        console.info('[Spotify Proxy] Mock served:', pathString);
        return NextResponse.json({
          items: artistsFixture,
          total: artistsFixture.length,
          limit: 20,
          offset: 0,
        });
      }

      // Nothing plays on another device: the mock player is the only one.
      if (pathString === 'me/player') return new NextResponse(null, { status: 204 });

      if (pathString === 'me/player/queue') {
        console.info('[Spotify Proxy] Mock served:', pathString);
        return NextResponse.json({
          currently_playing: playerFixture.item,
          queue: tracksFixture.slice(1, 5),
        });
      }

      if (pathString === 'me/player/devices') {
        console.info('[Spotify Proxy] Mock served:', pathString);
        return NextResponse.json({ devices: [] });
      }

      if (pathString === 'search') {
        console.info('[Spotify Proxy] Mock served:', pathString);
        // Spotify field filters (artist:"X", album:X, track:"X") narrow by field;
        // whatever text remains matches any field, as before.
        const filters: Record<string, string> = {};
        const q = (url.searchParams.get('q') || '')
          .replace(/\b(artist|album|track):(?:"([^"]*)"|(\S+))/gi, (_m, field: string, quoted?: string, bare?: string) => {
            filters[field.toLowerCase()] = (quoted ?? bare ?? '').toLowerCase();
            return ' ';
          })
          .trim()
          .toLowerCase();
        const has = (value: unknown, needle?: string) =>
          needle === undefined || (typeof value === 'string' && value.toLowerCase().includes(needle));
        const types = (url.searchParams.get('type') || 'track')
          .split(',')
          .map((s) => s.trim());

        const seenAlbums = new Map<string, any>();
        for (const t of tracksFixture as any[]) {
          if (t?.album?.id && !seenAlbums.has(t.album.id)) {
            seenAlbums.set(t.album.id, {
              ...t.album,
              album_type: 'album',
              release_date: '1997-05-21',
              total_tracks: (tracksFixture as any[]).filter((x) => x?.album?.id === t.album.id).length,
              artists: t.artists || [],
            });
          }
        }
        const albumsList = Array.from(seenAlbums.values());

        const matchedTracks = types.includes('track')
          ? (tracksFixture as any[]).filter(
              (t) =>
                has(t.name, filters.track) &&
                has(t.album?.name, filters.album) &&
                (filters.artist === undefined || t.artists?.some((a: any) => has(a.name, filters.artist))) &&
                (!q ||
                  t.name?.toLowerCase().includes(q) ||
                  t.album?.name?.toLowerCase().includes(q) ||
                  t.artists?.some((a: any) => a.name?.toLowerCase().includes(q))),
            )
          : [];
        const matchedArtists = types.includes('artist')
          ? (artistsFixture as any[]).filter(
              (a) => has(a.name, filters.artist) && (!q || a.name?.toLowerCase().includes(q)),
            )
          : [];
        const matchedAlbums = types.includes('album')
          ? albumsList.filter(
              (al) =>
                has(al.name, filters.album) &&
                (filters.artist === undefined || al.artists?.some((a: any) => has(a.name, filters.artist))) &&
                (!q ||
                  al.name?.toLowerCase().includes(q) ||
                  al.artists?.some((a: any) => a.name?.toLowerCase().includes(q))),
            )
          : [];
        const matchedPlaylists = types.includes('playlist')
          ? (playlistsFixture as any[]).filter(
              (p) => !q || p.name?.toLowerCase().includes(q),
            )
          : [];

        return NextResponse.json({
          tracks: { items: matchedTracks, total: matchedTracks.length, limit: 10, offset: 0 },
          artists: { items: matchedArtists, total: matchedArtists.length, limit: 10, offset: 0 },
          albums: { items: matchedAlbums, total: matchedAlbums.length, limit: 10, offset: 0 },
          playlists: { items: matchedPlaylists, total: matchedPlaylists.length, limit: 10, offset: 0 },
        });
      }

      if (pathString.startsWith('albums/') && pathString.endsWith('/tracks')) {
        console.info('[Spotify Proxy] Mock served:', pathString);
        const albumId = pathString.slice('albums/'.length, -'/tracks'.length);
        const matched = (tracksFixture as any[]).filter((t) => t?.album?.id === albumId);
        const items = matched.length > 0 ? matched : (tracksFixture as any[]).slice(0, 5);
        return NextResponse.json({ items, total: items.length, limit: 50, offset: 0 });
      }

      if (pathString.startsWith('albums/')) {
        console.info('[Spotify Proxy] Mock served:', pathString);
        const albumId = pathString.slice('albums/'.length);
        const matched = (tracksFixture as any[]).filter((t) => t?.album?.id === albumId);
        const first = matched[0] || (tracksFixture as any[])[0];
        const albumTracks = matched.length > 0 ? matched : (tracksFixture as any[]).slice(0, 5);
        return NextResponse.json({
          id: first?.album?.id || albumId,
          name: first?.album?.name || 'OK Computer',
          uri: first?.album?.uri || `spotify:album:${albumId}`,
          album_type: 'album',
          release_date: '1997-05-21',
          total_tracks: albumTracks.length,
          artists: first?.artists || [],
          images: first?.album?.images || [],
          tracks: { items: albumTracks, total: albumTracks.length, limit: 50, offset: 0 },
        });
      }

      if (pathString.startsWith('artists/') && pathString.endsWith('/albums')) {
        console.info('[Spotify Proxy] Mock served:', pathString);
        const artistId = pathString.slice('artists/'.length, -'/albums'.length);
        const seenAlbums = new Map<string, any>();
        for (const t of tracksFixture as any[]) {
          const hasArtist = t?.artists?.some((a: any) => a.id === artistId);
          if (hasArtist && t?.album?.id && !seenAlbums.has(t.album.id)) {
            seenAlbums.set(t.album.id, {
              ...t.album,
              album_group: 'album',
              album_type: 'album',
              release_date: '1997-05-21',
              artists: t.artists || [],
            });
          }
        }
        const items = Array.from(seenAlbums.values());
        return NextResponse.json({ items, total: items.length, limit: 10, offset: 0 });
      }

      if (pathString.startsWith('artists/')) {
        console.info('[Spotify Proxy] Mock served:', pathString);
        const artistId = pathString.slice('artists/'.length);
        const artist =
          (artistsFixture as Array<{ id: string }>).find(
            (a) => a.id === artistId,
          ) || artistsFixture[0];
        return NextResponse.json(artist);
      }

      if (
        pathString.startsWith('playlists/') &&
        pathString.endsWith('/items')
      ) {
        console.info('[Spotify Proxy] Mock served:', pathString);
        return NextResponse.json({
          items: tracksFixture.slice(0, 3).map((t, i) => ({
            added_at: `2025-10-0${i + 1}T00:00:00.000Z`,
            track: t,
          })),
          total: 3,
          limit: 100,
          offset: 0,
        });
      }

      if (pathString.startsWith('playlists/')) {
        console.info('[Spotify Proxy] Mock served:', pathString);
        const playlistId = pathString.slice('playlists/'.length);
        const pl =
          (playlistsFixture as Array<{ id: string }>).find(
            (p) => p.id === playlistId,
          ) || playlistsFixture[0];
        return NextResponse.json({
          ...pl,
          tracks: {
            items: tracksFixture.slice(0, 3).map((t, i) => ({
              added_at: `2025-10-0${i + 1}T00:00:00.000Z`,
              track: t,
            })),
            total: 3,
          },
        });
      }

      if (pathString.startsWith('tracks/')) {
        const trackId = pathString.slice('tracks/'.length);
        const track = (tracksFixture as Array<{ id: string }>).find(
          (t) => t.id === trackId,
        );
        if (track) {
          console.info('[Spotify Proxy] Mock served:', pathString);
          return NextResponse.json(track);
        }
        return NextResponse.json({ error: 'not found' }, { status: 404 });
      }
    }

    // Spotify accepts a play request with an empty answer. After a refusal the app shows the old song
    // again, so without this a tapped song would never stay in mock mode.
    if (request.method === 'PUT' && pathString === 'me/player/play') {
      return new NextResponse(null, { status: 204 });
    }

    return NextResponse.json(
      { error: 'mock endpoint not implemented' },
      { status: 501 },
    );
  }

  const searchParams = new URLSearchParams(url.search);
  if (searchParams.has('limit')) {
    let limit = parseInt(searchParams.get('limit') || '', 10);
    if (!isNaN(limit)) {
      // February 2026: Search endpoint limit parameter maximum value is 10
      if (pathString.startsWith('search')) {
        limit = Math.min(Math.max(1, limit), 10);
      }
      searchParams.set('limit', limit.toString());
    } else {
      searchParams.delete('limit');
    }
  }
  searchParams.sort();
  const qs = searchParams.toString();
  const spotifyUrl = `https://api.spotify.com/v1/${pathString}${qs ? '?' + qs : ''}`;

  const accessToken = ownAccessToken(await cookies());

  if (!accessToken) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const tokenHash = hashToken(accessToken);

  try {
    // A person has pressed play, pause, skip or seek and waits for the sound: both checks run at the same time.
    // The press counts in the app's own budget, but only Spotify's lock can refuse it.
    const isPlayerCommand = request.method === 'PUT' && /^me\/player(\/|$)/.test(pathString);
    const counted = isPlayerCommand ? reserveSpotifyRateLimit(tokenHash, pathString) : null;

    // 1. Check Circuit Breaker Lock
    const lock = await getSpotifyApiLock();
    if (lock) {
      return NextResponse.json(
        {
          error: 'Too Many Requests (Circuit Breaker)',
          retryAfter: lock.retryAfter,
        },
        { status: 429 },
      );
    }

    // 2. Check Cache for read-heavy endpoints (GET requests) BEFORE Rate Limiter
    // Cache hits must NEVER call the limiter, even when budget is exhausted.
    const endpointTtl =
      request.method === 'GET' ? getEndpointTtl(pathString) : null;
    const isCacheable = endpointTtl !== null;

    const cacheKey = `${keyPrefix()}spotify_cache:${tokenHash}:${spotifyUrl}`;
    if (isCacheable && redis) {
      try {
        const cachedData = await redis.get(cacheKey);
        if (cachedData) {
          return NextResponse.json(cachedData, {
            status: 200,
            headers: { 'X-Cache': 'HIT' },
          });
        }
      } catch (e) {
        console.error('Redis error checking cache:', e);
      }
    }

    // 3. Rate Limiter & Upstream Request Execution (with GET coalescing)
    if (request.method === 'GET') {
      let inFlight = inFlightGetRequests.get(cacheKey);
      if (!inFlight) {
        inFlight = (async () => {
          try {
            const limitRes = await reserveSpotifyRateLimit(
              tokenHash,
              pathString,
            );
            if (!limitRes.allowed) {
              return {
                status: 429,
                isJson: true,
                isNoContent: false,
                body: {
                  error: 'Too Many Requests (Rate Limit Exceeded)',
                  source: 'local-limiter',
                  retryAfter: limitRes.retryAfter,
                },
                headers: { 'Retry-After': String(limitRes.retryAfter) },
              };
            }

            return await executeUpstreamRequest(
              request,
              spotifyUrl,
              accessToken,
              isCacheable,
              endpointTtl,
              cacheKey,
              tokenHash,
              pathString,
              url,
            );
          } finally {
            inFlightGetRequests.delete(cacheKey);
          }
        })();

        inFlightGetRequests.set(cacheKey, inFlight);
      }

      const result = await inFlight;
      return toNextResponse(result);
    } else {
      // Non-GET requests (PUT, POST, DELETE, etc.) - writes
      const limitRes = await (counted ?? reserveSpotifyRateLimit(tokenHash, pathString));
      if (!limitRes.allowed && !isPlayerCommand) {
        return NextResponse.json(
          {
            error: 'Too Many Requests (Rate Limit Exceeded)',
            source: 'local-limiter',
            retryAfter: limitRes.retryAfter,
          },
          {
            status: 429,
            headers: { 'Retry-After': String(limitRes.retryAfter) },
          },
        );
      }

      const result = await executeUpstreamRequest(
        request,
        spotifyUrl,
        accessToken,
        isCacheable,
        endpointTtl,
        cacheKey,
        tokenHash,
        pathString,
        url,
      );
      return toNextResponse(result);
    }
  } catch (error: any) {
    if (error?.name === 'TimeoutError') {
      console.warn(`[Spotify Proxy] No answer in ${SPOTIFY_TIMEOUT_MS} ms: ${request.method} ${pathString}`);
      return NextResponse.json({ error: 'Spotify did not answer in time' }, { status: 504 });
    }
    console.error('Proxy error:', error);
    // TODO: Sentry.captureException(error)
    return NextResponse.json(
      {
        error: 'Internal Server Error',
        details: error?.message || String(error),
      },
      { status: 500 },
    );
  }
}

export const GET = handleReq;
export const POST = handleReq;
export const PUT = handleReq;
export const PATCH = handleReq;
export const DELETE = handleReq;
