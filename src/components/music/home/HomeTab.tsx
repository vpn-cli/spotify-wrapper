/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { usePlaylists, useBirthdayMix, useRecentlyPlayed } from "@/hooks/useSpotify";
import { useLikedTracks } from "@/hooks/useLikedTracks";
import { PlayIcon, ChevronRightIcon, MusicNoteIcon } from "../icons";
import { HeroSlideshow } from "./HeroSlideshow";
import { StickerIcon } from "../StickerIcon";
import { SectionHeader } from "../SectionHeader";
import { MorphArtwork } from "../motion/MorphArtwork";
import { StaggerItem, useFirstMountStagger } from "../motion/StaggerItem";
import { makeMorphId, morphStore } from "@/lib/motion/morphStore";
import { prefetchPlaylistDetail, useOptionalQueryClient } from "@/lib/motion/prefetchDetail";
import { useDelegatedTapRecovery } from "@/lib/motion/tapRecovery";
import { useIsBelowBreakpoint } from "@/hooks/useIsBelowBreakpoint";
import { MobileListRow } from "../MobileListRow";
import { useMobileTrackActionsStore } from "@/store/mobileTrackActionsStore";
import { preloadResponsiveSheet } from "@/components/ui/ResponsiveSheet";
import { formatCount } from "@/lib/plural";
import { pickImage } from "@/lib/spotify/images";
import { formatTime } from "../playback/playbackHelpers";

export interface HomeTabProps {
  token?: string | null;
  onNavigate: (tab: any) => void;
  onOpenPlaylist: (id: string, sourceElement?: HTMLElement | null) => void;
  playTrack: (uri: string, contextUri?: string, track?: any) => void;
  playTracks: (uris: string[], tracks?: any[]) => void;
  togglePlay: () => void;
  onAddToQueue?: (track: any) => void;
  onAddToPlaylist?: (uri: string) => void;
  onAddMemory?: (track: any) => void;
}

function formatRelativeAgo(iso?: string): string {
  if (!iso) return "";
  try {
    const diffMins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  } catch {
    return "";
  }
}

