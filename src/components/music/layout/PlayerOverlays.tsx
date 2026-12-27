"use client";

import React from "react";
import { WarningIcon, CloseIcon } from "../icons";
import { redirectToSpotifyAuth, logoutSpotify } from "@/lib/spotifyAuth";
import { SpotifyRestingBanner } from "../SpotifyRestingBanner";
import { FreeTierNotice } from "../FreeTierNotice";
import { StartScreen } from "../start/StartScreen";
import { InstallGuideSheet } from "@/components/pwa/InstallGuideSheet";
import { WidgetGuideSheet } from "@/components/pwa/WidgetGuideSheet";
import { useWidgetStepsFromAddress } from "@/components/pwa/widgetSetup";
import { sfx } from "@/lib/audio";
import { useIsChromeHidden, useIsChromeInert } from "@/context/OverlayStackContext";
import { useIsBelowBreakpoint } from "@/hooks/useIsBelowBreakpoint";
import { useMobileBottomOffset } from "@/hooks/useMobileBottomBarHeight";

/** On phones the playback error banner hides itself after this long (Vipin, 21 Dec). */
const PHONE_ERROR_BANNER_MS = 6000;

const LOGIN_NOTES: Record<string, string> = {
  cancelled: "You cancelled the Spotify login. Connect whenever you're ready.",
  error: "The Spotify login didn't work. Please try again.",
};

/** What to say after a login that did not finish. The callback route puts the outcome in the address. */
function useLoginNote(): string | null {
  const [note, setNote] = React.useState<string | null>(null);

  React.useEffect(() => {
    const url = new URL(window.location.href);
    const outcomeNote = LOGIN_NOTES[url.searchParams.get("spotify_auth") ?? ""];
    if (!outcomeNote) return;
    setNote(outcomeNote);
    // Without this, the note would come back after every refresh.
    url.searchParams.delete("spotify_auth");
    window.history.replaceState(window.history.state, "", url.toString());
  }, []);

  return note;
}

export interface PlayerOverlaysProps {
  isReconnecting: boolean;
  recoveryError: string | null;
  onDismissRecoveryError: () => void;
  isSessionExpired: boolean;
  isSessionPending?: boolean;
  token: string | null;
  onReLogin?: () => void;
  onConnect?: () => void;
  onResetSession?: () => void;
  onGoHome?: () => void;
}

export const PlayerOverlays = React.memo(function PlayerOverlays({
  isReconnecting,
  recoveryError,
  onDismissRecoveryError,
  isSessionExpired,
  isSessionPending = false,
  token,
  onReLogin = redirectToSpotifyAuth,
  onConnect = redirectToSpotifyAuth,
  onResetSession = logoutSpotify,
  onGoHome,
}: PlayerOverlaysProps) {
  const isChromeInert = useIsChromeInert();
  const isChromeHidden = useIsChromeHidden();
  const isPhone = useIsBelowBreakpoint("lg");
  const bottomOffset = useMobileBottomOffset();
  const dismissRef = React.useRef(onDismissRecoveryError);
  React.useEffect(() => {
    dismissRef.current = onDismissRecoveryError;
  }, [onDismissRecoveryError]);

  // Phones: the error hides itself after 6s. The clock runs only while the banner can be seen, so an
  // error that comes up under Now Playing or a sheet still shows for 6s once that closes.
  const errorShowing = Boolean(recoveryError) && !isReconnecting;
  React.useEffect(() => {
    if (!isPhone || !errorShowing || isChromeHidden || isChromeInert) return;
    const id = window.setTimeout(() => dismissRef.current(), PHONE_ERROR_BANNER_MS);
    return () => window.clearTimeout(id);
  }, [isPhone, errorShowing, recoveryError, isChromeHidden, isChromeInert]);
  const loginNote = useLoginNote();
  useWidgetStepsFromAddress(Boolean(token) && !isSessionExpired);
  const [isLocalhost, setIsLocalhost] = React.useState(false);

  React.useEffect(() => {
    setIsLocalhost(window.location.hostname === 'localhost');
  }, []);

  const handleGoHome = React.useCallback(() => {
    try {
      sfx.select();
    } catch {
      // ignore audio errors if any
    }
    onGoHome?.();
  }, [onGoHome]);

  return (
    <>
      <SpotifyRestingBanner />
      <FreeTierNotice isInert={isChromeInert} isHidden={isChromeHidden} />

      {/* Inline Reconnecting Notice / Recovery Error Banner */}
      {(isReconnecting || recoveryError) && (
        <div
          inert={isChromeInert ? true : undefined}
          aria-hidden={isChromeHidden ? true : undefined}
          style={{ "--mobile-bottom-offset": bottomOffset } as React.CSSProperties}
          className="fixed bottom-[calc(var(--mobile-bottom-offset,140px)+0.5rem)] lg:absolute lg:bottom-auto lg:top-[calc(4rem+env(safe-area-inset-top))] left-1/2 -translate-x-1/2 w-max max-w-[calc(100vw-2rem)] z-(--z-banner) flex items-center justify-center pointer-events-none transition-all duration-300"
        >
          {isReconnecting && (
            <div className="pointer-events-auto bg-[#1DB954] text-white px-4 py-2 rounded-full font-pixel text-caption flex items-center gap-2 shadow-[0_4px_12px_rgba(29,185,84,0.4)] border border-white/20 animate-pulse">
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Reconnecting to Spotify…</span>
            </div>
          )}
          {recoveryError && !isReconnecting && (
            <div className="pointer-events-auto bg-[#E11D48] text-white px-4 py-2 rounded-full font-pixel text-caption flex items-center gap-2 shadow-[0_4px_12px_rgba(225,29,72,0.4)] border border-white/20">
              <WarningIcon size={14} className="shrink-0 text-white" />
              <span>{recoveryError}</span>
              <button
                onClick={onDismissRecoveryError}
                className="kitty-interactive-btn ml-2 hover:opacity-75 font-bold w-6 h-6 min-w-[24px] min-h-[24px] flex items-center justify-center text-white rounded-full"
                aria-label="Dismiss error notice"
              >
                <CloseIcon size={12} />
              </button>
            </div>
          )}
        </div>
      )}

      {(isSessionExpired || (!token && !isSessionPending)) && (
        <StartScreen
          key={isSessionExpired ? "expired" : "start"}
          screen={isSessionExpired ? "expired" : "start"}
          loginNote={loginNote}
          onLogin={isSessionExpired ? onReLogin : onConnect}
          onGoHome={onGoHome ? handleGoHome : undefined}
          onResetSession={isLocalhost && !isSessionExpired ? onResetSession : undefined}
        />
      )}
      <InstallGuideSheet />
      <WidgetGuideSheet />
    </>
  );
});
