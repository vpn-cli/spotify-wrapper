/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { ViewTransition, createContext, useContext, useEffect, useLayoutEffect, useState, useMemo, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence } from "motion/react";
import {
  useSpotifySession,
  usePlaylists,
  useBirthdayMix,
  useRecentlyPlayed,
} from "@/hooks/useSpotify";
import { useLikedTracks } from "@/hooks/useLikedTracks";
import { MusicModalsHost, preloadMusicModals } from "./MusicModalsHost";
import { usePlaylistMutations } from "@/hooks/usePlaylistMutations";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { useMusicModalsStore } from "@/store/useMusicModalsStore";
import { isSpotifyMockMode } from "@/mocks/spotify/config";
import type { LyricsViewHandle } from "./lyrics/LyricsView";
import { doesLyricsOverlayCoverContent } from "./lyrics/lyricsOverlayLayout";
import { prefetchLyrics } from "./lyrics/useLyrics";
import { usePlaybackActions } from "./playback/usePlaybackActions";
import { NowPlayingPanel, MobileMiniPlayer, ProgressBarHandle } from "./now-playing";
import { PlayerHeader } from "./layout/PlayerHeader";
import { PlayerSidebar } from "./layout/PlayerSidebar";
import { MobileBottomNav } from "./layout/MobileBottomNav";
import { PlayerOverlays } from "./layout/PlayerOverlays";
import { HomeTab } from "./home/HomeTab";
import { PaletteBackground } from "./palette/PaletteBackground";
import { FeedbackToast } from "./FeedbackToast";
import { LikeConfetti } from "./LikeConfetti";
import { RowIconSprite } from "./icons/RowIconSprite";
import { useConfettiStore } from "@/store/confettiStore";
import { useDelegatedRowGestures } from "@/lib/motion/useDelegatedRowGestures";

// Detail pages: on phones, forward slides the new page in from the right and Back reverses it.
// Navigations without a type (desktop) keep the original fade.
const DETAIL_ENTER = { [NAV_FORWARD]: "mw-vt-enter-fwd", [NAV_BACK]: "mw-vt-enter-back", default: "mw-vt-enter" };
const DETAIL_EXIT = { [NAV_FORWARD]: "mw-vt-exit-fwd", [NAV_BACK]: "mw-vt-exit-back", default: "mw-vt-exit" };

function ConfettiHost() {
  const burst = useConfettiStore((s) => s.burst);
  useDelegatedRowGestures();
  if (!burst) return null;
  return <LikeConfetti />;
}
import { useRecoveryStatus } from "./hooks/useRecoveryStatus";
import { useRateLimitTimer } from "./hooks/useRateLimitTimer";
import { usePlayerStateSync } from "./hooks/usePlayerStateSync";
import { useMusicNavigation, TabType, NAV_FORWARD, NAV_BACK } from "./hooks/useMusicNavigation";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useSleepTimer } from "./hooks/useSleepTimer";
import { useSongInTabTitle } from "./hooks/useSongInTabTitle";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useKeepScreenOn } from "@/hooks/useKeepScreenOn";
import {
  OverlayStackProvider,
  useIsAppShellHidden,
  useIsAppShellInert,
  useIsBackgroundLocked,
  useIsContentInert,
  useOverlayActions,
  useOverlayLayer,
} from "@/context/OverlayStackContext";
import { preloadResponsiveSheet } from "@/components/ui/ResponsiveSheet";
import { CushionClipDefs } from "./CushionShape";
import { DETAIL_STICKY_SLOT_ID } from "./DetailStickyBar";
import { lazyView } from "@/lib/lazyView";

function TabLoadingSkeleton() {
  return (
    <div className="flex flex-col gap-4 py-2 animate-pulse" aria-busy="true" aria-label="Loading view">
      <div className="h-8 w-44 rounded-xl bg-[var(--color-muted)]/25" />
      <div className="h-24 w-full rounded-2xl bg-[var(--color-muted)]/20" />
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="h-28 rounded-2xl bg-[var(--color-muted)]/20" />
        <div className="h-28 rounded-2xl bg-[var(--color-muted)]/20" />
        <div className="h-28 rounded-2xl bg-[var(--color-muted)]/20 hidden sm:block" />
      </div>
    </div>
  );
}

