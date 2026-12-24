/* eslint-disable @typescript-eslint/no-explicit-any, @next/next/no-img-element */
"use client";

import React from "react";
import { logoutSpotify } from "@/lib/spotifyAuth";
import { usePlaylists } from "@/hooks/useSpotify";
import { PlaylistShelf } from "./PlaylistShelf";
import { StickerIcon } from "../StickerIcon";
import { useHasChanged, useLastShownIndex } from "./useSelectionMotion";
import { SIDEBAR_CARD_TITLE, SIDEBAR_CARD_SUBTITLE } from "../textConfig";
import {
  HomeIcon,
  PlaylistsIcon,
  MixIcon,
  VibesIcon,
  LibraryIcon,
  MemoriesIcon,
  FrequenciesIcon,
} from "../icons";
import "./frame-motion.css";

export type MusicNavTab = 'home' | 'playlists' | 'mix' | 'vibes' | 'library' | 'memories' | 'frequencies';

export type NavIconStyle = 'stickers' | 'svg';

/**
 * Config flag to switch between sticker images and SVG icons.
 * Set to "stickers" or "svg".
 */
export const NAV_ICON_STYLE: NavIconStyle = 'stickers';

export interface PlayerSidebarProps {
  activeTab: string;
  onNavigate: (tab: any) => void;
  onOpenPlaylist: (id: string) => void;
  onCreatePlaylist: () => void;
  onLogout?: () => void;
  iconStyle?: NavIconStyle;
}

const NAV_ITEMS: {
  id: MusicNavTab;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
  scale?: number;
}[] = [
  { id: 'home', icon: HomeIcon, label: 'Home' },
  { id: 'playlists', icon: PlaylistsIcon, label: 'Playlists', scale: 1.2 },
  { id: 'mix', icon: MixIcon, label: 'Mix' },
  { id: 'vibes', icon: VibesIcon, label: 'Vibes' },
  { id: 'library', icon: LibraryIcon, label: 'Library' },
  { id: 'memories', icon: MemoriesIcon, label: 'Memories' },
  { id: 'frequencies', icon: FrequenciesIcon, label: 'Frequencies' },
];

export const PlayerSidebar = React.memo(function PlayerSidebar({
  activeTab,
  onNavigate,
  onOpenPlaylist,
  onCreatePlaylist,
  onLogout = logoutSpotify,
  iconStyle = NAV_ICON_STYLE,
}: PlayerSidebarProps) {
  const { data: playlists = [] } = usePlaylists({ enabled: true });
  const activeIndex = NAV_ITEMS.findIndex((item) => item.id === activeTab);
  const pillIndex = useLastShownIndex(activeIndex);
  const hasMoved = useHasChanged(activeTab);

  return (
    <div
      className="mw-sidebar w-[var(--sidebar-width)] border-r-2 border-[var(--color-muted)] flex-col shrink-0 bg-white/90 hidden lg:flex"
      style={{ backgroundColor: 'color-mix(in srgb, var(--color-bg) 8%, white)' }}
    >
      <div className="mw-side-card relative flex items-center gap-3 justify-start pl-3 pr-2 py-2.5 m-4 rounded-2xl shrink-0">
        {/* The card is a sticker taped to the sidebar (round 4b). Decoration only. */}
        <span aria-hidden="true" className="mw-deck-tape absolute -top-1.5 right-6 rounded-[2px]" />
        <span className="mw-frame-sticker shrink-0">
          <StickerIcon name="kawaiiCard" size={60} className="w-[60px] h-[60px] object-contain shrink-0" />
        </span>
        <div>
          <div className="font-pixel text-body font-bold text-[var(--color-dark)] whitespace-nowrap">{SIDEBAR_CARD_TITLE}</div>
          <div className="font-pixel text-caption text-[var(--on-vibrant)] bg-[var(--color-vibrant)] font-bold px-2.5 py-0.5 rounded-full inline-block whitespace-nowrap">{SIDEBAR_CARD_SUBTITLE}</div>
        </div>
      </div>

      <nav className="mx-4 my-2 shrink-0 relative flex flex-col gap-1" aria-label="Main Navigation">
        {/* The sticker under the open page glides to the next one. All items have the same height, so its
            place is a number and nothing has to be measured. */}
        <span
          aria-hidden="true"
          data-testid="sidebar-pill"
          className="mw-side-pill"
          style={{
            height: `calc((100% - ${NAV_ITEMS.length - 1} * 0.25rem) / ${NAV_ITEMS.length})`,
            transform: `translateY(calc(${pillIndex} * (100% + 0.25rem)))`,
            opacity: activeIndex >= 0 ? 1 : 0,
          }}
        />
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          const IconComp = item.icon;
          const iconScaleStyle = item.scale
            ? ({
                '--icon-scale': item.scale,
              } as React.CSSProperties)
            : undefined;

          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex items-center gap-3 w-full px-4 py-2 text-left font-pixel text-[var(--color-dark)] rounded-2xl mw-nav-item mw-side-item border border-transparent ${isActive && hasMoved ? 'mw-side-arrived' : ''} ${isActive ? 'font-bold' : 'font-medium'}`}
            >
              {iconStyle === 'stickers' ? (
                <img
                  src={`/icons/nav/${item.id}.png`}
                  width={44}
                  height={44}
                  alt=""
                  style={iconScaleStyle}
                  className="w-11 h-11 object-contain mw-nav-icon shrink-0"
                />
              ) : (
                <span
                  style={iconScaleStyle}
                  className={`w-11 flex items-center justify-center mw-nav-icon shrink-0 ${isActive ? 'text-[var(--color-vibrant)]' : 'text-[var(--color-dark)]'}`}
                >
                  <IconComp size={24} />
                </span>
              )}
              <span className="text-body font-bold">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Your playlists as a sticker grid, then Logout (round 3). */}
      <div className="mw-side-shelf flex flex-col flex-1 min-h-0 overflow-hidden mt-2 border-t border-[var(--color-light)] pt-2">
        <PlaylistShelf
          place="sidebar"
          playlists={playlists}
          onCreate={onCreatePlaylist}
          onOpen={onOpenPlaylist}
          onLogout={onLogout}
        />
      </div>
    </div>
  );
});
