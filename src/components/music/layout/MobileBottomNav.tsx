/* eslint-disable @typescript-eslint/no-explicit-any, @next/next/no-img-element */
"use client";

import React, { useState, useEffect } from "react";
import { logoutSpotify } from "@/lib/spotifyAuth";
import { usePlaylists } from "@/hooks/useSpotify";
import { MediaRow } from "../MediaRow";
import { PlaylistCover } from "../PlaylistCover";
import { CloseIcon, PlusIcon, ChevronRightIcon } from "../icons";
import { MusicNavTab } from "./PlayerSidebar";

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
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const { data: playlists = [] } = usePlaylists({ enabled: true });

  const isMoreActive = ["vibes", "library", "frequencies", "recent"].includes(activeTab);

  useEffect(() => {
    if (!isMoreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsMoreOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isMoreOpen]);

  return (
    <>
      {/* Explore & Library Drawer Sheet */}
      {isMoreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-(--z-overlay) flex items-end bg-black/45 backdrop-blur-xs"
          onClick={() => setIsMoreOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="More navigation and playlists"
        >
          <div
            className="w-full max-h-[82dvh] flex flex-col rounded-t-3xl border-t-2 border-x-2 border-[var(--color-muted)] bg-[var(--color-bg)] shadow-[0_-12px_36px_rgba(32,35,63,0.2)] overflow-hidden pb-[max(1rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sheet Handle & Header */}
            <div className="flex flex-col items-center pt-2.5 pb-2 px-4 border-b border-[var(--color-muted)]/40 bg-white/75 shrink-0">
              <div className="w-10 h-1 rounded-full bg-[var(--color-muted)] mb-2" aria-hidden="true" />
              <div className="w-full flex items-center justify-between">
                <h2 className="font-pixel text-title font-bold text-[var(--color-dark)]">
                  Explore &amp; Library
                </h2>
                <button
                  type="button"
                  onClick={() => setIsMoreOpen(false)}
                  className="mw-btn w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-[var(--color-light)] border border-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)]"
                  aria-label="Close menu"
                >
                  <CloseIcon size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 flex flex-col gap-5">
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
            </div>
          </div>
        </div>
      )}

      {/* Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        inert={isInert ? true : undefined}
        aria-hidden={isInert ? true : undefined}
        className="lg:hidden shrink-0 border-t-2 border-[var(--color-muted)] bg-[var(--color-bg)]/95 backdrop-blur-md px-1.5 pt-1 pb-[max(0.375rem,env(safe-area-inset-bottom))] z-(--z-chrome)"
      >
        <div className="grid grid-cols-5 gap-1">
          {PRIMARY_TABS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setIsMoreOpen(false);
                  onNavigate(item.id);
                }}
                aria-current={isActive ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] py-1 px-1 rounded-xl font-pixel transition-colors ${
                  isActive
                    ? "bg-[var(--color-light)] text-[var(--color-vibrant)] font-bold"
                    : "text-[var(--color-dark)] hover:bg-[var(--color-light)]/60"
                }`}
              >
                <img
                  src={`/icons/nav/${item.id}.png`}
                  width={26}
                  height={26}
                  alt=""
                  className={`w-[26px] h-[26px] object-contain transition-transform ${
                    isActive ? "scale-110" : "opacity-85"
                  }`}
                />
                <span className="text-[11px] leading-tight truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setIsMoreOpen((prev) => !prev)}
            aria-expanded={isMoreOpen}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] py-1 px-1 rounded-xl font-pixel transition-colors ${
              isMoreOpen || isMoreActive
                ? "bg-[var(--color-light)] text-[var(--color-vibrant)] font-bold"
                : "text-[var(--color-dark)] hover:bg-[var(--color-light)]/60"
            }`}
          >
            <span
              className="w-[26px] h-[26px] flex items-center justify-center gap-0.5"
              aria-hidden="true"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
            </span>
            <span className="text-[11px] leading-tight">More</span>
          </button>
        </div>
      </nav>
    </>
  );
});

MobileBottomNav.displayName = "MobileBottomNav";
