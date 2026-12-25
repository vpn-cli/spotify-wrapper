import { useState, useEffect, useMemo, useCallback } from 'react';
import { attachEstimatedWordTimings, LyricLine } from '@/lib/lyrics';
import { askWithLogin } from '@/lib/askWithLogin';

export type LyricsStatus = 'loading' | 'found' | 'instrumental' | 'not_found' | 'error';

export interface LyricsData {
  status?: LyricsStatus;
  synced: LyricLine[] | null;
  plain: string | null;
  instrumental?: boolean;
  notFound?: boolean;
  source?: string;
  offsetMs?: number;
  error?: string;
  errorTimestamp?: number;
}

const lyricsCache: Record<string, LyricsData | null> = {};
const pendingRequests: Record<string, Promise<LyricsData | null> | undefined> = {};

export const CLIENT_ERROR_COOLDOWN_MS = 60 * 1000;

export function getValidCachedLyrics(trackId: string): LyricsData | null | undefined {
  if (!trackId) return undefined;
  const cached = lyricsCache[trackId];
  if (cached === undefined) return undefined;
  if (cached?.status === 'error') {
    // If errorTimestamp was not set (e.g. in test fixtures), default to now
    const timestamp = cached.errorTimestamp ?? Date.now();
    const errorAge = Date.now() - timestamp;
    if (errorAge < CLIENT_ERROR_COOLDOWN_MS) {
      return cached;
    }
    delete lyricsCache[trackId];
    return undefined;
  }
  return cached;
}

export function isLyricsInErrorCooldown(trackId: string): boolean {
  if (!trackId) return false;
  const cached = lyricsCache[trackId];
  if (cached?.status === 'error') {
    const timestamp = cached.errorTimestamp ?? Date.now();
    const errorAge = Date.now() - timestamp;
    if (errorAge < CLIENT_ERROR_COOLDOWN_MS) {
      return true;
    }
    delete lyricsCache[trackId];
  }
  return false;
}

/**
 * Shifts line time and all word start and end times by offsetMs.
 * A positive offsetMs makes the lyrics appear later.
 */
export function applyLyricsOffset(
  lines: LyricLine[] | null,
  offsetMs: number
): LyricLine[] | null {
  if (!lines || lines.length === 0 || offsetMs === 0) {
    return lines;
  }
  return lines.map((line) => ({
    ...line,
    timeMs: line.timeMs + offsetMs,
    words: line.words?.map((word) => ({
      ...word,
      startMs: word.startMs + offsetMs,
      endMs: word.endMs + offsetMs,
    })),
  }));
}

/**
 * Prefetches lyrics for a track into the module-level cache without touching React state.
 * Accepts optional trackName and artistName so the server route /api/lyrics does not need
 * to call the Spotify proxy to resolve track metadata. With `durationMs` the route can tell saved
 * lyrics that were timed for another version of the song.
 */
export async function prefetchLyrics(
  trackId: string,
  trackName?: string,
  artistName?: string,
  forceRefresh: boolean = false,
  durationMs?: number
): Promise<LyricsData | null> {
  if (!trackId) return null;

  if (!forceRefresh) {
    const cached = getValidCachedLyrics(trackId);
    if (cached !== undefined) {
      return cached;
    }
  }

  const pending = pendingRequests[trackId];
  if (pending && !forceRefresh) {
    return pending;
  }

  const promise = (async () => {
    try {
      const params = new URLSearchParams({ trackId });
      if (trackName) params.set('title', trackName);
      if (artistName) params.set('artist', artistName);
      if (forceRefresh) params.set('refresh', 'true');
      if (durationMs) params.set('duration', String(Math.round(durationMs / 1000)));

      const res = await askWithLogin(() => fetch(`/api/lyrics?${params.toString()}`));
      if (res.ok) {
        const data = await res.json();
        if (data?.synced) {
          data.synced = attachEstimatedWordTimings(data.synced);
        }
        if (data && typeof data.offsetMs !== 'number') {
          data.offsetMs = 0;
        }
        lyricsCache[trackId] = data;
        return data;
      }

      // Upstream or HTTP error (e.g. 503, 429, 500)
      const errBody = await res.json().catch(() => ({}));
      const errData: LyricsData = {
        status: 'error',
        synced: null,
        plain: null,
        instrumental: false,
        notFound: false,
        error: errBody?.error || `Failed to fetch lyrics (${res.status})`,
        errorTimestamp: Date.now(),
        offsetMs: 0,
      };
      lyricsCache[trackId] = errData;
      return errData;
    } catch (e) {
      console.error(e);
      const errData: LyricsData = {
        status: 'error',
        synced: null,
        plain: null,
        instrumental: false,
        notFound: false,
        error: 'Network connection error',
        errorTimestamp: Date.now(),
        offsetMs: 0,
      };
      lyricsCache[trackId] = errData;
      return errData;
    } finally {
      delete pendingRequests[trackId];
    }
  })();

  pendingRequests[trackId] = promise;
  return promise;
}

