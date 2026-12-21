/* eslint-disable @typescript-eslint/no-explicit-any, @next/next/no-img-element */
"use client";

import React, { useEffect, useRef, useState } from "react";
import { logoutSpotify } from "@/lib/spotifyAuth";
import { usePlaylists } from "@/hooks/useSpotify";
import { PlaylistCover } from "../PlaylistCover";
import { formatCount } from "@/lib/plural";
import { MusicNavTab } from "./PlayerSidebar";
import { ResponsiveSheet, preloadResponsiveSheet } from "@/components/ui/ResponsiveSheet";
import { useReportMobileBottomBarHeight } from "@/hooks/useMobileBottomBarHeight";
import { useIsChromeHidden, useIsChromeInert } from "@/context/OverlayStackContext";
import { useDelegatedTapRecovery } from "@/lib/motion/tapRecovery";

export interface MobileBottomNavProps {
  activeTab: string;
  onNavigate: (tab: any) => void;
  onOpenPlaylist: (id: string) => void;
  onCreatePlaylist: () => void;
  onLogout?: () => void;
  isInert?: boolean;
}

const PRIMARY_TABS: { id: MusicNavTab; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "playlists", label: "Playlists" },
  { id: "mix", label: "Mix" },
  { id: "memories", label: "Memories" },
];

const MORE_TABS: { id: MusicNavTab | "recent"; label: string; subtitle: string; icon: string }[] = [
  { id: "vibes", label: "Vibes", subtitle: "Genres & moods", icon: "/icons/nav/vibes.png" },
  { id: "library", label: "Library", subtitle: "Liked songs", icon: "/icons/nav/library.png" },
  { id: "frequencies", label: "Frequencies", subtitle: "Top stats", icon: "/icons/nav/frequencies.png" },
  { id: "recent", label: "Recent Plays", subtitle: "History", icon: "/icons/nav/home.png" },
];

