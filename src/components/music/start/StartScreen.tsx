/* eslint-disable @next/next/no-img-element */
"use client";

import React from "react";
import { ChevronLeftIcon } from "../icons";
import { HEADER_TITLE } from "../textConfig";
import { InstallLink } from "@/components/pwa/InstallLink";
import { haptic } from "@/lib/haptics";
import { StartRecord } from "./StartRecord";
import "./start.css";

/** If the browser is still here after this long, the login page did not open, and the button works again. */
const LEAVE_TIMEOUT_MS = 12_000;

/** Covers the whole player until the listener logs in, so the keyboard stays in it and Escape does not close it. */
function BlockingDialog({ labelledBy, children }: { labelledBy: string; children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null);

  // The box itself takes the focus: a screen reader reads the screen, and no button shows a focus ring.
  React.useEffect(() => ref.current?.focus({ preventScroll: true }), []);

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
      className="mw-start z-(--z-blocking) font-pixel"
    >
      {children}
    </div>
  );
}

/** True from the press until the browser leaves for Spotify, or until it is clear that it will not. */
function useLeaving(): [boolean, (leave: () => void) => void] {
  const [isLeaving, setIsLeaving] = React.useState(false);

  React.useEffect(() => {
    if (!isLeaving) return;
    const stay = () => setIsLeaving(false);
    const timer = window.setTimeout(stay, LEAVE_TIMEOUT_MS);
    // The browser's Back button can bring this page back as it was, with the record still turning.
    window.addEventListener("pageshow", stay);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", stay);
    };
  }, [isLeaving]);

  const leaveOnce = React.useCallback(
    (leave: () => void) => {
      if (isLeaving) return;
      setIsLeaving(true);
      haptic("success");
      leave();
    },
    [isLeaving]
  );

  return [isLeaving, leaveOnce];
}

const SCREENS = {
  start: {
    titleId: "connect-spotify-title",
    text: "Connect Spotify to play your own playlists and liked songs here.",
    button: "Connect Spotify",
    guest: "kitty",
  },
  expired: {
    titleId: "session-expired-title",
    text: "Your music is still playing! But the controls need a fresh login to keep working.",
    button: "Log in again",
    guest: "snoopy",
  },
} as const;

export interface StartScreenProps {
  /** "start": nobody is logged in. "expired": the login ran out while the music plays on. */
  screen: keyof typeof SCREENS;
  loginNote: string | null;
  /** Leaves the page for the Spotify login. */
  onLogin: () => void;
  onGoHome?: () => void;
  /** Only on `localhost`, where Spotify's login cannot work. */
  onResetSession?: () => void;
}

/**
 * The first screen: a record that waits for its listener. Connect puts the needle down and the record
 * plays while the browser opens Spotify.
 */
export function StartScreen({ screen, loginNote, onLogin, onGoHome, onResetSession }: StartScreenProps) {
  const { titleId, text, button, guest } = SCREENS[screen];
  const [isLeaving, leaveOnce] = useLeaving();

  return (
    <BlockingDialog labelledBy={titleId}>
      <div className="mw-start-page" data-screen={screen}>
        <div className="mw-start-brand">
          <img src="/images/hello-kitty-header.webp" alt="" width={350} height={253} />
          <span>{HEADER_TITLE}</span>
        </div>

        <div className="mw-start-copy">
          {screen === "start" ? (
            <h2 id={titleId} className="mw-start-title">
              Put a <br />
              <span className="mw-start-tape">record</span> on.
            </h2>
          ) : (
            <h2 id={titleId} className="mw-start-title mw-start-title-expired">SESSION EXPIRED</h2>
          )}
          <p className="mw-start-text">{text}</p>
          {loginNote && (
            <p role="status" className="mw-start-note">
              {loginNote}
            </p>
          )}
        </div>

        <div className="mw-start-deck">
          <button
            type="button"
            className="mw-start-button"
            aria-disabled={isLeaving || undefined}
            onClick={() => leaveOnce(onLogin)}
          >
            <span className="mw-start-button-face">
              <span key={String(isLeaving)} className={isLeaving ? "mw-start-button-swap" : undefined}>
                {isLeaving ? "Opening Spotify…" : button}
              </span>
            </span>
          </button>
          <span aria-live="polite" className="sr-only">{isLeaving ? "Opening Spotify" : ""}</span>

          <InstallLink />
          {onGoHome && (
            <button type="button" onClick={onGoHome} className="mw-start-quiet">
              <ChevronLeftIcon size={12} />
              <span>Back to World Select</span>
            </button>
          )}
          {onResetSession && (
            <button type="button" onClick={onResetSession} className="mw-start-quiet">
              Reset local session
            </button>
          )}
        </div>

        {/* Last in the page order: the keyboard reaches the login before the toy. */}
        <div className="mw-start-stage">
          <StartRecord isPlaying={isLeaving} guest={guest} />
        </div>
      </div>
    </BlockingDialog>
  );
}