export function setCachedLyrics(trackId: string, data: LyricsData | null): void {
  if (!trackId) return;
  lyricsCache[trackId] = data;
}

export function clearCachedLyrics(trackId?: string): void {
  if (trackId) {
    delete lyricsCache[trackId];
    delete pendingRequests[trackId];
  } else {
    for (const key of Object.keys(lyricsCache)) delete lyricsCache[key];
    for (const key of Object.keys(pendingRequests)) delete pendingRequests[key];
  }
}

export function getCachedLyrics(trackId: string): LyricsData | null | undefined {
  return lyricsCache[trackId];
}

export function useLyrics(
  trackId: string | null | undefined,
  trackName?: string,
  artistName?: string,
  durationMs?: number
) {
  const cached = trackId ? getValidCachedLyrics(trackId) : undefined;

  const [prevTrackId, setPrevTrackId] = useState<string | null | undefined>(trackId);
  const [baseLyricsData, setBaseLyricsData] = useState<LyricsData | null>(() => {
    return cached !== undefined ? cached : null;
  });

  const [offsetMs, setOffsetMsState] = useState<number>(() => {
    return cached?.offsetMs ?? 0;
  });

  const [isLyricsLoading, setIsLyricsLoading] = useState<boolean>(() => {
    return !!trackId && cached === undefined;
  });

  // Adjust state during render when trackId changes
  if (trackId !== prevTrackId) {
    setPrevTrackId(trackId);
    const newCached = trackId ? getValidCachedLyrics(trackId) : undefined;
    setBaseLyricsData(newCached !== undefined ? newCached : null);
    setOffsetMsState(newCached?.offsetMs ?? 0);
    setIsLyricsLoading(Boolean(trackId && newCached === undefined));
  }

  const retryLyrics = useCallback(async () => {
    if (!trackId) return;
    clearCachedLyrics(trackId);
    setIsLyricsLoading(true);
    const data = await prefetchLyrics(trackId, trackName, artistName, true, durationMs);
    setBaseLyricsData(data);
    setOffsetMsState(data?.offsetMs ?? 0);
    setIsLyricsLoading(false);
  }, [trackId, trackName, artistName, durationMs]);

  useEffect(() => {
    if (!trackId) return;
    const cachedEntry = getValidCachedLyrics(trackId);
    if (cachedEntry !== undefined) {
      return;
    }

    let isCancelled = false;

    prefetchLyrics(trackId, trackName, artistName, false, durationMs).then((data) => {
      if (isCancelled) return;
      setBaseLyricsData(data);
      setOffsetMsState(data?.offsetMs ?? 0);
      setIsLyricsLoading(false);
    });

    return () => {
      isCancelled = true;
    };
  }, [trackId, trackName, artistName, durationMs]);

  // Derived shifted lyrics computed when lyrics load or offset changes (never per frame)
  const lyricsData = useMemo<LyricsData | null>(() => {
    if (!baseLyricsData) return null;
    return {
      ...baseLyricsData,
      offsetMs,
      synced: applyLyricsOffset(baseLyricsData.synced, offsetMs),
    };
  }, [baseLyricsData, offsetMs]);

  return {
    lyricsData,
    isLyricsLoading,
    retryLyrics,
  };
}