const SearchResults = lazyView(
  dynamic(() => import("./SearchResults").then((m) => m.SearchResults), { loading: () => <TabLoadingSkeleton /> }),
  () => import("./SearchResults").then((m) => m.SearchResults)
);
const PlaylistDetail = lazyView(
  dynamic(() => import("./PlaylistDetail").then((m) => m.PlaylistDetail), { loading: () => <TabLoadingSkeleton /> }),
  () => import("./PlaylistDetail").then((m) => m.PlaylistDetail)
);
const AlbumDetail = lazyView(
  dynamic(() => import("./AlbumDetail").then((m) => m.AlbumDetail), { loading: () => <TabLoadingSkeleton /> }),
  () => import("./AlbumDetail").then((m) => m.AlbumDetail)
);
const ArtistDetail = lazyView(
  dynamic(() => import("./ArtistDetail").then((m) => m.ArtistDetail), { loading: () => <TabLoadingSkeleton /> }),
  () => import("./ArtistDetail").then((m) => m.ArtistDetail)
);
const MixSection = lazyView(
  dynamic(() => import("./MixSection").then((m) => m.MixSection), { loading: () => <TabLoadingSkeleton /> }),
  () => import("./MixSection").then((m) => m.MixSection)
);
const FrequenciesSection = lazyView(
  dynamic(() => import("./FrequenciesSection").then((m) => m.FrequenciesSection), { loading: () => <TabLoadingSkeleton /> }),
  () => import("./FrequenciesSection").then((m) => m.FrequenciesSection)
);
const VibesSection = lazyView(
  dynamic(() => import("./VibesSection").then((m) => m.VibesSection), { loading: () => <TabLoadingSkeleton /> }),
  () => import("./VibesSection").then((m) => m.VibesSection)
);
const MemoriesSection = lazyView(
  dynamic(() => import("./MemoriesSection").then((m) => m.MemoriesSection), { loading: () => <TabLoadingSkeleton /> }),
  () => import("./MemoriesSection").then((m) => m.MemoriesSection)
);
const PlaylistsTab = lazyView(
  dynamic(() => import("./tabs/PlaylistsTab").then((m) => m.PlaylistsTab), { loading: () => <TabLoadingSkeleton /> }),
  () => import("./tabs/PlaylistsTab").then((m) => m.PlaylistsTab)
);
const LibraryTab = lazyView(
  dynamic(() => import("./tabs/LibraryTab").then((m) => m.LibraryTab), { loading: () => <TabLoadingSkeleton /> }),
  () => import("./tabs/LibraryTab").then((m) => m.LibraryTab)
);
const RecentTab = lazyView(
  dynamic(() => import("./tabs/RecentTab").then((m) => m.RecentTab), { loading: () => <TabLoadingSkeleton /> }),
  () => import("./tabs/RecentTab").then((m) => m.RecentTab)
);
const LyricsView = lazyView(
  dynamic(() => import("./lyrics/LyricsView").then((m) => m.LyricsView), { ssr: false, loading: () => <LyricsLoadingLayer /> }),
  () => import("./lyrics/LyricsView").then((m) => m.LyricsView)
);

const CloseLyricsContext = createContext<() => void>(() => {});

/**
 * Lyrics is open from the tap, but its code may still load. Until it mounts, this layer is the top one,
 * so Escape closes Lyrics and not the Now Playing sheet under it. Android Back already does that: the
 * tap registers the 'lyrics' close watcher. Escape must take that watcher away, because LyricsView,
 * which does it later, never mounted.
 */
function LyricsLoadingLayer() {
  const closeLyrics = useContext(CloseLyricsContext);
  const { unregisterCloseWatcher } = useOverlayActions();
  const { isTopLayer } = useOverlayLayer("lyrics-loading", true);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !isTopLayer()) return;
      e.preventDefault();
      unregisterCloseWatcher("lyrics");
      closeLyrics();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeLyrics, isTopLayer, unregisterCloseWatcher]);
  return null;
}

const LAZY_VIEWS = [
  PlaylistsTab,
  MixSection,
  MemoriesSection,
  VibesSection,
  LibraryTab,
  FrequenciesSection,
  RecentTab,
  PlaylistDetail,
  AlbumDetail,
  ArtistDetail,
  SearchResults,
  LyricsView,
];

function preloadLazyViews() {
  // A view whose code did not come keeps its placeholder, and asks again when it opens.
  for (const view of LAZY_VIEWS) view.preload().catch(() => {});
}

const LOCKED_CONTENT_STYLE: React.CSSProperties = {
  touchAction: "none",
  overscrollBehavior: "none",
};