export const HomeTab = React.memo(function HomeTab({
  onNavigate,
  onOpenPlaylist,
  playTrack,
  playTracks,
  togglePlay,
  onAddToQueue,
  onAddToPlaylist,
  onAddMemory,
}: HomeTabProps) {
  const queryClient = useOptionalQueryClient();
  const continueGridRef = useRef<HTMLDivElement>(null);
  const { consumeClick: consumeContinueClick } = useDelegatedTapRecovery<string>({
    containerRef: continueGridRef,
    getKey: (target) => {
      const btn = target?.closest<HTMLButtonElement>("button[data-home-playlist-id]");
      const pid = btn?.dataset.homePlaylistId;
      return btn && pid ? { key: pid, element: btn } : null;
    },
    onRecover: (pid, element) => {
      onOpenPlaylist(pid, element);
    },
  });
  const currentTrack = useSpotifyPlayerStore((s) => s.currentTrack);
  const isPaused = useSpotifyPlayerStore((s) => s.isPaused);

  const { data: playlists = [] } = usePlaylists({ enabled: true });
  const { data: birthdayMixTracks = [] } = useBirthdayMix({ enabled: true });
  const { data: likedData } = useLikedTracks(0, 50, { enabled: true });
  const { data: recentTracks = [] } = useRecentlyPlayed({ enabled: true });

  // One-time cleanup: remove legacy resolved_vibe_* keys from localStorage
  useEffect(() => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("resolved_vibe_")) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        localStorage.removeItem(key);
      }
    } catch {
      // Ignore if localStorage is unavailable
    }
  }, []);


  const heroArt = currentTrack?.album?.images?.[0]?.url || playlists[0]?.images?.[0]?.url || "/soundscape_ref/finalui.png";

  const recentHomeTracks = useMemo(() => {
    const seen = new Set<string>();
    const result: any[] = [];
    for (const item of recentTracks) {
      const track = item?.track;
      if (!track) continue;
      const key = track.id || track.uri;
      if (key && !seen.has(key)) {
        seen.add(key);
        result.push(item.played_at ? { ...track, _playedAt: item.played_at } : track);
      }
      if (result.length >= 6) break;
    }
    return result;
  }, [recentTracks]);

  const likedHomeTracks = useMemo(() => (likedData?.tracks || []).slice(0, 6), [likedData?.tracks]);
  const homePlaylists = useMemo(() => playlists.slice(0, 6), [playlists]);
  const homeRecentOrLiked = recentHomeTracks.length ? recentHomeTracks : likedHomeTracks;
  const staggerContinue = useFirstMountStagger(homePlaylists.length);
  const staggerRecent = useFirstMountStagger(homeRecentOrLiked.length);
  const isMobile = useIsBelowBreakpoint("lg");

  return (
    <div className="flex flex-col gap-6 min-w-0">
      <HeroSlideshow
        currentTrack={currentTrack}
        isPaused={isPaused}
        heroArt={heroArt}
        birthdayMixTracks={birthdayMixTracks}
        likedTracks={likedData?.tracks || []}
        onNavigate={onNavigate}
        playTracks={playTracks}
        togglePlay={togglePlay}
      />

      <section className="flex flex-col gap-3">
        <SectionHeader
          title="Continue Listening"
          sticker="continueListening"
          stickerSize={48}
          actions={
            <button onClick={() => onNavigate('playlists')} className="mw-btn min-h-[44px] min-w-[44px] px-2 lg:min-h-0 lg:min-w-0 lg:px-0 font-pixel text-meta sm:text-body font-bold text-[var(--color-dark)] hover:text-[var(--color-dark)] inline-flex items-center gap-1">
              See all <ChevronRightIcon size={14} />
            </button>
          }
        />
        <div ref={continueGridRef} className="flex gap-4 overflow-x-auto custom-scrollbar pb-4 -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
          {homePlaylists.map((playlist: any, idx: number) => {
            const morphId = makeMorphId('playlist', playlist.id, 'home-continue', idx);
            const coverUrl = (playlist.images?.[1] || playlist.images?.[0])?.url || playlist.images?.[0] || null;
            return (
            <StaggerItem
              key={`${playlist.id || 'playlist'}-${idx}`}
              index={idx}
              enabled={staggerContinue}
              className="shrink-0"
            >
            <button
              data-home-playlist-id={playlist.id}
              onPointerDown={() => {
                morphStore.setActive(morphId, 'playlist', playlist.id);
                prefetchPlaylistDetail(queryClient, playlist.id, coverUrl);
              }}
              onClick={(e) => {
                if (!consumeContinueClick(playlist.id)) return;
                onOpenPlaylist(playlist.id, e.currentTarget);
              }}
              className="w-[160px] sm:w-[180px] shrink-0 group overflow-hidden rounded-2xl bg-[var(--color-bg)]/95 text-left mw-card"
            >
              <div className="relative aspect-[4/3] w-full">
                <MorphArtwork
                  kind="playlist"
                  entityId={playlist.id}
                  morphId={morphId}
                  className="w-full h-full overflow-hidden bg-[var(--color-light)]"
                >
                  {playlist.images && playlist.images.length >= 4 ? (
                    <div className="w-full h-full grid grid-cols-2 grid-rows-2">
                      {playlist.images.slice(0, 4).map((img: any, i: number) => (
                        <img key={i} src={img.url || img} alt="" className="w-full h-full object-cover" />
                      ))}
                    </div>
                  ) : playlist.images?.[0] ? (
                    <img src={(playlist.images[1] || playlist.images[0]).url || playlist.images[0]} loading="lazy" alt={playlist.name} className="h-full w-full object-cover" />
                  ) : isMobile ? (
          <div className="flex flex-col">
            {homeRecentOrLiked.map((track: any, idx: number) => {
              const artistNames = track.artists?.map((a: any) => a.name).join(', ') || 'Unknown artist';
              const dur = formatTime(track.duration_ms);
              const ago = formatRelativeAgo(track._playedAt);
              const subtitle = [artistNames, dur, ago].filter(Boolean).join(' · ');
              const coverUrl = pickImage(track.album?.images, 96);
              return (
                <StaggerItem
                  key={`${track.id || track.uri || 'track'}-${idx}`}
                  index={idx}
                  enabled={staggerRecent}
                >
                  <MobileListRow
                    title={track.name}
                    subtitle={subtitle}
                    imageUrl={coverUrl}
                    onClick={() => playTrack(track.uri)}
                    onAddToQueue={onAddToQueue ? () => onAddToQueue(track) : undefined}
                    onAddToPlaylist={onAddToPlaylist ? () => onAddToPlaylist(track.uri) : undefined}
                    onLongPress={() => {
                      void preloadResponsiveSheet();
                      useMobileTrackActionsStore.getState().openTrackActions({
                        track,
                        onAddToQueue,
                        onAddToPlaylist,
                        onAddMemory,
                      });
                    }}
                  />
                </StaggerItem>
              );
            })}
          </div>
        ) : (
                    <div className="w-full h-full flex items-center justify-center font-bold text-heading text-[var(--color-muted)]">
                      <MusicNoteIcon size={28} className="text-[var(--color-muted)]" />
                    </div>
                  )}
                </MorphArtwork>
                <div className="absolute bottom-2 right-2 mw-card-play pointer-events-none">
                  <PlayIcon size={18} className="text-white ml-0.5" />
                </div>
              </div>
              <div className="p-3">
                <div className="truncate font-pixel text-body font-bold text-[var(--color-dark)] mw-card-title">{playlist.name}</div>
                <div className="font-pixel text-caption text-[var(--color-dark)] font-medium opacity-80">{formatCount(playlist.items?.total ?? playlist.tracks?.total ?? playlist.total_tracks ?? (Array.isArray(playlist.items) ? playlist.items.length : (Array.isArray(playlist.tracks?.items) ? playlist.tracks.items.length : (Array.isArray(playlist.tracks) ? playlist.tracks.length : 0))), 'song')}</div>
              </div>
            </button>
            </StaggerItem>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <SectionHeader
          title="Recently Played"
          sticker="recentlyPlayed"
          stickerSize={48}
          actions={
            <button onClick={() => onNavigate('recent')} className="mw-btn min-h-[44px] min-w-[44px] px-2 lg:min-h-0 lg:min-w-0 lg:px-0 font-pixel text-meta sm:text-body font-bold text-[var(--color-dark)] hover:text-[var(--color-dark)] inline-flex items-center gap-1">
              See all <ChevronRightIcon size={14} />
            </button>
          }
        />
        {recentHomeTracks.length === 0 && likedHomeTracks.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border-2 border-dashed border-[var(--color-muted)] bg-[var(--color-light)]/50">
            <p className="font-pixel text-body text-[var(--color-dark)] font-bold text-[var(--color-text-muted)]">Nothing here yet! Start playing some tunes ~</p>
          </div>
        ) : isMobile ? (
          <div className="flex flex-col">
            {homeRecentOrLiked.map((track: any, idx: number) => {
              const artistNames = track.artists?.map((a: any) => a.name).join(', ') || 'Unknown artist';
              const dur = formatTime(track.duration_ms);
              const ago = formatRelativeAgo(track._playedAt);
              const subtitle = [artistNames, dur, ago].filter(Boolean).join(' · ');
              const coverUrl = pickImage(track.album?.images, 96);
              return (
                <StaggerItem
                  key={`${track.id || track.uri || 'track'}-${idx}`}
                  index={idx}
                  enabled={staggerRecent}
                >
                  <MobileListRow
                    title={track.name}
                    subtitle={subtitle}
                    imageUrl={coverUrl}
                    onClick={() => playTrack(track.uri)}
                    onAddToQueue={onAddToQueue ? () => onAddToQueue(track) : undefined}
                    onAddToPlaylist={onAddToPlaylist ? () => onAddToPlaylist(track.uri) : undefined}
                    onLongPress={() => {
                      void preloadResponsiveSheet();
                      useMobileTrackActionsStore.getState().openTrackActions({
                        track,
                        onAddToQueue,
                        onAddToPlaylist,
                        onAddMemory,
                      });
                    }}
                  />
                </StaggerItem>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {homeRecentOrLiked.map((track: any, idx: number) => (
              <StaggerItem
                key={`${track.id || track.uri || 'track'}-${idx}`}
                index={idx}
                enabled={staggerRecent}
                className="h-full"
              >
              <button
                onClick={() => playTrack(track.uri)}
                className="w-full mw-card group flex items-center gap-3.5 overflow-hidden rounded-2xl bg-[var(--color-bg)]/95 text-left p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)] h-full"
              >
                <div className="relative w-14 h-14 shrink-0 rounded-xl overflow-hidden shadow-xs bg-[var(--color-light)]">
                  {track.album?.images?.[0]?.url ? (
                    <img
                      src={(track.album.images[1] || track.album.images[0]).url}
                      loading="lazy"
                      alt={track.name}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : isMobile ? (
          <div className="flex flex-col">
            {homeRecentOrLiked.map((track: any, idx: number) => {
              const artistNames = track.artists?.map((a: any) => a.name).join(', ') || 'Unknown artist';
              const dur = formatTime(track.duration_ms);
              const ago = formatRelativeAgo(track._playedAt);
              const subtitle = [artistNames, dur, ago].filter(Boolean).join(' · ');
              const coverUrl = pickImage(track.album?.images, 96);
              return (
                <StaggerItem
                  key={`${track.id || track.uri || 'track'}-${idx}`}
                  index={idx}
                  enabled={staggerRecent}
                >
                  <MobileListRow
                    title={track.name}
                    subtitle={subtitle}
                    imageUrl={coverUrl}
                    onClick={() => playTrack(track.uri)}
                    onAddToQueue={onAddToQueue ? () => onAddToQueue(track) : undefined}
                    onAddToPlaylist={onAddToPlaylist ? () => onAddToPlaylist(track.uri) : undefined}
                    onLongPress={() => {
                      void preloadResponsiveSheet();
                      useMobileTrackActionsStore.getState().openTrackActions({
                        track,
                        onAddToQueue,
                        onAddToPlaylist,
                        onAddMemory,
                      });
                    }}
                  />
                </StaggerItem>
              );
            })}
          </div>
        ) : (
                    <div className="absolute inset-0 bg-[var(--color-muted)] flex items-center justify-center">
                      <MusicNoteIcon size={20} className="text-[var(--color-text-muted)]" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                    <PlayIcon size={20} className="text-white drop-shadow-sm ml-0.5" />
                  </div>
                </div>
                <div className="flex-1 min-w-0 pr-1">
                  <div className="truncate font-pixel text-body font-bold text-[var(--color-dark)] leading-snug">
                    {track.name}
                  </div>
                  <div className="truncate font-pixel text-meta text-[var(--color-dark)] font-medium opacity-80 mt-0.5">
                    {track.artists?.map((a: any) => a.name).join(', ')}
                  </div>
                </div>
              </button>
              </StaggerItem>
            ))}
          </div>
        )}
      </section>
    </div>
  );
});
