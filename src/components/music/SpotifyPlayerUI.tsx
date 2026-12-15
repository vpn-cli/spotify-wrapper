/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { AnimatePresence } from "motion/react";
import {
  useSpotifySession,
  usePlaylists,
  useBirthdayMix,
  useTrackSavedStatus,
  useRecentlyPlayed,
  usePlayerQueue,
} from "@/hooks/useSpotify";
import { useLikedTracks } from "@/hooks/useLikedTracks";
import { SearchResults } from "./SearchResults";
import { PlaylistDetail } from "./PlaylistDetail";
import { AlbumDetail } from "./AlbumDetail";
import { ArtistDetail } from "./ArtistDetail";
import { MixSection } from "./MixSection";
import { FrequenciesSection } from "./FrequenciesSection";
import { VibesSection } from "./VibesSection";
import { AddToPlaylistModal, CreatePlaylistModal, RemovePlaylistModal } from "./PlaylistModals";
import { MemoriesSection } from "./MemoriesSection";
import { MemoryEditorModal } from "./MemoryEditorModal";
import { QueueModal } from "./QueueModal";
import { usePlaylistMutations } from "@/hooks/usePlaylistMutations";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { isSpotifyMockMode } from "@/mocks/spotify/config";
import { LyricsView, LyricsViewHandle, doesLyricsOverlayCoverContent } from "./lyrics/LyricsView";
import { prefetchLyrics } from "./lyrics/useLyrics";
import { usePlaybackActions } from "./playback/usePlaybackActions";
import { NowPlayingPanel, MobileMiniPlayer, ProgressBarHandle } from "./now-playing";
import { PlayerHeader } from "./layout/PlayerHeader";
import { PlayerSidebar } from "./layout/PlayerSidebar";
import { MobileBottomNav } from "./layout/MobileBottomNav";
import { PlayerOverlays } from "./layout/PlayerOverlays";
import { HomeTab } from "./home/HomeTab";
import { PlaylistsTab } from "./tabs/PlaylistsTab";
import { LibraryTab } from "./tabs/LibraryTab";
import { RecentTab } from "./tabs/RecentTab";
import { PaletteBackground } from "./palette/PaletteBackground";
import { useRecoveryStatus } from "./hooks/useRecoveryStatus";
import { useRateLimitTimer } from "./hooks/useRateLimitTimer";
import { usePlayerStateSync } from "./hooks/usePlayerStateSync";
import { useMusicNavigation, TabType } from "./hooks/useMusicNavigation";
import { useIsMobile } from "@/hooks/useIsMobile";
import {
  OverlayStackProvider,
  useIsAppShellHidden,
  useIsBackgroundLocked,
  useOverlayActions,
} from "@/context/OverlayStackContext";
import { preloadResponsiveSheet } from "@/components/ui/ResponsiveSheet";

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
  return (
    <div
      aria-hidden={isAppShellHidden ? true : undefined}
      className="w-full h-[100dvh] flex flex-col text-[var(--color-dark)] font-sans relative overflow-hidden"
    >
      {children}
    </div>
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
  const isContentLocked = forceLocked || isBackgroundLocked;
  return (
    <div
      ref={columnRef}
      aria-hidden={isContentLocked ? true : undefined}
      style={isContentLocked ? LOCKED_CONTENT_STYLE : undefined}
      className="mw-content-column flex-1 min-w-0 overflow-y-auto p-3.5 sm:p-6 pb-8 lg:pb-6 custom-scrollbar flex flex-col gap-5 sm:gap-6 relative bg-[var(--color-light)]"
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
  const { data: sessionData, isError: sessionError } = useSpotifySession();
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
  const isShuffle = useSpotifyPlayerStore((s) => s.isShuffle);
  const queue = useSpotifyPlayerStore((s) => s.queue);
  const queueIndex = useSpotifyPlayerStore((s) => s.queueIndex);
  const setCurrentTrack = useSpotifyPlayerStore((s) => s.setCurrentTrack);
  const setDuration = useSpotifyPlayerStore((s) => s.setDuration);

  const progressBarRef = useRef<ProgressBarHandle>(null);
  const lyricsViewRef = useRef<LyricsViewHandle | null>(null);
  const miniCoverRef = useRef<HTMLDivElement | null>(null);
  const prepareMobileOpenRef = useRef<(() => void) | null>(null);
  const addToPlaylistReturnFocusRef = useRef<HTMLElement | null>(null);
  const contentColumnRef = useRef<HTMLDivElement | null>(null);

  const [showLyrics, setShowLyrics] = useState(false);
  const showLyricsRef = useRef(showLyrics);
  showLyricsRef.current = showLyrics;
  const [isMobilePlayerOpen, setIsMobilePlayerOpen] = useState(false);
  const [isSheetSettledOpen, setIsSheetSettledOpen] = useState(false);
  const isMobile = useIsMobile();
  const isMobileSheetBlocking = isMobile && isSheetSettledOpen;
  const shouldPauseAmbient = isMobile && (isSheetSettledOpen || showLyrics);

  useEffect(() => {
    onAmbientPausedChange?.(shouldPauseAmbient);
  }, [shouldPauseAmbient, onAmbientPausedChange]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const idleWin = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof idleWin.requestIdleCallback === "function") {
      const id = idleWin.requestIdleCallback(
        () => {
          void preloadResponsiveSheet();
        },
        { timeout: 1500 }
      );
      return () => idleWin.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => {
      void preloadResponsiveSheet();
    }, 300);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    return () => {
      onAmbientPausedChange?.(false);
    };
  }, [onAmbientPausedChange]);
  const handleOpenMobilePlayer = useCallback(() => {
    prepareMobileOpenRef.current?.();
    registerCloseWatcher('now-playing', () => setIsMobilePlayerOpen(false));
    setIsMobilePlayerOpen(true);
  }, [registerCloseWatcher]);
  const handleCloseLyrics = useCallback(() => setShowLyrics(false), []);
  const handleToggleLyrics = useCallback(() => {
    if (!showLyricsRef.current) {
      registerCloseWatcher('lyrics', () => setShowLyrics(false));
    }
    setShowLyrics((prev) => !prev);
  }, [registerCloseWatcher]);

  const handleNavigation = useCallback(() => {
    if (doesLyricsOverlayCoverContent()) setShowLyrics(false);
    setIsMobilePlayerOpen(false);
  }, []);

  const {
    activeTab, highlightedTab, selectedPlaylistId, selectedAlbumId, selectedArtistId, selectedVibeId, skipTransition, globalSearch,
    navigate, openPlaylist, openAlbum, openArtist, openVibe, handleSearchChange, handleClearSearch,
    handleBackFromPlaylist, handleBackFromAlbum, handleBackFromArtist, handleBackFromVibe, setSelectedPlaylistId,
  } = useMusicNavigation({ onNavigate: handleNavigation, scrollContainerRef: contentColumnRef });

  const lyricsTrackDisplay = useMemo(() => ({
    name: currentTrack?.name,
    artists: currentTrack?.artists ? currentTrack.artists.map((a: any) => a.name).join(', ') : '',
    art: currentTrack?.album?.images?.[0]?.url || (typeof currentTrack?.album?.images?.[0] === 'string' ? currentTrack.album.images[0] : null) || null,
  }), [currentTrack?.id]);

  // Modal States
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState<any>(null);
  const [removingPlaylist, setRemovingPlaylist] = useState<any>(null);
  const [addingTrackUri, setAddingTrackUri] = useState<string | null>(null);
  const [memoryEditorEntity, setMemoryEditorEntity] = useState<any>(null);
  const [memoryEditorType, setMemoryEditorType] = useState<'track' | 'artist' | 'playlist' | null>(null);
  const [memoryEditorMemoryId, setMemoryEditorMemoryId] = useState<string | null>(null);
  const [isQueueModalOpen, setIsQueueModalOpen] = useState(false);
  const [queueModalTab, setQueueModalTab] = useState<'queue' | 'recent'>('queue');
  const [selectedDevice] = useState<string>("");

  const { removeItems, reorderItems } = usePlaylistMutations();

  const handleExpandQueue = useCallback((tab: 'queue' | 'recent') => {
    setQueueModalTab(tab);
    setIsQueueModalOpen(true);
  }, []);

  const handleCreatePlaylist = useCallback(() => setIsCreatingPlaylist(true), []);
  const handleAddMemory = useCallback((entity: any, type: 'track' | 'artist' | 'playlist') => {
    setMemoryEditorEntity(entity);
    setMemoryEditorType(type);
  }, []);
  const handleAddToPlaylist = useCallback((uri: string) => {
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      addToPlaylistReturnFocusRef.current = document.activeElement;
    } else {
      addToPlaylistReturnFocusRef.current = null;
    }
    setAddingTrackUri(uri);
  }, []);

  const { data: playlists = [], error: playlistsError } = usePlaylists({ enabled: true });
  const { data: likedData, error: likedError } = useLikedTracks(0, 50, { enabled: activeTab === 'library' || activeTab === 'home' });
  const { data: birthdayMixTracks = [], error: mixError } = useBirthdayMix({ enabled: true });
  const { data: recentTracks = [], error: recentError } = useRecentlyPlayed({
    enabled: !currentTrack || activeTab === 'recent' || activeTab === 'home' || isQueueModalOpen,
  });
  const { data: playerQueueData } = usePlayerQueue({ enabled: !!token && isQueueModalOpen });

  const effectiveQueue = useMemo(() => {
    if (queue && queue.length > 0) return queue;
    if (playerQueueData?.queue && playerQueueData.queue.length > 0) {
      return playerQueueData.queue.map((t: any) => ({ track: t, contextUri: undefined }));
    }
    return [];
  }, [queue, playerQueueData]);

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

  const { data: isSaved = false } = useTrackSavedStatus(currentTrack?.id);

  const {
    playTrack, playTracks, playPlaylist, playContextTrack, playQueueItem,
    togglePlay, nextTrack, prevTrack, toggleShuffle, toggleRepeat,
    toggleSaveTrack, handleAddToQueue, userPausedRef,
  } = usePlaybackActions({
    selectedDevice, setRecoveryError, birthdayMixTracks,
    likedTracks: likedData?.tracks, recentTracks, isSaved, effectiveQueue,
  });

  const rateLimitTimer = useRateLimitTimer([playlistsError, mixError, likedError, recentError]);

  const { getPositionMs, handleSeek, handleDragSeek } = usePlayerStateSync({
    progressBarRef, lyricsViewRef, userPausedRef, selectedDevice,
  });

  // Prefetch lyrics for current and next track
  useEffect(() => {
    if (currentTrack?.id) {
      prefetchLyrics(currentTrack.id, currentTrack.name, currentTrack.artists?.[0]?.name || currentTrack.artist);
    }
    if (effectiveQueue && effectiveQueue.length > 0 && queueIndex < effectiveQueue.length - 1) {
      const nextTrackItem = effectiveQueue[queueIndex + 1]?.track;
      if (nextTrackItem?.id) {
        prefetchLyrics(nextTrackItem.id, nextTrackItem.name, nextTrackItem.artists?.[0]?.name || nextTrackItem.artist);
      }
    }
  }, [currentTrack?.id, currentTrack?.name, currentTrack?.artists, currentTrack?.artist, effectiveQueue, queueIndex]);

  return (
    <>
      <PaletteBackground currentTrack={currentTrack} effectiveQueue={effectiveQueue} queueIndex={queueIndex} />

      <div className="relative z-(--z-content) flex flex-col h-full w-full flex-1 min-h-0">
        <PlayerOverlays
          isReconnecting={isReconnecting} recoveryError={recoveryError}
          onDismissRecoveryError={handleDismissRecoveryError} isSessionExpired={isSessionExpired} token={token}
          onGoHome={onGoHome}
        />

        <PlayerHeader
          onGoHome={onGoHome} searchQuery={globalSearch}
          onSearchChange={handleSearchChange} onClearSearch={handleClearSearch}
          isInert={isMobileSheetBlocking}
        />

        {/* Main Body */}
        <div className="flex flex-1 overflow-hidden min-h-0 relative">
          <PlayerSidebar
            activeTab={highlightedTab ?? ""} onNavigate={navigate}
            onOpenPlaylist={openPlaylist} onCreatePlaylist={handleCreatePlaylist}
          />

          {/* Main Content Area */}
          <LockedContentColumn columnRef={contentColumnRef} forceLocked={isMobileSheetBlocking}>
            <div
              key={`${activeTab}-${selectedPlaylistId || ''}-${selectedAlbumId || ''}-${selectedArtistId || ''}-${selectedVibeId || ''}`}
              className={`${skipTransition ? '' : 'mw-view-enter '}flex flex-col gap-6 flex-1 min-h-0`}
            >
              {activeTab === 'home' && (
              <HomeTab
                token={token} onNavigate={navigate} onOpenPlaylist={openPlaylist}
                playTrack={playTrack} playTracks={playTracks} togglePlay={togglePlay}
              />
            )}

            {activeTab === 'playlists' && (
              selectedPlaylistId ? (
                <PlaylistDetail
                  playlistId={selectedPlaylistId} onBack={handleBackFromPlaylist}
                  onEdit={() => { const p = playlists.find((pl: any) => pl.id === selectedPlaylistId); if (p) setEditingPlaylist(p); }}
                  onRemove={() => { const p = playlists.find((pl: any) => pl.id === selectedPlaylistId); if (p) setRemovingPlaylist(p); }}
                  onPlayPlaylist={(uri, tracks) => playPlaylist(uri, tracks)}
                  onPlayTrack={(uri, contextUri, track, tracksList) => contextUri ? playContextTrack(contextUri, uri, tracksList) : playTrack(uri, undefined, track)}
                  onAddToQueue={handleAddToQueue} onAddToPlaylist={handleAddToPlaylist}
                  onRemoveFromPlaylist={async (uri) => { if (selectedPlaylistId) await removeItems.mutateAsync({ playlistId: selectedPlaylistId, uri }); }}
                  onAddMemory={handleAddMemory}
                  onReorder={async (start, end) => { if (selectedPlaylistId) await reorderItems.mutateAsync({ playlistId: selectedPlaylistId, range_start: start, insert_before: end > start ? end + 1 : end }); }}
                  onShufflePlay={async (uri, tracks) => { if (!isShuffle) await toggleShuffle(); playPlaylist(uri, tracks); }}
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
                playTrack={playTrack} playTracks={playTracks} onAddToQueue={handleAddToQueue}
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
                onAddMemory={(entity, type) => { setMemoryEditorEntity(entity); setMemoryEditorType(type); setMemoryEditorMemoryId(null); }}
                rateLimitTimer={rateLimitTimer}
              />
            )}

            {activeTab === 'memories' && (
              <MemoriesSection
                onPlayTrack={playTrack} onPlayPlaylist={playPlaylist} onAddToQueue={handleAddToQueue}
                onAddToPlaylist={handleAddToPlaylist} onClickArtist={openArtist} onClickPlaylist={openPlaylist}
                onEditMemory={(entity, type, memoryId) => { setMemoryEditorEntity(entity); setMemoryEditorType(type); setMemoryEditorMemoryId(memoryId || null); }}
              />
            )}

            {activeTab === 'search' && (
              <div className="flex flex-col h-full">
                <SearchResults
                  query={debouncedSearch} onPlayTrack={playTrack} onAddToQueue={handleAddToQueue}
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
                onShufflePlay={async (uri) => { if (!isShuffle) await toggleShuffle(); playPlaylist(uri); }}
              />
            )}

            {activeTab === 'artist' && selectedArtistId && (
              <ArtistDetail
                artistId={selectedArtistId} onBack={handleBackFromArtist}
                onClickAlbum={openAlbum} onPlayTrack={(uri, contextUri, track) => contextUri ? playContextTrack(contextUri, uri) : playTrack(uri, undefined, track)}
                onAddToQueue={handleAddToQueue} onAddToPlaylist={handleAddToPlaylist}
                onAddMemory={(entity, type) => { setMemoryEditorEntity(entity); setMemoryEditorType(type); setMemoryEditorMemoryId(null); }}
              />
            )}
            </div>
          </LockedContentColumn>

          {/* Right Sidebar (Desktop) & Full-Screen Sheet (Mobile) */}
          <NowPlayingPanel
            progressBarRef={progressBarRef} showLyrics={showLyrics} onToggleLyrics={handleToggleLyrics}
            isSaved={isSaved} toggleSaveTrack={toggleSaveTrack} getPositionMs={getPositionMs}
            onSeek={handleSeek} onDragSeek={handleDragSeek} token={token} togglePlay={togglePlay}
            prevTrack={prevTrack} nextTrack={nextTrack} toggleShuffle={toggleShuffle}
            toggleRepeat={toggleRepeat} onExpandQueue={handleExpandQueue} playQueueItem={playQueueItem}
            playTrack={playTrack} playContextTrack={playContextTrack} handleAddToQueue={handleAddToQueue}
            onAddToPlaylist={handleAddToPlaylist} onAddMemory={handleAddMemory}
            onOpenArtist={(id) => { setIsMobilePlayerOpen(false); openArtist(id); }}
            onOpenAlbum={(id) => { setIsMobilePlayerOpen(false); openAlbum(id); }}
            isMobileOpen={isMobilePlayerOpen}
            onMobileClose={() => setIsMobilePlayerOpen(false)}
            miniCoverRef={miniCoverRef}
            prepareOpenRef={prepareMobileOpenRef}
            onSheetSettledOpenChange={setIsSheetSettledOpen}
          />

          {/* Lyrics View Overlay */}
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
        </div>

        {/* Mobile Mini Player & Bottom Navigation */}
        <MobileMiniPlayer
          onOpen={handleOpenMobilePlayer}
          togglePlay={togglePlay}
          isSaved={isSaved}
          toggleSaveTrack={toggleSaveTrack}
          getPositionMs={getPositionMs}
          coverRef={miniCoverRef}
          isInert={isMobileSheetBlocking}
        />
        <MobileBottomNav
          activeTab={highlightedTab ?? ""}
          onNavigate={navigate}
          onOpenPlaylist={openPlaylist}
          onCreatePlaylist={handleCreatePlaylist}
          isInert={isMobileSheetBlocking}
        />

        <QueueModal
          isOpen={isQueueModalOpen} onClose={() => setIsQueueModalOpen(false)} initialTab={queueModalTab}
          onPlayTrack={(uri, contextUri, track) => contextUri ? playContextTrack(contextUri, uri) : playTrack(uri, undefined, track)}
          canAddToPlaylist
          playQueueItem={playQueueItem}
        />

        <MemoryEditorModal
          isOpen={!!memoryEditorEntity || !!memoryEditorMemoryId}
          onClose={() => { setMemoryEditorEntity(null); setMemoryEditorType(null); setMemoryEditorMemoryId(null); }}
          entity={memoryEditorEntity} entityType={memoryEditorType} memoryId={memoryEditorMemoryId}
        />

        <AddToPlaylistModal
          trackUri={addingTrackUri}
          onClose={() => setAddingTrackUri(null)}
          finalFocus={addToPlaylistReturnFocusRef}
        />
        <CreatePlaylistModal isOpen={isCreatingPlaylist} onClose={() => setIsCreatingPlaylist(false)} />
        <CreatePlaylistModal isOpen={Boolean(editingPlaylist)} onClose={() => setEditingPlaylist(null)} playlistToEdit={editingPlaylist} />
        <RemovePlaylistModal
          playlist={removingPlaylist}
          onClose={() => setRemovingPlaylist(null)}
          onComplete={() => {
            if (removingPlaylist && selectedPlaylistId === removingPlaylist.id) {
              setSelectedPlaylistId(null);
            }
          }}
        />
      </div>
    </>
  );
}