export interface SpotifyPlayerUIProps {
  onGoHome?: () => void;
  onAmbientPausedChange?: (paused: boolean) => void;
}

function AppShellFrame({ children }: { children: React.ReactNode }) {
  const isAppShellHidden = useIsAppShellHidden();
  const isAppShellInert = useIsAppShellInert();
  return (
    <div
      inert={isAppShellInert ? true : undefined}
      aria-hidden={isAppShellHidden ? true : undefined}
      className="w-full h-[100dvh] flex flex-col text-[var(--color-dark)] font-sans relative overflow-hidden"
    >
      {children}
    </div>
  );
}

function ScrollRestorer({
  columnRef,
  pendingScrollTop,
  navVersion,
}: {
  columnRef: React.RefObject<HTMLDivElement | null>;
  pendingScrollTop: number;
  navVersion: number;
}) {
  const lastVersionRef = useRef(0);
  useLayoutEffect(() => {
    if (lastVersionRef.current === navVersion) return;
    lastVersionRef.current = navVersion;
    if (columnRef.current) {
      columnRef.current.scrollTop = pendingScrollTop;
    }
  }, [columnRef, pendingScrollTop, navVersion]);
  return null;
}

/**
 * PR-29: the place of the detail pages' sticky bar. It lies over the top of the content column, so
 * the bar moves no content. It follows the column's inert and hidden states.
 */
function DetailStickySlot() {
  const isBackgroundLocked = useIsBackgroundLocked();
  const isContentInert = useIsContentInert();
  return (
    <div
      id={DETAIL_STICKY_SLOT_ID}
      inert={isContentInert ? true : undefined}
      aria-hidden={isBackgroundLocked ? true : undefined}
      className="lg:hidden absolute inset-x-0 top-0 h-0 z-(--z-content)"
    />
  );
}

function LockedContentColumn({
  columnRef,
  forceLocked,
  children,
}: {
  columnRef: React.RefObject<HTMLDivElement | null>;
  forceLocked: boolean;
  children: React.ReactNode;
}) {
  const isBackgroundLocked = useIsBackgroundLocked();
  const isContentInert = useIsContentInert();
  const isContentLocked = forceLocked || isBackgroundLocked;
  return (
    <div
      ref={columnRef}
      inert={isContentInert ? true : undefined}
      aria-hidden={isContentLocked ? true : undefined}
      style={isContentLocked ? LOCKED_CONTENT_STYLE : undefined}
      // max-lg:overflow-x-hidden: the tab slide (8px from the right) must not let a phone scroll sideways.
      className="mw-content-column flex-1 min-w-0 overflow-y-auto max-lg:overflow-x-hidden px-3.5 pt-[var(--mobile-page-top)] sm:p-6 pb-8 lg:pb-6 custom-scrollbar flex flex-col gap-[var(--mobile-section-gap)] sm:gap-6 relative bg-[var(--color-light)]"
    >
      {children}
    </div>
  );
}

export default function SpotifyPlayerUI(props: SpotifyPlayerUIProps) {
  return (
    <OverlayStackProvider>
      <AppShellFrame>
        <SpotifyPlayerUIInner {...props} />
      </AppShellFrame>
    </OverlayStackProvider>
  );
}

