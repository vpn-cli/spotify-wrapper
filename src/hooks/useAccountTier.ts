"use client";

import { useEffect, useRef } from "react";
import { useSpotifySession, useSpotifyMe } from "./useSpotify";
import { useSpotifyPlayerStore, AccountTier } from "@/store/spotifyStore";
import { notifyRecoveryError } from "@/lib/spotifyRecovery";
import { useSpotifyLockStore } from "@/store/spotifyLockStore";

export const SPOTIFY_UNREACHABLE_MSG = "Can't reach Spotify right now. Trying again shortly.";

type ProxyError = { status?: number; retryAfter?: number } | null;

/** At most once every 30 seconds, and never before the end of a wait that Spotify asked for. */
function retryWaitMs(error: ProxyError): number {
  const errRetryAfter = typeof error?.retryAfter === "number" ? error.retryAfter : 0;
  return Math.max(30_000, errRetryAfter * 1000);
}

/**
 * Resolves Spotify account tier ('premium' | 'free' | 'unknown') wherever the player appears.
 * Reuses the existing cached/merged ['spotify', 'me'] React Query call without issuing new requests.
 * Automatically retries up to at most once every 30 seconds while the tier is 'unknown',
 * respecting local rate limits and only while the page shows, and surfaces a recovery banner if unresolved after 8 seconds or on error.
 */
export function useAccountTier(): AccountTier {
  const accountTier = useSpotifyPlayerStore((s) => s.accountTier);
  const { isSuccess, data: sessionData } = useSpotifySession();
  const isAuthenticated = isSuccess && !!sessionData?.accessToken;

  const query = useSpotifyMe({
    enabled: isAuthenticated,
    refetchInterval: (q) => {
      const currentTier = useSpotifyPlayerStore.getState().accountTier;
      if (currentTier !== "unknown") return false;

      const error: any = q?.state?.error;
      if (error?.status === 401) return false;

      const lockRemaining = useSpotifyLockStore.getState().getRemainingSeconds();
      // Never faster than the local limiter allows
      return Math.max(retryWaitMs(error), lockRemaining * 1000);
    },
    refetchIntervalInBackground: false,
  });

  // A page that was hidden for longer than the wait asks at once when it comes back.
  const queryRef = useRef(query);
  useEffect(() => {
    queryRef.current = query;
  });
  useEffect(() => {
    if (accountTier !== "unknown" || !isAuthenticated) return;
    const catchUp = () => {
      const { errorUpdatedAt, dataUpdatedAt, isFetching, refetch } = queryRef.current;
      const error = queryRef.current.error as ProxyError;
      if (document.hidden || isFetching || error?.status === 401) return;
      if (useSpotifyLockStore.getState().getRemainingSeconds() > 0) return;
      if (Date.now() - Math.max(errorUpdatedAt, dataUpdatedAt) >= retryWaitMs(error)) void refetch();
    };
    document.addEventListener("visibilitychange", catchUp);
    return () => document.removeEventListener("visibilitychange", catchUp);
  }, [accountTier, isAuthenticated]);

  const bannerShownRef = useRef(false);
  const timeoutStartedRef = useRef(false);
  const timeoutIdRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (accountTier !== "unknown") {
      if (timeoutIdRef.current) {
        clearTimeout(timeoutIdRef.current);
        timeoutIdRef.current = null;
      }
      if (bannerShownRef.current) {
        notifyRecoveryError(null);
        bannerShownRef.current = false;
      }
      return;
    }

    if (query.isError) {
      const errorStatus = (query.error as any)?.status;
      if (errorStatus !== 401) {
        notifyRecoveryError(SPOTIFY_UNREACHABLE_MSG);
        bannerShownRef.current = true;
      }
      return;
    }

    if (isAuthenticated && !timeoutStartedRef.current) {
      timeoutStartedRef.current = true;
      timeoutIdRef.current = setTimeout(() => {
        const currentTier = useSpotifyPlayerStore.getState().accountTier;
        if (currentTier === "unknown") {
          notifyRecoveryError(SPOTIFY_UNREACHABLE_MSG);
          bannerShownRef.current = true;
        }
      }, 8000);
    }
  }, [accountTier, query.isError, query.error, isAuthenticated]);

  useEffect(() => {
    return () => {
      if (timeoutIdRef.current) {
        clearTimeout(timeoutIdRef.current);
      }
    };
  }, []);

  return accountTier;
}
