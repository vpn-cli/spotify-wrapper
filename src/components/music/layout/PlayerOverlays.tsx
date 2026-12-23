"use client";

import React from "react";
import { WarningIcon, CloseIcon, ChevronLeftIcon, KeyIcon } from "../icons";
import { redirectToSpotifyAuth, logoutSpotify } from "@/lib/spotifyAuth";
import { HEADER_TITLE } from "../textConfig";
import { SpotifyRestingBanner } from "../SpotifyRestingBanner";
import { FreeTierNotice } from "../FreeTierNotice";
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

function LoginNote({ children }: { children: string }) {
  return (
    <p
      role="status"
      className="w-full rounded-2xl border border-[var(--color-muted)] bg-[var(--color-light)] px-3 py-2 font-pixel text-caption text-[var(--color-dark)] leading-relaxed text-balance"
    >
      {children}
    </p>
  );
}

/** Covers the whole player until the listener logs in, so the keyboard stays in it and Escape does not close it. */
function BlockingDialog({ labelledBy, children }: { labelledBy: string; children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null);

  // The box itself takes the focus: a screen reader reads the card, and no button shows a focus ring.
  React.useEffect(() => ref.current?.focus(), []);

  const keepFocusInside = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab" || !ref.current) return;
    const buttons = ref.current.querySelectorAll<HTMLElement>("button:not(:disabled)");
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    const from = document.activeElement;
    if (e.shiftKey ? from === first || from === ref.current : from === last) {
      e.preventDefault();
      (e.shiftKey ? last : first)?.focus();
    }
  };

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      tabIndex={-1}
      onKeyDown={keepFocusInside}
      className="absolute inset-0 z-(--z-blocking) flex items-center justify-center bg-[var(--color-bg)]/75 backdrop-blur-sm px-4 outline-none"
    >
      {children}
    </div>
  );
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

      {isSessionExpired && (
        <BlockingDialog labelledBy="session-expired-title">
          {onGoHome && (
            <div className="absolute top-4 left-4 z-10">
              <button
                onClick={handleGoHome}
                className="kitty-pill-bounce group px-3.5 py-1.5 bg-white/90 hover:bg-white border-2 border-[var(--color-muted)] rounded-full flex items-center gap-1.5 shadow-sm hover:shadow transition-all cursor-pointer"
                aria-label="Return to World Selection"
                title="Return to World Selection"
              >
                <ChevronLeftIcon size={12} className="text-[var(--color-dark)] group-hover:-translate-x-0.5 transition-transform" />
                <span className="font-pixel text-caption text-[var(--color-dark)] font-bold uppercase tracking-wider group-hover:text-[var(--color-vibrant)] transition-colors">
                  World Select
                </span>
              </button>
            </div>
          )}

          <div className="bg-white/95 rounded-3xl border-2 border-[var(--color-muted)] shadow-[0_18px_45px_var(--color-muted)] shadow-opacity-20 p-8 flex flex-col items-center gap-4 max-w-sm text-center w-full">
            <div className="animate-bounce text-[var(--color-vibrant)]"><KeyIcon size={36} /></div>
            <h3 id="session-expired-title" className="font-pixel text-title font-bold text-[var(--color-dark)] leading-snug">SESSION EXPIRED</h3>
            <p className="font-pixel text-caption text-[var(--color-dark)] leading-relaxed">
              Your music is still playing! But the controls need a fresh login to keep working.
            </p>
            {loginNote && <LoginNote>{loginNote}</LoginNote>}
            <button
              onClick={onReLogin}
              className="w-full mt-2 bg-[var(--color-vibrant)] hover:bg-[var(--color-vibrant)] text-[var(--on-vibrant)] font-pixel text-title font-bold py-3 px-6 rounded-full shadow-[0_8px_22px_var(--color-vibrant)] hover:scale-105 active:scale-95 transition-all cursor-pointer"
            >
              RE-LOGIN TO SPOTIFY
            </button>
            {onGoHome && (
              <button
                onClick={handleGoHome}
                className="kitty-pill-bounce w-full bg-white hover:bg-[var(--color-light)] text-[var(--color-dark)] border-2 border-[var(--color-muted)] font-pixel text-caption font-bold py-2.5 px-4 rounded-full transition-all flex items-center justify-center gap-1.5 cursor-pointer hover:border-[var(--color-vibrant)]"
              >
                <ChevronLeftIcon size={12} className="text-[var(--color-dark)]" />
                <span>Back to World Select</span>
              </button>
            )}
          </div>
        </BlockingDialog>
      )}

      {!token && !isSessionExpired && !isSessionPending && (
        <BlockingDialog labelledBy="connect-spotify-title">
          {onGoHome && (
            <div className="absolute top-4 left-4 z-10">
              <button
                onClick={handleGoHome}
                className="kitty-pill-bounce group px-3.5 py-1.5 bg-white/90 hover:bg-white border-2 border-[var(--color-muted)] rounded-full flex items-center gap-1.5 shadow-sm hover:shadow transition-all cursor-pointer"
                aria-label="Return to World Selection"
                title="Return to World Selection"
              >
                <ChevronLeftIcon size={12} className="text-[var(--color-dark)] group-hover:-translate-x-0.5 transition-transform" />
                <span className="font-pixel text-caption text-[var(--color-dark)] font-bold uppercase tracking-wider group-hover:text-[var(--color-vibrant)] transition-colors">
                  World Select
                </span>
              </button>
            </div>
          )}

          <div className="bg-white/95 rounded-3xl border-2 border-[var(--color-muted)] shadow-[0_18px_45px_var(--color-muted)] shadow-opacity-20 p-8 flex flex-col items-center gap-4 max-w-sm text-center w-full">
            <img src="/hampter/hello_kitty_pin.png" alt="" className="w-16 h-16 object-contain" />
            <h3 id="connect-spotify-title" className="font-pixel text-heading font-bold text-[var(--color-dark)] leading-snug">{HEADER_TITLE}</h3>
            <p className="font-pixel text-body text-[var(--color-dark)] leading-relaxed font-medium">
              Connect Spotify to load your playlists, queue, and soundscape controls.
            </p>
            {loginNote && <LoginNote>{loginNote}</LoginNote>}
            <button
              onClick={onConnect}
              className="w-full mt-2 bg-[var(--color-vibrant)] hover:bg-[var(--color-vibrant)] text-[var(--on-vibrant)] font-pixel text-title font-bold py-3 px-6 rounded-full shadow-[0_8px_22px_var(--color-vibrant)] hover:scale-105 active:scale-95 transition-all cursor-pointer"
            >
              Connect Spotify
            </button>
            {onGoHome && (
              <button
                onClick={handleGoHome}
                className="kitty-pill-bounce w-full bg-white/80 hover:bg-white text-[var(--color-dark)] border-2 border-[var(--color-muted)] font-pixel text-caption font-bold py-2.5 px-4 rounded-full transition-all flex items-center justify-center gap-1.5 cursor-pointer hover:border-[var(--color-vibrant)]"
              >
                <ChevronLeftIcon size={12} className="text-[var(--color-dark)]" />
                <span>Back to World Select</span>
              </button>
            )}
            {isLocalhost && (
              <button
                onClick={onResetSession}
                className="font-pixel text-caption text-[var(--color-dark)] hover:text-[var(--color-dark)] font-medium cursor-pointer"
              >
                Reset local session
              </button>
            )}
          </div>
        </BlockingDialog>
      )}
    </>
  );
});