function SpotifyPlayerUIInner({ onGoHome, onAmbientPausedChange }: SpotifyPlayerUIProps) {
  const { registerCloseWatcher } = useOverlayActions();
  const { data: sessionData, isPending: isSessionPending, isError: sessionError } = useSpotifySession();
  const token = sessionData?.accessToken || null;

  const {
    isReconnecting,
    recoveryError,
    setRecoveryError,
    handleDismissRecoveryError,
    isSessionExpired,
  } = useRecoveryStatus({ sessionError: Boolean(sessionError) });

  const currentTrack = useSpotifyPlayerStore((s) => s.currentTrack);
  const isPaused = useSpotifyPlayerStore((s) => s.isPaused);
  const queue = useSpotifyPlayerStore((s) => s.queue);
  const queueIndex = useSpotifyPlayerStore((s) => s.queueIndex);
  const setCurrentTrack = useSpotifyPlayerStore((s) => s.setCurrentTrack);
  const setDuration = useSpotifyPlayerStore((s) => s.setDuration);

  const progressBarRef = useRef<ProgressBarHandle>(null);
  const lyricsViewRef = useRef<LyricsViewHandle | null>(null);
  const miniCoverRef = useRef<HTMLDivElement | null>(null);
  const miniTriggerRef = useRef<HTMLButtonElement | null>(null);
  const prepareMobileOpenRef = useRef<(() => void) | null>(null);
  const contentColumnRef = useRef<HTMLDivElement | null>(null);

  const [showLyrics, setShowLyrics] = useState(false);
  const showLyricsRef = useRef(showLyrics);
  showLyricsRef.current = showLyrics;
  const [isMobilePlayerOpen, setIsMobilePlayerOpen] = useState(false);
  const [isNowPlayingMounted, setIsNowPlayingMounted] = useState(false);
  const isMobilePlayerOpenRef = useRef(isMobilePlayerOpen);
  isMobilePlayerOpenRef.current = isMobilePlayerOpen;
  const [isSheetSettledOpen, setIsSheetSettledOpen] = useState(false);
  const isMobile = useIsMobile();
  const shouldPauseAmbient = isMobile && (isSheetSettledOpen || showLyrics);

  useEffect(() => {
    onAmbientPausedChange?.(shouldPauseAmbient);
  }, [shouldPauseAmbient, onAmbientPausedChange]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (typeof process !== "undefined" && process.env.VITEST) return;
    let rafId: number | null = null;
    let timerId: number | null = null;
    const triggerPreload = () => {
      setIsNowPlayingMounted(true);
      void preloadResponsiveSheet();
      void preloadMusicModals();
      preloadLazyViews();
    };
    if (typeof window.requestAnimationFrame === "function") {
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        timerId = window.setTimeout(triggerPreload, 0);
      });
    } else {
      timerId = window.setTimeout(triggerPreload, 0);
    }
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, []);

  useEffect(() => {
    return () => {
      onAmbientPausedChange?.(false);
    };
  }, [onAmbientPausedChange]);
  const handlePressStartMobilePlayer = useCallback(() => {
    setIsNowPlayingMounted(true);
  }, []);
  const handleOpenMobilePlayer = useCallback(() => {
    if (isMobilePlayerOpenRef.current) return;
    isMobilePlayerOpenRef.current = true;
    prepareMobileOpenRef.current?.();
    registerCloseWatcher('now-playing', () => {
      isMobilePlayerOpenRef.current = false;
      setIsMobilePlayerOpen(false);
    });
    setIsMobilePlayerOpen(true);
  }, [registerCloseWatcher]);
  const handleCloseMobilePlayer = useCallback(() => {
    isMobilePlayerOpenRef.current = false;
    setIsMobilePlayerOpen(false);
  }, []);
  const handleCloseLyrics = useCallback(() => setShowLyrics(false), []);
  const handleToggleLyrics = useCallback(() => {
    if (!showLyricsRef.current) {
      registerCloseWatcher('lyrics', () => setShowLyrics(false));
    }
    setShowLyrics((prev) => !prev);
  }, [registerCloseWatcher]);

  const handleNavigation = useCallback(() => {
    if (doesLyricsOverlayCoverContent()) setShowLyrics(false);
    isMobilePlayerOpenRef.current = false;
    setIsMobilePlayerOpen(false);
  }, []);

  const {
    activeTab, highlightedTab, selectedPlaylistId, selectedAlbumId, selectedArtistId, selectedVibeId, skipTransition, tabDirection, pendingScrollTop, navVersion, globalSearch,
    navigate, openPlaylist, openAlbum, openArtist, openVibe, handleSearchChange, handleClearSearch,
    handleBackFromPlaylist, handleBackFromAlbum, handleBackFromArtist, handleBackFromVibe, setSelectedPlaylistId,
  } = useMusicNavigation({ onNavigate: handleNavigation, scrollContainerRef: contentColumnRef });
  const selectedPlaylistIdRef = useRef(selectedPlaylistId);
  selectedPlaylistIdRef.current = selectedPlaylistId;
  // The Hello Kitty sticker in the phone header: the same call as the Home tab of the bottom bar (PR-39).
  const goToHomeTab = useCallback(() => navigate('home'), [navigate]);

  const handleOpenArtistFromPlayer = useCallback(
    (id: string) => {
      const fromOverlay = isMobile && (isMobilePlayerOpenRef.current || showLyricsRef.current);
      isMobilePlayerOpenRef.current = false;
      setIsMobilePlayerOpen(false);
      openArtist(id, null, { skipTransition: fromOverlay });
    },
    [isMobile, openArtist]
  );
  const handleOpenAlbumFromPlayer = useCallback(
    (id: string) => {
      const fromOverlay = isMobile && (isMobilePlayerOpenRef.current || showLyricsRef.current);
      isMobilePlayerOpenRef.current = false;
      setIsMobilePlayerOpen(false);
      openAlbum(id, null, { skipTransition: fromOverlay });
    },
    [isMobile, openAlbum]
  );

  const [supportsViewTransition, setSupportsViewTransition] = useState(true);
  useEffect(() => {
    setSupportsViewTransition(
      typeof document !== "undefined" && typeof document.startViewTransition === "function"
    );
  }, []);

  const lyricsTrackDisplay = useMemo(() => ({
    name: currentTrack?.name,
    artists: currentTrack?.artists ? currentTrack.artists.map((a: any) => a.name).join(', ') : '',
    durationMs: currentTrack?.duration_ms,
    art: currentTrack?.album?.images?.[0]?.url || (typeof currentTrack?.album?.images?.[0] === 'string' ? currentTrack.album.images[0] : null) || null,
  }), [currentTrack?.id]);

  const [selectedDevice] = useState<string>("");

  const { removeItems, reorderItems } = usePlaylistMutations();

  const handleExpandQueue = useCallback((tab: 'queue' | 'recent') => {
    useMusicModalsStore.getState().openQueueModal(tab);
  }, []);

  const handleCreatePlaylist = useCallback(() => {
    useMusicModalsStore.getState().openCreatePlaylist();
  }, []);
  const handleAddMemory = useCallback((entity: any, type: 'track' | 'artist' | 'playlist') => {
    useMusicModalsStore.getState().openMemoryEditor(entity, type, null);
  }, []);
  const handleEditMemory = useCallback(
    (entity: any, type: 'track' | 'artist' | 'playlist', memoryId?: string) => {
      useMusicModalsStore.getState().openMemoryEditor(entity, type, memoryId || null);
    },
    []
  );
  const handleAddToPlaylist = useCallback((uri: string) => {
    useMusicModalsStore.getState().openAddToPlaylist(uri);
  }, []);
  const handlePlaylistRemoved = useCallback(
    (removedId: string) => {
      if (selectedPlaylistIdRef.current === removedId) {
        setSelectedPlaylistId(null);
      }
    },
    [setSelectedPlaylistId]
  );

  const { data: playlists = [], error: playlistsError } = usePlaylists({ enabled: true });
  const selectedPlaylist = playlists.find((pl: any) => pl.id === selectedPlaylistId);
  const { data: likedData, error: likedError } = useLikedTracks(0, 50, { enabled: activeTab === 'library' || activeTab === 'home' });
  const { data: birthdayMixTracks = [], error: mixError } = useBirthdayMix({ enabled: true });
  const { data: recentTracks = [], error: recentError } = useRecentlyPlayed({
    enabled: !currentTrack || activeTab === 'recent' || activeTab === 'home',
  });
  const effectiveQueue = queue;

  // Clear stale persisted mock tracks when running in live Spotify mode,
  // and auto-load last played track from Spotify if player cache is empty.
  useEffect(() => {
    const mockMode = isSpotifyMockMode();
    if (!mockMode && currentTrack?.id?.startsWith?.('track_mock_')) {
      setCurrentTrack(null);
      return;
    }
    if (!currentTrack && recentTracks.length > 0) {
      const candidate = recentTracks.find(
        (item: any) =>
          item?.track &&
          (mockMode || !item.track.id?.startsWith?.('track_mock_')),
      )?.track;
      if (candidate) {
        setCurrentTrack(candidate);
        if (candidate.duration_ms) setDuration(candidate.duration_ms);
      }
    }
  }, [currentTrack, recentTracks, setCurrentTrack, setDuration]);

  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(globalSearch), 500);
    return () => clearTimeout(t);
  }, [globalSearch]);

  const {
    playTrack, playTracks, playPlaylist, playContextTrack, playQueueItem,
    togglePlay, nextTrack, prevTrack, toggleShuffle, toggleRepeat,
    toggleSaveTrack, handleAddToQueue, userPausedRef,
  } = usePlaybackActions({
    selectedDevice, setRecoveryError, birthdayMixTracks,
    likedTracks: likedData?.tracks, recentTracks, effectiveQueue,
  });

  const handleShufflePlay = useCallback(
    (uri: string, tracks?: any[]) => {
      useSpotifyPlayerStore.getState().setIsShuffle(true);
      return playPlaylist(uri, tracks);
    },
    [playPlaylist]
  );

  const handleModalPlayTrack = useCallback(
    (uri: string, contextUri?: string, track?: any) =>
      contextUri ? playContextTrack(contextUri, uri) : playTrack(uri, undefined, track),
    [playContextTrack, playTrack]
  );

  const rateLimitTimer = useRateLimitTimer([playlistsError, mixError, likedError, recentError]);

  const { getPositionMs, handleSeek, handleDragSeek } = usePlayerStateSync({
    progressBarRef, lyricsViewRef, userPausedRef, selectedDevice,
  });

  useKeepScreenOn(!isPaused && (showLyrics || (isMobile && isMobilePlayerOpen)));
  useSleepTimer(getPositionMs);
  useSongInTabTitle();
  useKeyboardShortcuts({
    togglePlay,
    nextTrack,
    prevTrack,
    seekBy: (ms) => {
      const { currentTrack: song, duration } = useSpotifyPlayerStore.getState();
      if (song && duration > 0) handleSeek(Math.min(Math.max(0, getPositionMs() + ms), duration - 1000));
    },
    focusSearch: () => {
      const field = document.getElementById("global-search") as HTMLInputElement | null;
      field?.focus();
      field?.select();
    },
  });

  // Prefetch lyrics for current and next track
  useEffect(() => {
    if (currentTrack?.id) {
      prefetchLyrics(currentTrack.id, currentTrack.name, currentTrack.artists?.[0]?.name || currentTrack.artist, false, currentTrack.duration_ms);
    }
    if (effectiveQueue && effectiveQueue.length > 0 && queueIndex < effectiveQueue.length - 1) {
      const nextTrackItem = effectiveQueue[queueIndex + 1]?.track;
      if (nextTrackItem?.id) {
        prefetchLyrics(nextTrackItem.id, nextTrackItem.name, nextTrackItem.artists?.[0]?.name || nextTrackItem.artist, false, nextTrackItem.duration_ms);
      }
    }
  }, [currentTrack?.id, currentTrack?.name, currentTrack?.artists, currentTrack?.artist, effectiveQueue, queueIndex]);

  return (
    <>
      <CushionClipDefs />
      <PaletteBackground currentTrack={currentTrack} effectiveQueue={effectiveQueue} queueIndex={queueIndex} />

      <div className="relative z-(--z-content) flex flex-col h-full w-full flex-1 min-h-0">
        <PlayerOverlays
          isReconnecting={isReconnecting} recoveryError={recoveryError}
          onDismissRecoveryError={handleDismissRecoveryError} isSessionExpired={isSessionExpired}
          isSessionPending={Boolean(isSessionPending)} token={token}
          onGoHome={onGoHome}
        />

        <PlayerHeader
          onGoHome={onGoHome} onGoToHomeTab={goToHomeTab} searchQuery={globalSearch}
          onSearchChange={handleSearchChange} onClearSearch={handleClearSearch}
        />

        {/* Main Body */}
        <div className="flex flex-1 overflow-hidden min-h-0 relative">
          <PlayerSidebar
            activeTab={highlightedTab ?? ""} onNavigate={navigate}
            onOpenPlaylist={openPlaylist} onCreatePlaylist={handleCreatePlaylist}
          />

          {/* Main Content Area */}
          <LockedContentColumn columnRef={contentColumnRef} forceLocked={false}>
            <ScrollRestorer
              columnRef={contentColumnRef}
              pendingScrollTop={pendingScrollTop}
              navVersion={navVersion}
            />
            <ViewTransition
              key={`${selectedPlaylistId || ''}-${selectedAlbumId || ''}-${selectedArtistId || ''}-${selectedVibeId || ''}`}
              enter={skipTransition ? "none" : DETAIL_ENTER}
              exit={skipTransition ? "none" : DETAIL_EXIT}
              default="none"
            >
              <div
                key={activeTab}
                className={`${skipTransition && navVersion > 0 ? 'mw-tab-fade ' : (!supportsViewTransition && !skipTransition ? 'mw-view-fade-fallback ' : '')}flex flex-col gap-[var(--mobile-section-gap)] lg:gap-6 flex-1 min-h-0`}
                style={skipTransition && navVersion > 0 && tabDirection !== 0 ? ({ '--mw-tab-dx': `${tabDirection * 8}px` } as React.CSSProperties) : undefined}
              >
              {activeTab === 'home' && (
              <HomeTab
                token={token} onNavigate={navigate} onOpenPlaylist={openPlaylist}
                playTrack={playTrack} playTracks={playTracks} togglePlay={togglePlay}
                onAddToQueue={handleAddToQueue} onAddToPlaylist={handleAddToPlaylist}
                onAddMemory={(track) => handleAddMemory(track, 'track')}
              />
            )}

            {activeTab === 'playlists' && (
              selectedPlaylistId ? (
                <PlaylistDetail
                  playlistId={selectedPlaylistId} onBack={handleBackFromPlaylist}
                  onEdit={selectedPlaylist?.canEdit === false ? undefined : () => { if (selectedPlaylist) useMusicModalsStore.getState().openEditPlaylist(selectedPlaylist); }}
                  onRemove={() => { if (selectedPlaylist) useMusicModalsStore.getState().openRemovePlaylist(selectedPlaylist); }}
                  onPlayPlaylist={(uri, tracks) => playPlaylist(uri, tracks)}
                  onPlayTrack={(uri, contextUri, track, tracksList) => contextUri ? playContextTrack(contextUri, uri, tracksList) : playTrack(uri, undefined, track)}
                  onAddToQueue={handleAddToQueue} onAddToPlaylist={handleAddToPlaylist}
                  onRemoveFromPlaylist={(uri) => { if (selectedPlaylistId) removeItems.mutate({ playlistId: selectedPlaylistId, uri }); }}
                  onAddMemory={handleAddMemory}
                  onReorder={(rangeStart, insertBefore) => { if (selectedPlaylistId) reorderItems.mutate({ playlistId: selectedPlaylistId, range_start: rangeStart, insert_before: insertBefore }); }}
                  onShufflePlay={handleShufflePlay}
                />
              ) : (
                <PlaylistsTab
                  onOpenPlaylist={openPlaylist} onCreatePlaylist={handleCreatePlaylist} rateLimitTimer={rateLimitTimer}
                />
              )
            )}

            {activeTab === 'recent' && (
              <RecentTab
                playTrack={playTrack} onAddToQueue={handleAddToQueue} onAddToPlaylist={handleAddToPlaylist}
                onAddMemory={handleAddMemory} rateLimitTimer={rateLimitTimer}
              />
            )}

            {activeTab === 'library' && (
              <LibraryTab
                playTracks={playTracks} onAddToQueue={handleAddToQueue}
                onAddToPlaylist={handleAddToPlaylist} onAddMemory={handleAddMemory} rateLimitTimer={rateLimitTimer}
              />
            )}

            {activeTab === 'mix' && (
              <MixSection
                onPlayTrack={playTrack} onPlayTracks={playTracks} onAddToQueue={handleAddToQueue}
                onAddToPlaylist={handleAddToPlaylist} onClickArtist={openArtist} onClickPlaylist={openPlaylist}
                onAddMemory={handleAddMemory} rateLimitTimer={rateLimitTimer}
              />
            )}

            {activeTab === 'frequencies' && (
              <FrequenciesSection
                onPlayTrack={playTrack} onPlayTracks={playTracks} onAddToQueue={handleAddToQueue}
                onAddToPlaylist={handleAddToPlaylist} onClickArtist={openArtist} onAddMemory={handleAddMemory}
                rateLimitTimer={rateLimitTimer}
              />
            )}

            {activeTab === 'vibes' && (
              <VibesSection
                selectedVibeId={selectedVibeId}
                onOpenVibe={openVibe}
                onBackFromVibe={handleBackFromVibe}
                onPlayTrack={playTrack} onPlayTracks={playTracks} onAddToQueue={handleAddToQueue}
                onAddToPlaylist={handleAddToPlaylist} onClickArtist={openArtist}
                onAddMemory={handleAddMemory}
                rateLimitTimer={rateLimitTimer}
              />
            )}

            {activeTab === 'memories' && (
              <MemoriesSection
                onPlayTrack={playTrack} onPlayPlaylist={playPlaylist} onAddToQueue={handleAddToQueue}
                onAddToPlaylist={handleAddToPlaylist} onClickArtist={openArtist} onClickPlaylist={openPlaylist}
                onEditMemory={handleEditMemory}
              />
            )}

            {activeTab === 'search' && (
              <div className="flex flex-col h-full">
                <SearchResults
                  query={debouncedSearch} isPending={globalSearch.trim() !== debouncedSearch.trim()} onPlayTrack={playTrack} onAddToQueue={handleAddToQueue}
                  onAddToPlaylist={handleAddToPlaylist} onClickPlaylist={openPlaylist} onClickAlbum={openAlbum}
                  onClickArtist={openArtist} onAddMemory={handleAddMemory}
                />
              </div>
            )}

            {activeTab === 'album' && selectedAlbumId && (
              <AlbumDetail
                albumId={selectedAlbumId} onBack={handleBackFromAlbum}
                onPlayAlbum={playPlaylist} onPlayTrack={(uri, contextUri, track, tracksList) => contextUri ? playContextTrack(contextUri, uri, tracksList) : playTrack(uri, undefined, track)}
                onAddToQueue={handleAddToQueue} onAddToPlaylist={handleAddToPlaylist} onAddMemory={handleAddMemory}
                onShufflePlay={handleShufflePlay}
              />
            )}

            {activeTab === 'artist' && selectedArtistId && (
              <ArtistDetail
                artistId={selectedArtistId} onBack={handleBackFromArtist}
                onClickAlbum={openAlbum} onPlayTrack={(uri, contextUri, track, list) => contextUri ? playContextTrack(contextUri, uri) : playTrack(uri, undefined, track, list)}
                onAddToQueue={handleAddToQueue} onAddToPlaylist={handleAddToPlaylist}
                onAddMemory={(track) => handleAddMemory(track, 'track')}
              />
            )}
              </div>
            </ViewTransition>
          </LockedContentColumn>
          <DetailStickySlot />

          {/* Right Sidebar (Desktop) & Full-Screen Sheet (Mobile) */}
          {(!isMobile || isNowPlayingMounted || isMobilePlayerOpen) && (
            <NowPlayingPanel
              progressBarRef={progressBarRef} showLyrics={showLyrics} onToggleLyrics={handleToggleLyrics}
              toggleSaveTrack={toggleSaveTrack} getPositionMs={getPositionMs}
              onSeek={handleSeek} onDragSeek={handleDragSeek} token={token} togglePlay={togglePlay}
              prevTrack={prevTrack} nextTrack={nextTrack} toggleShuffle={toggleShuffle}
              toggleRepeat={toggleRepeat} onExpandQueue={handleExpandQueue} playQueueItem={playQueueItem}
              playTrack={playTrack} playContextTrack={playContextTrack} handleAddToQueue={handleAddToQueue}
              onAddToPlaylist={handleAddToPlaylist} onAddMemory={handleAddMemory}
              onOpenArtist={handleOpenArtistFromPlayer}
              onOpenAlbum={handleOpenAlbumFromPlayer}
              isMobileOpen={isMobilePlayerOpen}
              onMobileClose={handleCloseMobilePlayer}
              miniCoverRef={miniCoverRef}
              miniTriggerRef={miniTriggerRef}
              prepareOpenRef={prepareMobileOpenRef}
              onSheetSettledOpenChange={setIsSheetSettledOpen}
            />
          )}

          {/* Lyrics View Overlay */}
          <CloseLyricsContext.Provider value={handleCloseLyrics}>
          <AnimatePresence>
            {showLyrics && (
              <LyricsView
                key="lyrics-view"
                ref={lyricsViewRef}
                trackId={currentTrack?.id || null}
                trackDisplay={lyricsTrackDisplay}
                isPaused={isPaused}
                getPositionMs={getPositionMs}
                onSeek={handleSeek}
                onClose={handleCloseLyrics}
              />
            )}
          </AnimatePresence>
          </CloseLyricsContext.Provider>
        </div>

        {/* Mobile Mini Player & Bottom Navigation */}
        <MobileMiniPlayer
          onOpen={handleOpenMobilePlayer}
          onPressStart={handlePressStartMobilePlayer}
          togglePlay={togglePlay}
          toggleSaveTrack={toggleSaveTrack}
          getPositionMs={getPositionMs}
          coverRef={miniCoverRef}
          triggerRef={miniTriggerRef}
        />
        <MobileBottomNav
          activeTab={highlightedTab ?? ""}
          onNavigate={navigate}
          onOpenPlaylist={openPlaylist}
          onCreatePlaylist={handleCreatePlaylist}
        />

        <MusicModalsHost
          onPlayTrack={handleModalPlayTrack}
          playQueueItem={playQueueItem}
          onPlaylistRemoved={handlePlaylistRemoved}
          onOpenArtist={openArtist}
          onOpenAlbum={openAlbum}
        />

        <RowIconSprite />
        <FeedbackToast />
        <ConfettiHost />
      </div>
    </>
  );
}
