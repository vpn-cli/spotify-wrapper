/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useEffect, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { usePlaylists, useBirthdayMix, useRecentlyPlayed, useSpotifySession } from "@/hooks/useSpotify";
import { useIsLoginUnknown } from "@/hooks/useIsLoginUnknown";
import { useLikedTracks } from "@/hooks/useLikedTracks";
import { PlayIcon, ChevronRightIcon, MusicNoteIcon } from "../icons";
import { HeroSlideshow } from "./HeroSlideshow";
import { StickerIcon } from "../StickerIcon";
import { SectionHeader } from "../SectionHeader";
import { MorphArtwork } from "../motion/MorphArtwork";
import { makeMorphId, morphStore } from "@/lib/motion/morphStore";
import { prefetchPlaylistDetail, useOptionalQueryClient } from "@/lib/motion/prefetchDetail";
import { useDelegatedTapRecovery } from "@/lib/motion/tapRecovery";
import { useIsBelowBreakpoint } from "@/hooks/useIsBelowBreakpoint";
import { MobileListRow } from "../MobileListRow";
import { useMobileTrackActionsStore } from "@/store/mobileTrackActionsStore";
import { preloadResponsiveSheet } from "@/components/ui/ResponsiveSheet";
import { formatCount } from "@/lib/plural";
import { FALLBACK_COVER_URL, pickImage } from "@/lib/spotify/images";
import { formatTime } from "../playback/playbackHelpers";
import { uniqueSongs } from "../playback/queueOrder";
import { PlaylistCover } from "../PlaylistCover";
import { CushionCover } from "../CushionShape";
import { Shelf } from "./Shelf";
import { RowPlayMark } from "../RowPlayMark";
import { arriveItem, CardsLoading, RowsLoading, useArrival, useCameBack, useGlide } from "../pageMotion";
import { formatAgo } from "@/lib/relativeTime";
import { useSeason } from "@/lib/season";

// Loaded only on the holidays. The empty card keeps the place, so the page does not jump.
const SeasonCard = dynamic(() => import("../season/SeasonCard").then((m) => m.SeasonCard), { ssr: false, loading: () => <div className="h-[160px] lg:h-[172px]" /> });
const FriendCard = dynamic(() => import("../season/FriendCard").then((m) => m.FriendCard), { ssr: false });

export interface HomeTabProps {
  token?: string | null;
  onNavigate: (tab: any) => void;
  onOpenPlaylist: (id: string, sourceElement?: HTMLElement | null) => void;
  playTrack: (uri: string, contextUri?: string, track?: any, list?: any[]) => void;
  playTracks: (uris: string[], tracks?: any[]) => void;
  togglePlay: () => void;
  onAddToQueue?: (track: any) => void;
  onAddToPlaylist?: (uri: string) => void;
  onAddMemory?: (track: any) => void;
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
  const season = useSeason();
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

  const { data: playlists = [], isLoading: isLoadingPlaylists } = usePlaylists({ enabled: true });
  const { data: birthdayMixTracks = [] } = useBirthdayMix({ enabled: true });
  const { data: likedData, isLoading: isLoadingLiked } = useLikedTracks(0, 50, { enabled: true });
  const { data: recentTracks = [], isLoading: isLoadingRecent } = useRecentlyPlayed({ enabled: true });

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


  const heroArt = currentTrack?.album?.images?.[0]?.url || playlists[0]?.images?.[0]?.url || FALLBACK_COVER_URL;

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
  const isMobile = useIsBelowBreakpoint("lg");