export const MobileBottomNav = React.memo(function MobileBottomNav({
  activeTab,
  onNavigate,
  onOpenPlaylist,
  onCreatePlaylist,
  onLogout = logoutSpotify,
  isInert = false,
}: MobileBottomNavProps) {
  const isChromeInert = useIsChromeInert();
  const isChromeHidden = useIsChromeHidden();
  const resolvedInert = isInert || isChromeInert;
  const resolvedHidden = isInert || isChromeHidden;
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  // The height of this bar when More opened: the sheet ends above it, so the close mark stays in view (PR-23).
  const [moreSheetInset, setMoreSheetInset] = useState(0);
  const navRef = useRef<HTMLElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const suppressReturnFocusRef = useRef(false);
  const { data: playlists = [] } = usePlaylists({ enabled: true });

  useReportMobileBottomBarHeight("bottomNav", navRef, true);

  const { consumeClick } = useDelegatedTapRecovery<MusicNavTab>({
    containerRef: navRef,
    getKey: (target) => {
      const btn = target?.closest<HTMLButtonElement>("button[data-nav-tab]");
      const tabId = btn?.dataset.navTab as MusicNavTab | undefined;
      return btn && tabId ? { key: tabId, element: btn } : null;
    },
    onRecover: (tabId) => {
      setIsMoreOpen(false);
      onNavigate(tabId);
    },
  });

  const isMoreActive = ["vibes", "library", "frequencies", "recent"].includes(activeTab);
  const highlightedKey = isMoreOpen || isMoreActive
    ? "more"
    : PRIMARY_TABS.some((t) => t.id === activeTab)
      ? activeTab
      : null;

  const highlightedIndex =
    highlightedKey === "more"
      ? PRIMARY_TABS.length
      : PRIMARY_TABS.findIndex((t) => t.id === highlightedKey);
  const lastPillIndexRef = useRef(0);
  if (highlightedIndex >= 0) {
    lastPillIndexRef.current = highlightedIndex;
  }
  const pillIndex = highlightedIndex >= 0 ? highlightedIndex : lastPillIndexRef.current;
  const isPillVisible = highlightedIndex >= 0;

  return (
    <>
      <ResponsiveSheet
        open={isMoreOpen}
        onOpenChange={(nextOpen) => {
          if (nextOpen) {
            suppressReturnFocusRef.current = false;
          }
          setIsMoreOpen(nextOpen);
        }}
        breakpoint="lg"
        zToken="overlay"
        bottomInsetPx={moreSheetInset}
        title="Explore & Library"
        closeButtonAriaLabel="Close menu"
        finalFocus={() => {
          if (suppressReturnFocusRef.current) {
            suppressReturnFocusRef.current = false;
            return false;
          }
          return moreButtonRef.current;
        }}
        backdropClassName="lg:hidden bg-black/45 backdrop-blur-xs"
        popupClassName="lg:hidden max-h-[82dvh] rounded-t-3xl border-t-2 border-x-2 border-b-0 border-[var(--color-muted)] bg-[var(--color-bg)] shadow-[0_-12px_36px_rgba(32,35,63,0.2)]"
        headerClassName="pt-2.5 pb-2 px-4 border-b border-[var(--color-muted)]/40 bg-white/75"
        titleClassName="font-pixel text-title font-bold text-[var(--color-dark)]"
        bodyClassName="p-4 flex flex-col gap-5"
      >
        {/* Secondary Sections. The tiles take their transition from .mw-card (lift, shadow and colors):
            a transition-colors utility here would replace it, and the lift would jump. */}
        <div className="grid grid-cols-2 gap-2.5">
          {MORE_TABS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setIsMoreOpen(false);
                }}
                className={`mw-card flex items-center gap-2.5 p-2.5 rounded-2xl text-left min-h-[60px] ${
                  isActive
                    ? "bg-[var(--color-light)] border-[var(--color-vibrant)]"
                    : "bg-white/90"
                }`}
              >
                <img
                  src={item.icon}
                  alt=""
                  width={32}
                  height={32}
                  loading="lazy"
                  decoding="async"
                  className="w-8 h-8 object-contain shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-pixel text-meta font-semibold text-[var(--color-dark)] leading-tight">
                    {item.label}
                  </div>
                  <div className="font-pixel text-[11px] text-[var(--color-text-muted)] leading-tight mt-0.5">
                    {item.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Your Playlists Quick Picker */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-1">
            <span className="font-pixel text-caption font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              Your Playlists
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                suppressReturnFocusRef.current = true;
                setIsMoreOpen(false);
                onCreatePlaylist();
              }}
              className="mw-card flex items-center gap-2.5 p-2.5 rounded-2xl text-left min-h-[60px] bg-white/90"
            >
              <div className="w-9 h-9 rounded-[var(--radius-thumb)] bg-[var(--color-light)] border border-[var(--color-muted)] flex items-center justify-center shrink-0 text-[var(--color-dark)]">
                <span aria-hidden="true" className="text-lg font-bold leading-none">+</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-pixel text-meta font-semibold text-[var(--color-dark)] leading-tight">
                  New Playlist
                </div>
                <div className="font-pixel text-[11px] text-[var(--color-text-muted)] leading-tight mt-0.5">
                  Create a new mix
                </div>
              </div>
            </button>

            {playlists.slice(0, 10).map((p: any, idx: number) => {
              const songCount =
                p.items?.total ??
                p.tracks?.total ??
                p.total_tracks ??
                (Array.isArray(p.items)
                  ? p.items.length
                  : Array.isArray(p.tracks?.items)
                  ? p.tracks.items.length
                  : Array.isArray(p.tracks)
                  ? p.tracks.length
                  : 0);

              return (
                <button
                  key={`${p.id || "playlist"}-${idx}`}
                  type="button"
                  data-testid="more-playlist-tile"
                  onClick={() => {
                    onOpenPlaylist(p.id);
                    setIsMoreOpen(false);
                  }}
                  className="mw-card flex items-center gap-2.5 p-2.5 rounded-2xl text-left min-h-[60px] bg-white/90"
                >
                  <div className="w-[52px] h-[52px] rounded-[var(--radius-thumb)] overflow-hidden shrink-0 border border-[var(--color-muted)]/30">
                    <PlaylistCover images={p.images} playlistId={p.id} size={52} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-pixel text-meta font-semibold text-[var(--color-dark)] leading-tight truncate">
                      {p.name}
                    </div>
                    <div className="font-pixel text-[11px] text-[var(--color-text-muted)] leading-tight mt-0.5">
                      {formatCount(songCount, "song")}
                    </div>
                  </div>
                </button>
              );
            })}
            {playlists.length === 0 && (
              <div className="py-4 text-center font-pixel text-caption text-[var(--color-text-muted)]">
                No playlists loaded yet
              </div>
            )}
          </div>
        </div>

        {/* Logout */}
        <button
          type="button"
          onClick={() => {
            setIsMoreOpen(false);
            onLogout();
          }}
          className="mw-btn w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl border-2 border-[var(--color-vibrant)] text-[var(--color-vibrant)] font-pixel text-body font-bold hover:bg-[var(--color-vibrant)] hover:text-[var(--on-vibrant)]"
        >
          Logout
        </button>
      </ResponsiveSheet>

      {/* Bottom Tab Bar */}
      <nav
        ref={navRef}
        aria-label="Mobile Navigation"
        inert={resolvedInert ? true : undefined}
        aria-hidden={resolvedHidden ? true : undefined}
        className="lg:hidden shrink-0 border-t-2 border-[var(--color-muted)] bg-[var(--color-bg)]/95 backdrop-blur-md px-1.5 pt-1 pb-[max(0.375rem,env(safe-area-inset-bottom))] z-(--z-chrome)"
      >
        <div className="relative grid grid-cols-5 gap-1">
          <span
            aria-hidden="true"
            data-testid="mobile-nav-pill"
            className="mw-nav-pill absolute top-0 bottom-0 left-0 rounded-xl bg-[var(--color-light)] pointer-events-none"
            style={{
              width: "calc((100% - 1rem) / 5)",
              transform: `translateX(calc(${pillIndex} * (100% + 0.25rem)))`,
              opacity: isPillVisible ? 1 : 0,
            }}
          />
          {PRIMARY_TABS.map((item) => {
            const isActive = highlightedKey === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-nav-tab={item.id}
                onClick={() => {
                  if (!consumeClick(item.id)) return;
                  setIsMoreOpen(false);
                  onNavigate(item.id);
                }}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] py-1 px-1 rounded-xl font-pixel transition-[color,background-color,scale] scale-100 active:scale-[0.96] ${
                  isActive
                    ? "text-[var(--color-dark)] font-semibold"
                    : "text-[var(--color-dark)] hover:bg-[var(--color-light)]/60 active:bg-[var(--color-light)]/60"
                }`}
              >
                <img
                  src={`/icons/nav/${item.id}.png`}
                  width={26}
                  height={26}
                  alt=""
                  className={`relative z-10 w-[26px] h-[26px] object-contain transition-transform ${
                    isActive ? "scale-110" : "opacity-85"
                  }`}
                />
                <span className="relative z-10 text-[11px] leading-tight truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}

          <button
            ref={moreButtonRef}
            type="button"
            onPointerDown={() => {
              void preloadResponsiveSheet();
            }}
            onClick={() => {
              setMoreSheetInset(Math.round(navRef.current?.getBoundingClientRect().height ?? 0));
              setIsMoreOpen(true);
            }}
            aria-expanded={isMoreOpen}
            aria-haspopup="dialog"
            className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] py-1 px-1 rounded-xl font-pixel transition-[color,background-color,scale] scale-100 active:scale-[0.96] ${
              highlightedKey === "more"
                ? "text-[var(--color-dark)] font-semibold"
                : "text-[var(--color-dark)] hover:bg-[var(--color-light)]/60 active:bg-[var(--color-light)]/60"
            }`}
          >
            {/* The dots turn into a close mark while the sheet is open. The state drives it, not the tap,
                so it turns back after a swipe, a tap outside, Escape or Back. */}
            <span
              data-testid="more-icon"
              data-state={isMoreOpen ? "close" : "dots"}
              className="mw-more-icon relative z-10 w-[26px] h-[26px] flex items-center justify-center gap-0.5"
              aria-hidden="true"
            >
              <span className="mw-more-dot mw-more-dot-a w-1.5 h-1.5 rounded-full bg-current" />
              <span className="mw-more-dot mw-more-dot-b w-1.5 h-1.5 rounded-full bg-current" />
              <span className="mw-more-dot mw-more-dot-c w-1.5 h-1.5 rounded-full bg-current" />
              <span className="mw-more-stroke mw-more-stroke-a" />
              <span className="mw-more-stroke mw-more-stroke-b" />
            </span>
            <span className="relative z-10 text-[11px] leading-tight">{isMoreOpen ? "Close" : "More"}</span>
          </button>
        </div>
      </nav>
    </>
  );
});

MobileBottomNav.displayName = "MobileBottomNav";
