/* eslint-disable @typescript-eslint/no-explicit-any, @next/next/no-img-element */
"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { logoutSpotify } from "@/lib/spotifyAuth";
import { usePlaylists } from "@/hooks/useSpotify";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { spring } from "@/lib/motion/presets";
import { MediaRow } from "../MediaRow";
import { PlaylistCover } from "../PlaylistCover";
import { PlusIcon, ChevronRightIcon } from "../icons";
import { MusicNavTab } from "./PlayerSidebar";
import { ResponsiveSheet, preloadResponsiveSheet } from "@/components/ui/ResponsiveSheet";
import { useReportMobileBottomBarHeight } from "@/hooks/useMobileBottomBarHeight";
import { useIsChromeHidden, useIsChromeInert } from "@/context/OverlayStackContext";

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
  const navIndicatorId = `mobile-nav-pill-${useId()}`;
  const prefersReducedMotion = usePrefersReducedMotion();
  const navRef = useRef<HTMLElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const suppressReturnFocusRef = useRef(false);
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;
  const pendingTapRef = useRef<{
    id: MusicNavTab;
    rect: DOMRect;
    handled: boolean;
    timerId: number | null;
  } | null>(null);
  const lastRecoveredTapRef = useRef<{ id: MusicNavTab; ts: number } | null>(null);
  const { data: playlists = [] } = usePlaylists({ enabled: true });

  useReportMobileBottomBarHeight("bottomNav", navRef, true);

  // React 19 disables delegated events (_enabled = false) while waiting for an async
  // document.startViewTransition() update callback, and WebKit can also retarget clicks
  // during ::view-transition setup. Recover unhandled primary-tab taps if React misses them.
  useEffect(() => {
    const navEl = navRef.current;
    if (!navEl) return;

    const clearPendingTap = () => {
      if (pendingTapRef.current?.timerId != null) {
        window.clearTimeout(pendingTapRef.current.timerId);
      }
      pendingTapRef.current = null;
    };

    const flushUnhandledTap = () => {
      const pending = pendingTapRef.current;
      if (!pending || pending.handled) {
        clearPendingTap();
        return;
      }
      pending.handled = true;
      const tabId = pending.id;
      clearPendingTap();
      lastRecoveredTapRef.current = { id: tabId, ts: performance.now() };
      setIsMoreOpen(false);
      onNavigateRef.current(tabId);
    };

    const handleNavPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const target = event.target as HTMLElement | null;
      const btn = target?.closest<HTMLButtonElement>("button[data-nav-tab]");
      const tabId = btn?.dataset.navTab as MusicNavTab | undefined;
      if (!btn || !tabId) return;
      lastRecoveredTapRef.current = null;
      clearPendingTap();
      pendingTapRef.current = {
        id: tabId,
        rect: btn.getBoundingClientRect(),
        handled: false,
        timerId: null,
      };
    };

    const handlePointerUp = (event: PointerEvent) => {
      const pending = pendingTapRef.current;
      if (!pending || pending.handled) return;
      const { left, right, top, bottom } = pending.rect;
      const insideButton =
        event.clientX >= left &&
        event.clientX <= right &&
        event.clientY >= top &&
        event.clientY <= bottom;
      if (!insideButton) {
        clearPendingTap();
        return;
      }
      if (pending.timerId != null) {
        window.clearTimeout(pending.timerId);
      }
      pending.timerId = window.setTimeout(flushUnhandledTap, 50);
    };

    const handleDocClick = () => {
      const pending = pendingTapRef.current;
      if (!pending) return;
      if (pending.handled) {
        clearPendingTap();
        return;
      }
      flushUnhandledTap();
    };

    navEl.addEventListener("pointerdown", handleNavPointerDown, true);
    document.addEventListener("pointerup", handlePointerUp, true);
    document.addEventListener("pointercancel", clearPendingTap, true);
    document.addEventListener("click", handleDocClick);
    return () => {
      navEl.removeEventListener("pointerdown", handleNavPointerDown, true);
      document.removeEventListener("pointerup", handlePointerUp, true);
      document.removeEventListener("pointercancel", clearPendingTap, true);
      document.removeEventListener("click", handleDocClick);
      clearPendingTap();
    };
  }, []);

  const isMoreActive = ["vibes", "library", "frequencies", "recent"].includes(activeTab);
  const highlightedKey = isMoreOpen || isMoreActive
    ? "more"
    : PRIMARY_TABS.some((t) => t.id === activeTab)
      ? activeTab
      : null;

  const pillTransition = prefersReducedMotion
    ? { duration: 0.12, ease: "linear" as const }
    : { layout: spring.snappy, opacity: { duration: 0.14, ease: "easeOut" as const } };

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
        {/* Secondary Sections */}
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
                className={`mw-card flex items-center gap-2.5 p-2.5 rounded-2xl text-left min-h-[60px] transition-colors ${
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
                  className="w-8 h-8 object-contain shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-pixel text-meta font-bold text-[var(--color-dark)] leading-tight">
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
            <button
              type="button"
              onClick={() => {
                suppressReturnFocusRef.current = true;
                setIsMoreOpen(false);
                onCreatePlaylist();
              }}
              className="mw-btn inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-full bg-[var(--color-light)] border border-[var(--color-muted)] font-pixel text-caption font-bold text-[var(--color-dark)]"
            >
              <PlusIcon size={14} />
              <span>New Playlist</span>
            </button>
          </div>

          <div className="flex flex-col gap-1 bg-white/75 rounded-2xl border border-[var(--color-muted)]/60 p-1.5">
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
                <MediaRow
                  key={`${p.id || "playlist"}-${idx}`}
                  title={p.name}
                  subtitle={`${songCount} ${songCount === 1 ? "song" : "songs"}`}
                  imageSlot={<PlaylistCover images={p.images} size={40} />}
                  imageSize={40}
                  imageShape="rounded"
                  onClick={() => {
                    onOpenPlaylist(p.id);
                    setIsMoreOpen(false);
                  }}
                  actions={<ChevronRightIcon size={16} className="text-[var(--color-text-muted)]" />}
                  actionsVisibility="always"
                />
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
        <div className="grid grid-cols-5 gap-1">
          {PRIMARY_TABS.map((item) => {
            const isActive = highlightedKey === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-nav-tab={item.id}
                onClick={() => {
                  if (pendingTapRef.current?.id === item.id) {
                    pendingTapRef.current.handled = true;
                    if (pendingTapRef.current.timerId != null) {
                      window.clearTimeout(pendingTapRef.current.timerId);
                    }
                    pendingTapRef.current = null;
                  } else if (
                    lastRecoveredTapRef.current?.id === item.id &&
                    performance.now() - lastRecoveredTapRef.current.ts < 250
                  ) {
                    lastRecoveredTapRef.current = null;
                    return;
                  }
                  lastRecoveredTapRef.current = null;
                  setIsMoreOpen(false);
                  onNavigate(item.id);
                }}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] py-1 px-1 rounded-xl font-pixel transition-colors ${
                  isActive
                    ? "text-[var(--color-vibrant)] font-bold"
                    : "text-[var(--color-dark)] hover:bg-[var(--color-light)]/60"
                }`}
              >
                <AnimatePresence initial={false}>
                  {isActive && (
                    <m.span
                      layoutId={navIndicatorId}
                      aria-hidden="true"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={pillTransition}
                      className="absolute inset-0 rounded-xl bg-[var(--color-light)] pointer-events-none"
                    />
                  )}
                </AnimatePresence>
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
            onClick={() => setIsMoreOpen(true)}
            aria-expanded={isMoreOpen}
            aria-haspopup="dialog"
            className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] py-1 px-1 rounded-xl font-pixel transition-colors ${
              highlightedKey === "more"
                ? "text-[var(--color-vibrant)] font-bold"
                : "text-[var(--color-dark)] hover:bg-[var(--color-light)]/60"
            }`}
          >
            <AnimatePresence initial={false}>
              {highlightedKey === "more" && (
                <m.span
                  layoutId={navIndicatorId}
                  aria-hidden="true"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={pillTransition}
                  className="absolute inset-0 rounded-xl bg-[var(--color-light)] pointer-events-none"
                />
              )}
            </AnimatePresence>
            <span
              className="relative z-10 w-[26px] h-[26px] flex items-center justify-center gap-0.5"
              aria-hidden="true"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
            </span>
            <span className="relative z-10 text-[11px] leading-tight">More</span>
          </button>
        </div>
      </nav>
    </>
  );
});

MobileBottomNav.displayName = "MobileBottomNav";
