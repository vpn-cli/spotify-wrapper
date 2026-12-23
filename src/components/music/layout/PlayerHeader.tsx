"use client";

import React from "react";
import { ChevronLeftIcon, SearchIcon, CloseIcon, MusicNoteIcon } from "../icons";
import { InstallAppButton } from "./InstallAppButton";
import { useMusicView } from "../hooks/useMusicView";
import { StickerIcon } from "../StickerIcon";
import { HEADER_TITLE } from "../textConfig";
import { useIsChromeHidden, useIsChromeInert } from "@/context/OverlayStackContext";
import { useIsBelowBreakpoint } from "@/hooks/useIsBelowBreakpoint";
import "./frame-motion.css";

export interface PlayerHeaderProps {
  onGoHome?: () => void;
  /** Phones: a tap on the Hello Kitty sticker goes to the Home tab (PR-39). */
  onGoToHomeTab?: () => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onClearSearch: () => void;
  isInert?: boolean;
}

export const PlayerHeader = React.memo(function PlayerHeader({
  onGoHome,
  onGoToHomeTab,
  searchQuery,
  onSearchChange,
  onClearSearch,
  isInert = false,
}: PlayerHeaderProps) {
  const { switchToWidget } = useMusicView();
  const isChromeInert = useIsChromeInert();
  const isChromeHidden = useIsChromeHidden();
  const isMobile = useIsBelowBreakpoint("lg");
  const resolvedInert = isInert || isChromeInert;
  const resolvedHidden = isInert || isChromeHidden;
  const [isStandalone, setIsStandalone] = React.useState(false);
  // 0 = at rest. Each tap adds 1; odd and even taps use two animation names, so a repeat tap starts again.
  const [kittyTaps, setKittyTaps] = React.useState(0);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const query = window.matchMedia("(display-mode: standalone), (display-mode: window-controls-overlay)");
    const check = () => {
      setIsStandalone(
        query.matches || (window.navigator as unknown as { standalone?: boolean }).standalone === true
      );
    };
    check();
    query.addEventListener("change", check);
    return () => query.removeEventListener("change", check);
  }, []);
  return (
    <div
      inert={resolvedInert ? true : undefined}
      aria-hidden={resolvedHidden ? true : undefined}
      className="mw-player-header relative z-(--z-chrome) flex h-[calc(3.5rem+env(safe-area-inset-top))] border-b-2 border-[var(--color-muted)] items-center px-3 sm:px-4 gap-2 sm:gap-3 justify-between shrink-0 bg-[var(--color-bg)]/95 backdrop-blur pt-[env(safe-area-inset-top)]"
    >
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">


        {onGoHome && (
          <button
            onClick={onGoHome}
            className="mw-btn kitty-pill-bounce group px-2.5 sm:px-3 py-1 min-h-[44px] sm:min-h-[28px] bg-white/50 hover:bg-[var(--color-light)] border border-[var(--color-muted)] rounded-full flex items-center gap-1.5"
            aria-label="Return to Home World"
            title="Return to Home World"
          >
            <ChevronLeftIcon size={12} className="text-[var(--color-dark)] group-hover:-translate-x-0.5 transition-transform" />
            <span className="font-pixel text-caption text-[var(--color-dark)] font-bold tracking-wider uppercase group-hover:text-[var(--color-vibrant)] transition-colors hidden sm:inline">
              Home World
            </span>
          </button>
        )}

        {isMobile && onGoToHomeTab ? (
          <button
            type="button"
            onClick={() => {
              // The navigation starts at once; the scale never delays it.
              onGoToHomeTab();
              setKittyTaps((taps) => taps + 1);
            }}
            aria-label="Go to Home"
            // 44px target around the 30px sticker (StickerIcon sets 30px inline). The -7px margin keeps
            // the layout box at 30px, so the header looks the same as before the button.
            className="-m-[7px] w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-[var(--color-dark)] focus-visible:-outline-offset-4"
          >
            <span
              className={`block ${kittyTaps === 0 ? "" : kittyTaps % 2 === 1 ? "mw-kitty-tap-a" : "mw-kitty-tap-b"}`}
              onAnimationEnd={() => setKittyTaps(0)}
            >
              <StickerIcon name="header" size={30} className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0" />
            </span>
          </button>
        ) : (
          <span className="mw-frame-sticker shrink-0">
            <StickerIcon name="header" size={30} className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0" />
          </span>
        )}
        <span className="font-pixel text-body font-bold text-[var(--color-dark)] hidden xl:inline-block">{HEADER_TITLE}</span>
      </div>
      <div className="mw-search flex-1 min-w-0 max-w-md sm:mx-2 relative">
        <span aria-hidden="true" className="mw-search-halo" />
        <input
          id="global-search"
          name="global-search"
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={isMobile ? "Search" : "Search songs, artists..."}
          aria-label="Search songs, artists, playlists"
          aria-keyshortcuts="Control+K Meta+K"
          title={isMobile ? undefined : "Search (Ctrl+K)"}
          className="relative w-full bg-white/95 border-2 border-[var(--color-muted)] rounded-full pl-9 pr-10 py-2 font-pixel text-base sm:text-body pointer-coarse:text-base text-[var(--color-dark)] placeholder:text-[var(--color-dark)]/75 focus:outline-none focus:border-[var(--color-vibrant)] focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)]/20 transition-colors"
        />
        <span aria-hidden="true" className="mw-search-icon absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none">
          <SearchIcon size={15} />
        </span>
        {searchQuery && (
          <button
            onClick={onClearSearch}
            className="mw-btn mw-search-clear absolute right-1 top-1/2 -translate-y-1/2 text-[var(--color-dark)] hover:text-[var(--color-dark)] w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full"
            aria-label="Clear search"
            title="Clear search"
          >
            <CloseIcon size={13} />
          </button>
        )}
      </div>
      <div className="flex items-center gap-2 sm:gap-4 text-[var(--color-dark)] font-bold text-title shrink-0">
        {isStandalone && (
          <button
            onClick={switchToWidget}
            className="mw-btn kitty-pill-bounce px-2.5 py-1 min-h-[44px] sm:min-h-[28px] bg-white/50 hover:bg-[var(--color-light)] border border-[var(--color-muted)] rounded-full flex items-center gap-1.5 font-pixel text-caption text-[var(--color-dark)] font-bold tracking-wider uppercase group cursor-pointer"
            title="Switch to compact widget view"
            aria-label="Switch to compact widget view"
          >
            <span className="group-hover:text-[var(--color-vibrant)] transition-colors">Widget</span>
          </button>
        )}
        <InstallAppButton />
        <div className="hidden lg:flex px-3 py-1 bg-white/50 border border-[var(--color-muted)] rounded-full items-center gap-1.5 mr-2">
          <span className="font-pixel text-caption text-[var(--color-dark)] font-bold tracking-wider uppercase">Music World</span>
          <MusicNoteIcon size={12} className="text-[var(--color-vibrant)]" />
        </div>

      </div>
    </div>
  );
});