  // Liked songs stand in only when nothing was played, so the two answers must be in.
  // Before the login is known nothing has been asked for yet: that is waiting too, not an empty list.
  const { isPending: isSessionPending } = useSpotifySession();
  const isLoginUnknown = useIsLoginUnknown();
  const isLoginPending = isSessionPending || isLoginUnknown;
  const isWaitingForSongs = homeRecentOrLiked.length === 0 && Boolean(isLoginPending || isLoadingRecent || isLoadingLiked);
  const cameBack = useCameBack();
  const isArrivingTitles = useArrival(true);
  const isArrivingCards = useArrival(homePlaylists.length > 0);
  const isArrivingSongs = useArrival(homeRecentOrLiked.length > 0);
  // A new song comes in at the top, and the others move down one place.
  const recentListRef = useRef<HTMLDivElement>(null);
  useGlide(recentListRef, homeRecentOrLiked.map((t: any) => t.id || t.uri).join());

  return (
    <div className={`flex flex-col gap-[var(--mobile-section-gap)] lg:gap-6 min-w-0 ${cameBack ? "pg-return" : ""}`}>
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

      {season === "eve" && <FriendCard />}
      {season && <SeasonCard season={season} />}

      <section className="flex flex-col lg:gap-3">
        <SectionHeader
          title="Continue Listening"
          tape
          sticker="continueListening"
          stickerSize={48}
          titleClassName="text-[length:var(--text-mobile-lg)] lg:text-heading"
          className={arriveItem(isArrivingTitles, 0).className}
          actions={
            <button onClick={() => onNavigate('playlists')} className="mw-btn pg-more min-h-[44px] min-w-[44px] px-2 lg:min-h-0 lg:min-w-0 lg:px-0 font-pixel text-meta sm:text-body font-bold text-[var(--color-dark)] hover:text-[var(--color-dark)] inline-flex items-center gap-1">
              See all <ChevronRightIcon size={14} />
            </button>
          }
        />
        {/* The row clips, because it scrolls. It runs to the edges of the page column: the negative margins
            match the column padding (14px, 24px from sm), and the same padding keeps the cards in place. The
            padding leaves room for the lift (top) and for the hover shadow of the first and the last sticker
            (sides). The scroll padding does the same for a card that keyboard focus scrolls into view (PR-42). */}
        {/* The row is there from the start: the tap recovery above listens on it. */}
        <Shelf scrollRef={continueGridRef} className="flex gap-4 overflow-x-auto custom-scrollbar -mt-1 pt-1 pb-2 lg:pb-4 -mx-3.5 px-3.5 scroll-px-3.5 sm:-mx-6 sm:px-6 sm:scroll-px-6">
          {homePlaylists.length === 0 && (isLoginPending || isLoadingPlaylists) && (
            <CardsLoading label="Loading your playlists" className="flex gap-4" cardClassName="w-[156px] lg:w-[180px] shrink-0" />
          )}
          {homePlaylists.map((playlist: any, idx: number) => {
            const morphId = makeMorphId('playlist', playlist.id, 'home-continue', idx);
            const coverUrl = (playlist.images?.[1] || playlist.images?.[0])?.url || playlist.images?.[0] || null;
            // The cover fills the cushion (PR-24): the important width and height beat the inline size of
            // PlaylistCover, also before hydration. `size` only picks the image: the card size keeps the
            // 640px image on phones, the same one the playlist page header shows after the morph.
            const homeCover = (
              <PlaylistCover
                images={playlist.images}
                playlistId={playlist.id}
                size={isMobile ? 156 : 180}
                className="!w-full !h-full"
                fallbackIcon={<MusicNoteIcon size={28} className="text-[var(--color-muted)]" />}
              />
            );
            return (
            <div key={playlist.id || idx} {...arriveItem(isArrivingCards, idx, "shrink-0")}>
            <button
              data-home-playlist-id={playlist.id}
              data-testid="home-playlist-card"
              onPointerDown={() => {
                morphStore.setActive(morphId, 'playlist', playlist.id);
                prefetchPlaylistDetail(queryClient, playlist.id, coverUrl);
              }}
              onClick={(e) => {
                if (!consumeContinueClick(playlist.id)) return;
                onOpenPlaylist(playlist.id, e.currentTarget);
              }}
              onFocus={(e) => {
                // Keyboard focus that moves to a card the row cuts: scroll the row (only the row, sideways)
                // so the whole sticker shows, inside the row's scroll padding, which leaves room for the
                // shadow. Chromium doesn't scroll a part-visible card by itself. A tap or a click doesn't
                // scroll (no :focus-visible), and neither does the window getting the focus back (no
                // relatedTarget), so the page doesn't jump (PR-42).
                const row = continueGridRef.current;
                if (!row || !e.relatedTarget || !e.currentTarget.matches(':focus-visible')) return;
                const card = e.currentTarget.getBoundingClientRect();
                const box = row.getBoundingClientRect();
                const padding = parseFloat(getComputedStyle(row).scrollPaddingLeft) || 0;
                const left = box.left + row.clientLeft + padding;
                const right = box.left + row.clientLeft + row.clientWidth - padding;
                const delta = card.left < left ? card.left - left : card.right > right ? card.right - right : 0;
                if (delta !== 0) row.scrollBy({ left: delta });
              }}
              className="w-[156px] lg:w-[180px] shrink-0 group rounded-[var(--radius-card)] bg-transparent text-left mw-card mw-sticker-card border-0 overflow-visible"
            >
              <div className="mw-sticker-card-cover relative aspect-square w-full">
                <MorphArtwork
                  kind="playlist"
                  entityId={playlist.id}
                  morphId={morphId}
                  className="w-full h-full"
                >
                  <CushionCover sticker className="bg-[var(--color-light)]">{homeCover}</CushionCover>
                </MorphArtwork>
                {/* The cushion curves in at the corners, and the sticker edge makes the cover 8px smaller, so the badge sits further in (PR-27). The wide card is larger, so its badge sits 4px further in still. */}
                <div className="absolute bottom-4 right-4 lg:bottom-5 lg:right-5 w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center pointer-events-none">
                  <div data-testid="home-card-play" className="pg-badge w-10 h-10 rounded-full bg-[var(--color-vibrant)] text-[var(--on-vibrant)] shadow-md flex items-center justify-center">
                    <PlayIcon size={16} className="ml-0.5" />
                  </div>
                </div>
              </div>
              <div className="pt-2.5 pb-1 px-1">
                <div className="line-clamp-2 font-pixel text-[length:var(--text-mobile-base)] lg:text-body font-semibold lg:font-bold text-[var(--color-dark)] leading-snug mw-card-title">{playlist.name}</div>
                <div className="mt-0.5 font-pixel text-[length:var(--text-mobile-sm)] lg:text-caption text-[var(--color-text-muted)] font-normal lg:font-medium">{formatCount(playlist.items?.total ?? playlist.tracks?.total ?? playlist.total_tracks ?? (Array.isArray(playlist.items) ? playlist.items.length : (Array.isArray(playlist.tracks?.items) ? playlist.tracks.items.length : (Array.isArray(playlist.tracks) ? playlist.tracks.length : 0))), 'song')}</div>
              </div>
            </button>
            </div>
            );
          })}
        </Shelf>
      </section>

      <section className="flex flex-col lg:gap-3">
        <SectionHeader
          title="Recently Played"
          tape
          sticker="recentlyPlayed"
          stickerSize={48}
          titleClassName="text-[length:var(--text-mobile-lg)] lg:text-heading"
          className={arriveItem(isArrivingTitles, 0).className}
          actions={
            <button onClick={() => onNavigate('recent')} className="mw-btn pg-more min-h-[44px] min-w-[44px] px-2 lg:min-h-0 lg:min-w-0 lg:px-0 font-pixel text-meta sm:text-body font-bold text-[var(--color-dark)] hover:text-[var(--color-dark)] inline-flex items-center gap-1">
              See all <ChevronRightIcon size={14} />
            </button>
          }
        />
        {isWaitingForSongs ? (
          <RowsLoading label="Loading your recent songs" />
        ) : recentHomeTracks.length === 0 && likedHomeTracks.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border-2 border-dashed border-[var(--color-muted)] bg-[var(--color-light)]/50">
            <p className="font-pixel text-body text-[var(--color-dark)] font-bold text-[var(--color-text-muted)]">Nothing here yet! Start playing some tunes ~</p>
          </div>
        ) : isMobile ? (
          <div ref={recentListRef} className="mw-song-rows flex flex-col">
            {homeRecentOrLiked.map((track: any, idx: number) => {
              const artistNames = track.artists?.map((a: any) => a.name).join(', ') || 'Unknown artist';
              const dur = formatTime(track.duration_ms);
              const ago = formatAgo(track._playedAt);
              const subtitle = [artistNames, dur, ago].filter(Boolean).join(' · ');
              const coverUrl = pickImage(track.album?.images, 96);
              return (
                <div key={track.id || track.uri || idx} {...arriveItem(isArrivingSongs, idx + 1)}>
                  <MobileListRow
                    title={track.name}
                    trackUri={track.uri}
                    subtitle={subtitle}
                    imageUrl={coverUrl}
                    onClick={() => playTrack(track.uri, undefined, track, uniqueSongs(homeRecentOrLiked))}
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
                </div>
              );
            })}
          </div>
        ) : (
          /* Desktop (round 4): the songs sit in one paper panel with thin lines, as in the Queue. Each row has a
             small tilted sticker cover, the title and artist, when it played and its length. The whole row plays. */
          <div ref={recentListRef} className="mw-panel-rows mw-paper-note rounded-[var(--radius-card)] overflow-hidden">
            {homeRecentOrLiked.map((track: any, idx: number) => {
              const artistNames = track.artists?.map((a: any) => a.name).join(', ') || 'Unknown artist';
              const coverUrl = pickImage(track.album?.images, 96);
              const ago = formatAgo(track._playedAt);
              const dur = formatTime(track.duration_ms);
              const isCurrent = Boolean(currentTrack) && (currentTrack?.uri === track.uri || currentTrack?.linked_from?.uri === track.uri);
              return (
                <div key={track.id || track.uri || idx} {...arriveItem(isArrivingSongs, idx + 1)}>
                  <button
                    type="button"
                    data-haptic="tap"
                    aria-current={isCurrent ? 'true' : undefined}
                    onClick={() => playTrack(track.uri, undefined, track, uniqueSongs(homeRecentOrLiked))}
                    className="group pg-recent-row w-full flex items-center gap-3.5 px-4 py-2.5 text-left hover:bg-[var(--row-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-dark)]"
                  >
                    <span className="mw-mini-sticker relative w-12 h-12 shrink-0 rounded-xl overflow-hidden bg-[var(--color-light)] flex items-center justify-center">
                      {coverUrl ? (
                        <img src={coverUrl} loading="lazy" alt="" className="absolute inset-0 w-full h-full object-cover" />
                      ) : (
                        <MusicNoteIcon size={18} className="text-[var(--color-text-muted)]" />
                      )}
                      <RowPlayMark state={isCurrent ? (isPaused ? 'paused' : 'playing') : 'none'} shapeClass="rounded-[inherit]" />
                      {!isCurrent && (
                        <span aria-hidden="true" className="absolute inset-0 bg-[var(--color-dark)]/45 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity motion-reduce:transition-none flex items-center justify-center">
                          <PlayIcon size={16} className="pg-play-sign text-[var(--color-surface)] ml-0.5" />
                        </span>
                      )}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block truncate font-pixel text-body font-bold text-[var(--color-dark)] leading-snug">{track.name}</span>
                      <span className="block truncate font-pixel text-meta font-medium text-[var(--color-text-muted)] mt-0.5">{artistNames}</span>
                    </span>
                    {ago && (
                      <span className="hidden xl:inline-flex shrink-0 rounded-full bg-[var(--color-light)] px-2.5 py-0.5 font-pixel text-caption font-medium text-[var(--color-dark)]">
                        {ago}
                      </span>
                    )}
                    {dur && (
                      <span className="shrink-0 w-11 text-right font-pixel text-caption font-bold text-[var(--color-text-muted)] tabular-nums">{dur}</span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
});
