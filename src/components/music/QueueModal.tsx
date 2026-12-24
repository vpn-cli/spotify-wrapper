"use client";

import React, { useRef, useState } from 'react';
import { haptic } from '@/lib/haptics';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useRecentlyPlayed, usePlayerQueue } from '@/hooks/useSpotify';
import { useIsBelowBreakpoint } from '@/hooks/useIsBelowBreakpoint';
import { useIsTouchDevice } from '@/hooks/useIsTouchDevice';
import { ResponsiveSheet, type ResponsiveSheetHeaderProps } from '@/components/ui/ResponsiveSheet';
import { AddToPlaylistModal } from './PlaylistModals';
import { formatTime } from './playback/playbackHelpers';
import { playQueueItemGlobal } from './playback/globalPlaybackActions';
import { QUEUE_ROWS_SHOWN } from './playback/queueOrder';
import { MoreInQueue } from './MoreInQueue';
import {
  CloseIcon,
  SearchIcon,
  ShuffleIcon,
  MusicNoteIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  PlayIcon,
  PlusIcon,
  ClockIcon,
  FlowerIcon,
  GripIcon,
  ChevronRightIcon,
} from './icons';
import { StickerIcon } from './StickerIcon';
import { MomentSticker } from './MomentSticker';
import { MobileListRow } from './MobileListRow';
import { CountPop } from './motion/CountPop';
import { GlidePill } from './motion/GlidePill';
import { QueueAddButton } from './motion/QueueAddButton';
import { SongSwap } from './motion/SongSwap';
import { rowKeys, slideIn, useListMotion } from './motion/listMotion';
import { useOnChange } from './motion/useOnChange';
import { useRowDrag } from './motion/useRowDrag';
import { QueueNowCard } from './QueueNowCard';
import { formatCount } from '@/lib/plural';
import { formatDuration } from '@/lib/duration';
import { formatAgo } from '@/lib/relativeTime';

/** The three bars beside "Now playing". They move while a song plays, and stop while it is paused (PR-38). */
function QueuePlayingIcon() {
  const isPaused = useSpotifyPlayerStore((s) => s.isPaused);
  return (
    <span
      data-testid="queue-playing-icon"
      data-playing={isPaused ? 'false' : 'true'}
      className="mw-playing-icon text-[var(--color-dark)]"
      aria-hidden="true"
    >
      <span />
      <span />
      <span />
    </span>
  );
}

/** The Up Next and Recently Played tabs: pills on a soft track, the count in a round chip (round 3, Vipin 23 Dec 2026). */
const QUEUE_TAB_TRACK_CLASS = 'bg-[var(--color-light)] p-1 rounded-full border border-[var(--color-muted)]/70';
function queueTabClass(isSelected: boolean) {
  // The transition sits in each branch, next to the press shrink it eases (pressShrinks.test reads one string).
  return `relative rounded-full flex items-center justify-center gap-1.5 font-pixel font-bold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-dark)] duration-150 ${
    isSelected
      ? 'transition-[transform,scale,background-color,color,box-shadow] text-[var(--color-dark)]'
      : 'z-[1] transition-[transform,scale,background-color,color,box-shadow] text-[var(--color-text-muted)] hover:text-[var(--color-dark)] active:scale-95 motion-reduce:active:scale-100'
  }`;
}
/** The white pill behind the picked tab. It glides from tab to tab, under the words of the others (their z-[1]). */
const QUEUE_TAB_PILL_CLASS = 'bg-white shadow-[0_1px_0_var(--color-muted),0_2px_8px_rgb(0_0_0/0.08)]';
function queueCountChipClass(isSelected: boolean) {
  return `relative min-w-[22px] h-[22px] px-1.5 rounded-full leading-[22px] text-center ${
    isSelected
      ? 'bg-[var(--color-vibrant)] text-[var(--on-vibrant)]'
      : 'bg-white/80 text-[var(--color-dark)] border border-[var(--color-muted)]/70'
  }`;
}
/** The songs of a list sit in one paper panel, with a thin line between rows (.mw-panel-rows). */
const QUEUE_ROW_PANEL_CLASS = 'mw-panel-rows rounded-[var(--radius-card)] border border-[var(--color-muted)] bg-[var(--color-surface)]';

/** The fields of a queue song or a history item that the phone layout reads. */
type QueueTrackLike = {
  duration_ms?: number;
  artists?: { name: string }[];
  track?: QueueTrackLike;
};

/** "20 songs · 1 hr 3 min" for the footer. */
function summarizeTracks(items: QueueTrackLike[]): string {
  const totalMs = items.reduce((acc: number, item) => {
    const d = item?.track?.duration_ms ?? item?.duration_ms ?? 0;
    return typeof d === 'number' && d > 0 ? acc + d : acc;
  }, 0);
  const count = formatCount(items.length, 'song');
  const duration = formatDuration(totalMs);
  return duration ? `${count} · ${duration}` : count;
}

function artistNames(track: QueueTrackLike | null | undefined): string {
  return track?.artists?.map((a) => a.name).join(', ') || '';
}

interface QueueModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'queue' | 'recent';
  onPlayTrack: (uri: string, contextUri?: string, track?: any) => void;
  onAddToPlaylist?: (uri: string) => void;
  canAddToPlaylist?: boolean;
  playQueueItem?: (index: number) => Promise<void> | void;
}

export function QueueModal({
  isOpen,
  onClose,
  initialTab = 'queue',
  onPlayTrack,
  onAddToPlaylist,
  canAddToPlaylist = false,
  playQueueItem,
}: QueueModalProps) {
  const [activeTab, setActiveTab] = useState<'queue' | 'recent'>(initialTab);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const [searchFilter, setSearchFilter] = useState('');
  // Phones: the search field opens from the icon in the header, so the list keeps the room.
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setActiveTab(initialTab);
      setSearchFilter('');
      setIsSearchOpen(false);
    }
  }

  const queue = useSpotifyPlayerStore((s) => s.queue);
  const queueIndex = useSpotifyPlayerStore((s) => s.queueIndex);
  // Phones and tablets get the shared rows and the short header. The desktop Queue doesn't change (rule 3).
  const isMobile = useIsBelowBreakpoint('lg');

  const { data: recentTracks = [], isLoading: isRecentLoading } = useRecentlyPlayed({
    enabled: isOpen,
  });

  const { data: playerQueueData, isLoading: isPlayerQueueLoading } = usePlayerQueue({
    enabled: isOpen,
  });

  const isLiveQueue = queue.length === 0 && Boolean(playerQueueData?.queue?.length);

  const effectiveQueue = React.useMemo(() => {
    if (queue && queue.length > 0) return queue;
    if (playerQueueData?.queue && playerQueueData.queue.length > 0) {
      return playerQueueData.queue.map((t: any) => ({ track: t, contextUri: undefined }));
    }
    return [];
  }, [queue, playerQueueData]);

  const upcomingQueue = React.useMemo(() => {
    if (isLiveQueue) {
      return effectiveQueue.map((item: any, idx: number) => ({
        item,
        storeIndex: idx,
      }));
    }
    if (!queue || queue.length === 0) return [];
    const startIndex = queueIndex >= 0 ? queueIndex + 1 : 0;
    const items: { item: any; storeIndex: number }[] = [];
    for (let i = startIndex; i < queue.length; i++) {
      items.push({ item: queue[i], storeIndex: i });
    }
    return items;
  }, [isLiveQueue, effectiveQueue, queue, queueIndex]);

  const renderHeader = ({ Title, Close }: ResponsiveSheetHeaderProps) => isMobile ? (
    // Each count shows once, in its tab: the header has the name, Search and Close (PR-12).
    <div className="flex items-center gap-2">
      <Title className="flex-1 min-w-0 font-pixel text-title text-[var(--color-dark)] font-bold">Queue</Title>
      <button
        type="button"
        aria-label="Search this list"
        aria-expanded={isSearchOpen}
        aria-controls="queue-search-row"
        onClick={() => {
          if (isSearchOpen) setSearchFilter('');
          setIsSearchOpen(!isSearchOpen);
        }}
        className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center border border-[var(--color-muted)] shrink-0 transition-transform active:scale-95 ${
          isSearchOpen ? 'bg-[var(--color-vibrant)] text-[var(--on-vibrant)]' : 'bg-[var(--color-light)] text-[var(--color-dark)]'
        }`}
      >
        <SearchIcon size={17} />
      </button>
      <Close
        aria-label="Close queue modal"
        title="Close"
        className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[var(--color-light)] text-[var(--color-dark)] flex items-center justify-center border border-[var(--color-muted)] shrink-0 transition-transform active:scale-95"
      >
        <CloseIcon size={16} />
      </Close>
    </div>
  ) : (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <StickerIcon name="queueModal" size={40} className="object-contain shrink-0 hidden sm:block" />
        <div className="min-w-0">
          <Title className="font-pixel text-body sm:text-title text-[var(--color-dark)] font-bold tracking-wide">
            Queue
          </Title>
          <p className="font-pixel text-caption text-[var(--color-dark)] hidden sm:block">
            Tune your queue order, drag to arrange, or replay songs from recent sessions
          </p>
        </div>
      </div>

      <Close
        aria-label="Close queue modal"
        title="Close"
        className="w-10 h-10 sm:w-9 sm:h-9 min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-full bg-[var(--color-light)] hover:bg-[var(--color-vibrant)] hover:text-[var(--on-vibrant)] text-[var(--color-dark)] transition-all flex items-center justify-center font-bold active:scale-95 shadow-xs border border-[var(--color-muted)] shrink-0"
      >
        <CloseIcon size={16} />
      </Close>
    </div>
  );

  return (
    <ResponsiveSheet
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title={isMobile ? 'Queue' : 'Playback Queue'}
      renderHeader={renderHeader}
      fullHeight
      virtualKeyboard
      scrollableBody={false}
      backdropClassName="bg-black/50 backdrop-blur-sm"
      popupClassName="bg-[var(--color-bg)] border-[3px] border-[var(--color-muted)] sm:rounded-3xl sm:h-auto sm:max-h-[82vh] sm:max-w-4xl shadow-[0_24px_64px_rgba(255,79,154,0.35)]"
      headerClassName={
        isMobile
          ? 'px-4 pt-1 pb-1 border-b-2 border-[var(--color-muted)] bg-white/70 backdrop-blur-md'
          : 'px-4 sm:px-6 pt-2.5 sm:py-3 pb-3 border-b-2 border-[var(--color-muted)] bg-white/70 backdrop-blur-md'
      }
      bodyClassName="p-0"
    >
      <QueueModalContent
        isMobile={isMobile}
        searchFilter={searchFilter}
        setSearchFilter={setSearchFilter}
        isSearchOpen={isSearchOpen}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        upcomingQueue={upcomingQueue}
        effectiveQueue={effectiveQueue}
        isLiveQueue={isLiveQueue}
        recentTracks={recentTracks}
        isRecentLoading={isRecentLoading}
        isPlayerQueueLoading={isPlayerQueueLoading}
        onClose={onClose}
        onPlayTrack={onPlayTrack}
        onAddToPlaylist={onAddToPlaylist}
        canAddToPlaylist={canAddToPlaylist}
        playQueueItem={playQueueItem}
      />
    </ResponsiveSheet>
  );
}

interface QueueModalContentProps {
  isMobile: boolean;
  searchFilter: string;
  setSearchFilter: (value: string) => void;
  isSearchOpen: boolean;
  activeTab: 'queue' | 'recent';
  setActiveTab: (tab: 'queue' | 'recent') => void;
  upcomingQueue: { item: any; storeIndex: number }[];
  effectiveQueue: any[];
  isLiveQueue: boolean;
  recentTracks: any[];
  isRecentLoading: boolean;
  isPlayerQueueLoading: boolean;
  onClose: () => void;
  onPlayTrack: (uri: string, contextUri?: string, track?: any) => void;
  onAddToPlaylist?: (uri: string) => void;
  canAddToPlaylist: boolean;
  playQueueItem?: (index: number) => Promise<void> | void;
}

function QueueModalContent({
  isMobile,
  searchFilter,
  setSearchFilter,
  isSearchOpen,
  activeTab,
  setActiveTab,
  upcomingQueue,
  effectiveQueue,
  isLiveQueue,
  recentTracks,
  isRecentLoading,
  isPlayerQueueLoading,
  onClose,
  onPlayTrack,
  onAddToPlaylist,
  canAddToPlaylist,
  playQueueItem,
}: QueueModalContentProps) {
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [nestedAddTrackUri, setNestedAddTrackUri] = useState<string | null>(null);
  const isDraggingRef = useRef(false);
  const addReturnFocusRef = useRef<HTMLElement | null>(null);

  const isBelowSm = useIsBelowBreakpoint('sm');
  const isTouchDevice = useIsTouchDevice();
  const canDragRows = !isBelowSm && !isTouchDevice;

  const {
    queue,
    queueIndex,
    currentTrack,
    setQueueIndex,
    removeFromQueue,
    clearUpcoming,
    reorderQueue,
    addToQueue,
    setQueue,
    editQueue,
    accountTier,
  } = useSpotifyPlayerStore();
  const isFree = accountTier === 'free';


  const ensureQueueInitialized = () => {
    if (queue.length === 0 && effectiveQueue.length > 0) {
      setQueue(effectiveQueue);
      setQueueIndex(-1);
      return effectiveQueue;
    }
    return queue;
  };

  // An add keeps the live queue on screen: copy it first, as Remove, Move and Shuffle do.
  const handleAddToQueue = (track: any, contextUri?: string) => {
    ensureQueueInitialized();
    addToQueue(track, contextUri);
  };

  const handlePlayQueueItem = (index: number) => {
    haptic('tap');
    ensureQueueInitialized();
    if (playQueueItem) {
      playQueueItem(index);
    } else {
      playQueueItemGlobal(index);
    }
  };

  const handleShuffleQueue = () => {
    const currentList = ensureQueueInitialized();
    if (currentList.length <= 1) return;
    const newQueue = [...currentList];
    const startIndex = queueIndex >= 0 ? queueIndex + 1 : 0;
    const upcoming = newQueue.slice(startIndex);
    if (upcoming.length <= 1) return;
    for (let i = upcoming.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [upcoming[i], upcoming[j]] = [upcoming[j], upcoming[i]];
    }
    const combined = [...newQueue.slice(0, startIndex), ...upcoming];
    editQueue(combined);
  };

  const handleMoveUp = (index: number) => {
    ensureQueueInitialized();
    const minUpcomingIndex = !isLiveQueue && queueIndex >= 0 ? queueIndex + 1 : 0;
    if (index > minUpcomingIndex) reorderQueue(index, index - 1);
  };

  const handleMoveDown = (index: number) => {
    ensureQueueInitialized();
    const maxIndex = queue.length > 0 ? queue.length - 1 : effectiveQueue.length - 1;
    if (index < maxIndex) reorderQueue(index, index + 1);
  };

  const handleTriggerAddToPlaylist = (
    uri: string,
    buttonEl: HTMLButtonElement | null
  ) => {
    if (onAddToPlaylist) {
      onAddToPlaylist(uri);
      return;
    }
    addReturnFocusRef.current = buttonEl;
    setNestedAddTrackUri(uri);
  };

  const showAddToPlaylistButton = Boolean(onAddToPlaylist) || canAddToPlaylist;

  const filteredQueue = React.useMemo(() => {
    return upcomingQueue.filter(({ item }: { item: any }) => {
      if (!searchFilter.trim()) return true;
      const q = searchFilter.toLowerCase();
      const name = item.track?.name?.toLowerCase() || '';
      const artist = item.track?.artists?.map((a: any) => a.name).join(' ').toLowerCase() || '';
      return name.includes(q) || artist.includes(q);
    });
  }, [upcomingQueue, searchFilter]);

  const filteredRecent = (recentTracks as any[]).filter((item) => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    const name = item.track?.name?.toLowerCase() || '';
    const artist = item.track?.artists?.map((a: any) => a.name).join(' ').toLowerCase() || '';
    return name.includes(q) || artist.includes(q);
  });

  const listRef = useRef<HTMLDivElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  const shownQueue = filteredQueue.slice(0, QUEUE_ROWS_SHOWN);
  const queueKeys = rowKeys(shownQueue.map(({ item }) => item));
  useListMotion(rowsRef, queueKeys, queueIndex, searchFilter);
  // A search shows a part of the queue, so a new place in it would say nothing about the whole.
  const canHoldRows = isMobile && activeTab === 'queue' && !searchFilter.trim() && shownQueue.length > 1;
  useRowDrag(rowsRef, {
    enabled: canHoldRows,
    itemsKey: queueKeys.join(' '),
    onMove: (from, to) => {
      ensureQueueInitialized();
      reorderQueue(shownQueue[from].storeIndex, shownQueue[to].storeIndex);
    },
  });
  useOnChange(activeTab, (tab) => slideIn(listRef.current, tab === 'recent' ? 1 : -1));

  if (isMobile) {
    const isQueueTab = activeTab === 'queue';
    const tabs = [
      { id: 'queue' as const, name: 'Up Next', count: upcomingQueue.length },
      { id: 'recent' as const, name: 'Recently Played', count: recentTracks.length },
    ];
    const addToPlaylistFor = (uri?: string) =>
      showAddToPlaylistButton && uri
        ? () =>
            handleTriggerAddToPlaylist(
              uri,
              document.activeElement instanceof HTMLButtonElement ? document.activeElement : null
            )
        : undefined;
    const sectionHeader = (title: string, note: string, actions?: React.ReactNode) => (
      <div className="flex items-center justify-between gap-2 px-1 mb-[var(--mobile-section-header-gap)]">
        <div className="min-w-0">
          <div
            data-testid="queue-section-title"
            className="font-pixel text-[length:var(--text-mobile-base)] font-bold text-[var(--color-dark)] leading-tight"
          >
            {title}
          </div>
          <div
            data-testid="queue-section-note"
            className="font-pixel text-[length:var(--text-mobile-xs)] text-[var(--color-text-muted)] leading-tight"
          >
            {note}
          </div>
        </div>
        {actions}
      </div>
    );
    const actionButtonClass =
      'min-h-[44px] px-2.5 rounded-full font-pixel text-caption font-bold text-[var(--color-text-muted)] flex items-center gap-1.5 transition-transform active:scale-95';

    return (
      <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
        {/* Tabs: pills on a soft track, the count in a chip. */}
        <div className="px-4 py-1.5 shrink-0 flex flex-col gap-1.5 border-b border-[var(--color-muted)]/40">
          <div
            role="group"
            aria-label="Queue lists"
            data-testid="queue-tabs"
            data-pill-track
            className={`relative grid grid-cols-2 gap-1 ${QUEUE_TAB_TRACK_CLASS}`}
          >
              {tabs.map((tab) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full min-h-[44px] py-1.5 px-2 text-[length:var(--text-mobile-sm)] leading-tight ${queueTabClass(isSelected)}`}
                  >
                    {isSelected && <GlidePill className={QUEUE_TAB_PILL_CLASS} />}
                    <span className="relative">{tab.name}</span>
                    {/* The name is what the tab shows, "Up Next 4" (Vipin, 23 Dec 2026): the space parts the words. */}
                    {' '}
                    <CountPop value={tab.count} chip className={`text-[11px] ${queueCountChipClass(isSelected)}`} />
                  </button>
                );
              })}
          </div>
          {isSearchOpen && (
            <div id="queue-search-row" className="relative flex items-center pb-0.5">
              <input
                id="queue-search"
                name="queue-search"
                type="text"
                autoFocus
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search songs or artists"
                aria-label="Search songs or artists"
                className="w-full min-h-[44px] bg-white border border-[var(--color-muted)] focus:border-[var(--color-vibrant)] rounded-full pl-9 pr-4 text-base text-[var(--color-dark)] placeholder:text-[var(--color-text-muted)] outline-none font-pixel"
              />
              <SearchIcon size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
            </div>
          )}
        </div>

        {/* The list. The footer is a separate row under it, so it never covers a song. */}
        <div
          ref={listRef}
          data-testid="queue-list"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-auto custom-scrollbar px-4 pt-1.5 pb-3"
        >
          {isQueueTab ? (
            <>
              {currentTrack && (
                <SongSwap songKey={currentTrack.id}>
                  <QueueNowCard
                    title={currentTrack.name}
                    line2={[artistNames(currentTrack), formatTime(currentTrack.duration_ms)].filter(Boolean).join(' · ')}
                    coverUrl={currentTrack.album?.images?.[0]?.url}
                    playingIcon={<QueuePlayingIcon />}
                  />
                </SongSwap>
              )}

              {isPlayerQueueLoading && effectiveQueue.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <MomentSticker
                    moment="loading"
                    size={64}
                    className="mb-2"
                    fallback={
                      <div className="w-12 h-12 rounded-full bg-[var(--color-light)] border-2 border-[var(--color-muted)] flex items-center justify-center text-[var(--color-vibrant)] mb-2">
                        <MusicNoteIcon size={22} />
                      </div>
                    }
                  />
                  <h3 className="font-pixel text-body font-bold text-[var(--color-dark)]">Loading Upcoming Tracks…</h3>
                  <p className="font-pixel text-meta text-[var(--color-dark)] max-w-sm mt-1">Fetching live queue from Spotify</p>
                </div>
              ) : upcomingQueue.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <MomentSticker
                    moment="queueEmpty"
                    size={64}
                    className="mb-2"
                    fallback={
                      <div className="w-16 h-16 rounded-full bg-[var(--color-light)] border-2 border-[var(--color-muted)] flex items-center justify-center text-[var(--color-vibrant)] mb-2">
                        <FlowerIcon size={28} />
                      </div>
                    }
                  />
                  <h3 className="font-pixel text-body font-bold text-[var(--color-dark)]">Queue is Empty</h3>
                  <p className="font-pixel text-caption text-[var(--color-dark)] max-w-sm mt-1">
                    Play a playlist, album or mix, or tap Add to queue on any song.
                  </p>
                </div>
              ) : (
                <>
                  {sectionHeader(
                    'Up next',
                    canHoldRows ? 'Hold a song to move it' : 'Tap a song to play it',
                    <div className="flex items-center shrink-0 -my-2 -mr-2">
                      <button type="button" onClick={handleShuffleQueue} aria-label="Shuffle the queue" className={actionButtonClass}>
                        <ShuffleIcon size={14} /> Shuffle
                      </button>
                      <button type="button" onClick={() => clearUpcoming()} aria-label="Clear the queue" className={actionButtonClass}>
                        Clear
                      </button>
                    </div>
                  )}
                  {filteredQueue.length === 0 ? (
                    <div className="py-12 text-center font-pixel text-body text-[var(--color-dark)]">
                      No songs match &quot;{searchFilter}&quot;
                    </div>
                  ) : (
                    <div ref={rowsRef} className={`${QUEUE_ROW_PANEL_CLASS} relative overflow-clip px-1`}>
                      {shownQueue.map(({ item, storeIndex }, idx) => (
                        <MobileListRow
                          key={queueKeys[idx]}
                          title={item.track?.name || 'Unknown Track'}
                          subtitle={[artistNames(item.track) || 'Unknown Artist', formatTime(item.track?.duration_ms)]
                            .filter(Boolean)
                            .join(' · ')}
                          imageUrl={item.track?.album?.images?.[0]?.url}
                          isActive={!isLiveQueue && storeIndex === queueIndex}
                          onClick={() => handlePlayQueueItem(storeIndex)}
                          onRemoveFromQueue={() => {
                            ensureQueueInitialized();
                            removeFromQueue(storeIndex);
                          }}
                          onAddToPlaylist={addToPlaylistFor(item.track?.uri)}
                          className="mw-list-row-cv"
                        />
                      ))}
                      <MoreInQueue total={filteredQueue.length} />
                    </div>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              {sectionHeader('Recent sessions', 'History from your Spotify listening')}
              {isRecentLoading ? (
                <div className="py-20 text-center font-pixel text-body text-[var(--color-dark)]">
                  Loading recently played songs…
                </div>
              ) : filteredRecent.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="w-16 h-16 rounded-full bg-[var(--color-light)] border-2 border-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)] mb-2">
                    <ClockIcon size={28} />
                  </div>
                  <h3 className="font-pixel text-body font-bold text-[var(--color-dark)]">
                    {searchFilter ? 'No Matches Found' : 'No History Yet'}
                  </h3>
                  <p className="font-pixel text-caption text-[var(--color-dark)] max-w-sm mt-1">
                    {searchFilter ? `No history matches "${searchFilter}"` : 'Once you start listening, your recent songs show here, so you can play them again.'}
                  </p>
                </div>
              ) : (
                <div className={`${QUEUE_ROW_PANEL_CLASS} px-1`}>
                  {filteredRecent.map((item, idx) => {
                    const track = item.track;
                    if (!track) return null;
                    return (
                      <MobileListRow
                        key={`${track.id}-${item.played_at || idx}`}
                        title={track.name}
                        subtitle={[artistNames(track), formatTime(track.duration_ms), formatAgo(item.played_at)]
                          .filter(Boolean)
                          .join(' · ')}
                        imageUrl={track.album?.images?.[0]?.url}
                        onClick={() => onPlayTrack(track.uri, item.context?.uri, track)}
                        onAddToQueue={
                          isFree
                            ? undefined
                            : () => {
                                haptic('success');
                                handleAddToQueue(track, item.context?.uri);
                              }
                        }
                        onAddToPlaylist={addToPlaylistFor(track.uri)}
                        className="mw-list-row-cv"
                      />
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        <div
          data-testid="queue-footer"
          className="shrink-0 pl-5 pr-2 border-t border-[var(--color-muted)] bg-white/70 flex items-center justify-between gap-2 font-pixel text-caption text-[var(--color-dark)]"
        >
          <div className="font-bold">
            {summarizeTracks(isQueueTab ? filteredQueue.map((q) => q.item) : filteredRecent)}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-3 font-pixel text-caption font-bold text-[var(--color-dark)] inline-flex items-center gap-1 transition-transform active:scale-95"
          >
            Back to Player <ChevronRightIcon size={12} />
          </button>
        </div>

        {canAddToPlaylist && !onAddToPlaylist && (
          <AddToPlaylistModal
            trackUri={nestedAddTrackUri}
            onClose={() => setNestedAddTrackUri(null)}
            finalFocus={addReturnFocusRef}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      {/* Toolbar & Tabs */}
      <div className="px-4 sm:px-6 py-2.5 border-b border-[var(--color-muted)] bg-[var(--color-light)]/80 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0">
        {/* Tabs: the same pills and count chips as on phones. */}
        <div data-pill-track className={`relative flex items-center gap-1 ${QUEUE_TAB_TRACK_CLASS}`}>
          {([
            { id: 'queue' as const, name: 'Up Next', count: upcomingQueue.length },
            { id: 'recent' as const, name: 'Recently Played', count: recentTracks.length },
          ]).map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[34px] pl-4 pr-1.5 text-meta gap-2 ${queueTabClass(isSelected)}`}
              >
                {isSelected && <GlidePill className={QUEUE_TAB_PILL_CLASS} />}
                <span className="relative">{tab.name}</span>
                {/* The name is what the tab shows, "Up Next 4": the space parts the words. */}
                {' '}
                <CountPop value={tab.count} chip className={`text-caption ${queueCountChipClass(isSelected)}`} />
              </button>
            );
          })}
        </div>

        {/* Search Filter & Quick Actions */}
        <div className="flex items-center gap-2.5 w-full sm:w-auto flex-wrap">
          <div className="relative flex items-center flex-1 sm:flex-initial min-w-[180px]">
            <input
              id="queue-search"
              name="queue-search"
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Search tracks or artists..."
              aria-label="Search tracks or artists"
              className="bg-white border border-[var(--color-muted)] focus:border-[var(--color-vibrant)] rounded-full px-3 py-1.5 pl-7 text-base sm:text-meta pointer-coarse:text-base text-[var(--color-dark)] placeholder-[var(--color-dark)] opacity-80 outline-none font-pixel w-full sm:w-60 transition-all shadow-2xs"
            />
            <SearchIcon size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
            {searchFilter && (
              <button
                type="button"
                onClick={() => setSearchFilter('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:opacity-100 w-6 h-6 min-w-[24px] min-h-[24px] flex items-center justify-center rounded-full"
                aria-label="Clear filter"
              >
                <CloseIcon size={12} />
              </button>
            )}
          </div>

          {activeTab === 'queue' && upcomingQueue.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleShuffleQueue}
                className="bg-white hover:bg-[var(--color-light)] border border-[var(--color-light)] text-[var(--color-dark)] hover:text-[var(--color-dark)] font-pixel text-meta min-h-[32px] px-3.5 py-1.5 rounded-full transition-[transform,scale,background-color,color,box-shadow] duration-150 ease-in-out flex items-center gap-1.5 font-bold shadow-2xs active:scale-95 motion-reduce:active:scale-100"
                title="Randomize upcoming tracks in queue"
              >
                <ShuffleIcon size={12} /> Shuffle Queue
              </button>
              <button
                type="button"
                onClick={() => clearUpcoming()}
                className="bg-white hover:bg-[var(--color-light)] border border-[var(--color-light)] text-[var(--color-dark)] hover:text-[var(--color-vibrant)] font-pixel text-meta min-h-[32px] px-3.5 py-1.5 rounded-full transition-[transform,scale,background-color,color,box-shadow] duration-150 ease-in-out font-bold shadow-2xs active:scale-95 motion-reduce:active:scale-100"
                title="Remove all tracks from queue"
              >
                Clear All
              </button>
            </>
          )}
        </div>
      </div>

      {/* Scrollable Content Area */}
      <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-auto custom-scrollbar px-5 py-3 space-y-2">
        {activeTab === 'queue' ? (
          <>
            {/* Now Playing: the paper card, wide. */}
            {currentTrack && (
              <SongSwap songKey={currentTrack.id}>
                <QueueNowCard
                  wide
                  title={currentTrack.name}
                  line2={currentTrack.artists?.map((a: any) => a.name).join(', ') ?? ''}
                  coverUrl={currentTrack.album?.images?.[0]?.url}
                  playingIcon={<QueuePlayingIcon />}
                  trailing={
                    <span className="font-pixel text-body font-bold text-[var(--color-dark)] pr-1 shrink-0 tabular-nums">
                      {formatTime(currentTrack.duration_ms)}
                    </span>
                  }
                />
              </SongSwap>
            )}

            {/* Up Next List */}
            {isPlayerQueueLoading && effectiveQueue.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <MomentSticker
                  moment="loading"
                  size={64}
                  className="mb-2"
                  fallback={
                    <div className="w-12 h-12 rounded-full bg-[var(--color-light)] border-2 border-[var(--color-muted)] flex items-center justify-center text-[var(--color-vibrant)] mb-2 animate-bounce">
                      <MusicNoteIcon size={22} />
                    </div>
                  }
                />
                <h3 className="font-pixel text-body font-bold text-[var(--color-dark)]">Loading Upcoming Tracks…</h3>
                <p className="font-pixel text-meta text-[var(--color-dark)] max-w-sm mt-1">Fetching live queue from Spotify</p>
              </div>
            ) : upcomingQueue.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <MomentSticker
                  moment="queueEmpty"
                  size={64}
                  className="mb-2"
                  fallback={
                    <div className="w-16 h-16 rounded-full bg-[var(--color-light)] border-2 border-[var(--color-muted)] flex items-center justify-center text-[var(--color-vibrant)] mb-2 shadow-inner">
                      <FlowerIcon size={28} />
                    </div>
                  }
                />
                <h3 className="font-pixel text-body font-bold text-[var(--color-dark)]">Queue is Empty</h3>
                <p className="font-pixel text-caption text-[var(--color-dark)] max-w-sm mt-1">
                  Play a playlist, album, mix, or click the options menu on any track to add it to your queue!
                </p>
              </div>
            ) : filteredQueue.length === 0 ? (
              <div className="py-12 text-center font-pixel text-body text-[var(--color-dark)]">
                No songs match &quot;{searchFilter}&quot;
              </div>
            ) : (
              <div>
                <div className="px-2 flex justify-between items-end gap-3 mb-1.5">
                  <span className="font-pixel text-body font-bold text-[var(--color-dark)]">Up next</span>
                  <span className="font-pixel text-caption font-medium text-[var(--color-text-muted)]">Drag a song, or use the arrows, to change the order</span>
                </div>

                <div ref={rowsRef} className={`${QUEUE_ROW_PANEL_CLASS} relative overflow-hidden`}>
                  {shownQueue.map(({ item, storeIndex }: { item: any; storeIndex: number }, idx: number) => {
                    const minUpcomingIndex = !isLiveQueue && queueIndex >= 0 ? queueIndex + 1 : 0;
                    const maxQueueIndex = queue.length > 0 ? queue.length - 1 : effectiveQueue.length - 1;
                    const isCurrentlyActive = !isLiveQueue && storeIndex === queueIndex;

                    return (
                      <div
                        key={queueKeys[idx]}
                        draggable={canDragRows}
                        onDragStart={(e) => {
                          if (!canDragRows) return;
                          isDraggingRef.current = true;
                          setDraggedIdx(storeIndex);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragOver={(e) => {
                          if (!canDragRows) return;
                          e.preventDefault();
                          setDragOverIdx(storeIndex);
                        }}
                        onDragEnd={() => {
                          setDraggedIdx(null);
                          setDragOverIdx(null);
                          setTimeout(() => {
                            isDraggingRef.current = false;
                          }, 50);
                        }}
                        onDrop={(e) => {
                          if (!canDragRows) return;
                          e.preventDefault();
                          if (
                            draggedIdx !== null &&
                            draggedIdx !== storeIndex &&
                            draggedIdx >= minUpcomingIndex &&
                            storeIndex >= minUpcomingIndex
                          ) {
                            reorderQueue(draggedIdx, storeIndex);
                          }
                          setDraggedIdx(null);
                          setDragOverIdx(null);
                          setTimeout(() => {
                            isDraggingRef.current = false;
                          }, 50);
                        }}
                        onClick={() => {
                          if (isDraggingRef.current) return;
                          handlePlayQueueItem(storeIndex);
                        }}
                        className={`mw-list-row-cv group relative flex items-center gap-2 sm:gap-3 px-2.5 sm:px-3.5 py-2.5 mw-row cursor-pointer ${
                          isCurrentlyActive
                            ? 'rounded-2xl bg-[var(--color-light)] border-[var(--color-vibrant)] shadow-xs'
                            : 'bg-transparent border-transparent hover:bg-[var(--row-hover)]'
                        } ${
                          dragOverIdx === storeIndex
                            ? draggedIdx !== null && draggedIdx < storeIndex
                              ? 'border-b-2 border-b-[var(--color-vibrant)]'
                              : 'border-t-2 border-t-[var(--color-vibrant)]'
                            : ''
                        } ${draggedIdx === storeIndex ? 'opacity-40' : 'opacity-100'}`}
                      >
                        {/* Drag Handle & Reorder Controls */}
                        <div
                          className="hidden sm:flex items-center gap-1 shrink-0 text-[var(--color-text-muted)]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span
                            className="cursor-grab active:cursor-grabbing hover:opacity-100 p-0.5 font-bold text-body select-none transition-opacity inline-flex items-center"
                            title="Drag to reorder"
                          >
                            <GripIcon size={16} />
                          </span>
                          <span className="font-pixel text-caption font-bold w-7 text-center text-[var(--color-dark)]">
                            {idx + 1}
                          </span>
                        </div>

                        {/* Album Artwork */}
                        {item.track?.album?.images?.[0]?.url && !brokenImages[item.track.album.images[0].url] ? (
                          <img
                            src={item.track.album.images[0].url}
                            alt=""
                            onError={() => setBrokenImages((prev) => ({ ...prev, [item.track.album.images[0].url]: true }))}
                            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl object-cover shrink-0 shadow-2xs border border-[var(--color-muted)]"
                          />
                        ) : (
                          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[var(--color-muted)] shrink-0 flex items-center justify-center text-[var(--color-vibrant)] text-body transition-colors duration-500">
                            <MusicNoteIcon size={18} />
                          </div>
                        )}

                        {/* Title & Artist */}
                        <div className="flex flex-col flex-1 min-w-0">
                          <span className="font-pixel text-body font-bold truncate text-[var(--color-dark)]">
                            {item.track?.name || 'Unknown Track'}
                          </span>
                          <span className="flex items-center gap-1 min-w-0 font-pixel text-caption text-[var(--color-dark)] mt-0.5">
                            <span className="truncate">{item.track?.artists?.map((a: any) => a.name).join(', ') || 'Unknown Artist'}</span>
                            {item.track?.duration_ms ? (
                              <span className="sm:hidden shrink-0 text-[var(--color-text-muted)]">· {formatTime(item.track.duration_ms)}</span>
                            ) : null}
                          </span>
                        </div>

                        {/* Duration (desktop) */}
                        <span className="hidden sm:block font-pixel text-caption text-[var(--color-text-muted)] font-bold shrink-0">
                          {item.track?.duration_ms ? formatTime(item.track.duration_ms) : ''}
                        </span>

                        {/* Reorder Up/Down arrows */}
                        <div
                          className="flex flex-col mw-row-action"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveUp(storeIndex);
                            }}
                            disabled={storeIndex <= minUpcomingIndex}
                            className="mw-btn text-[var(--color-dark)] hover:text-[var(--color-dark)] disabled:opacity-20 text-meta w-6 h-6 min-w-[24px] min-h-[24px] leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)] rounded flex items-center justify-center"
                            title="Move Up"
                            aria-label={`Move ${item.track?.name} up`}
                          >
                            <ChevronUpIcon size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveDown(storeIndex);
                            }}
                            disabled={storeIndex >= maxQueueIndex}
                            className="mw-btn text-[var(--color-dark)] hover:text-[var(--color-dark)] disabled:opacity-20 text-meta w-6 h-6 min-w-[24px] min-h-[24px] leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)] rounded flex items-center justify-center"
                            title="Move Down"
                            aria-label={`Move ${item.track?.name} down`}
                          >
                            <ChevronDownIcon size={12} />
                          </button>
                        </div>

                        {/* Actions */}
                        <div
                          className="flex items-center gap-1 sm:gap-1.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePlayQueueItem(storeIndex);
                            }}
                            className="mw-btn w-8 h-8 rounded-full bg-[var(--color-light)] hover:bg-[var(--color-vibrant)] hover:text-[var(--on-vibrant)] text-[var(--color-dark)] flex items-center justify-center text-meta shadow-2xs"
                            title="Play this track"
                            aria-label={`Play ${item.track?.name || 'track'}`}
                          >
                            <PlayIcon size={13} />
                          </button>
                          {showAddToPlaylistButton && item.track?.uri && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleTriggerAddToPlaylist(item.track.uri, e.currentTarget);
                              }}
                              className="hidden sm:flex mw-btn w-8 h-8 rounded-full bg-[var(--color-light)] hover:bg-[var(--color-vibrant)] hover:text-[var(--on-vibrant)] text-[var(--color-dark)] items-center justify-center text-body font-bold shadow-2xs"
                              title="Add to Playlist"
                              aria-label={`Add ${item.track?.name || 'track'} to playlist`}
                            >
                              <PlusIcon size={14} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              ensureQueueInitialized();
                              removeFromQueue(storeIndex);
                            }}
                            className="mw-btn w-8 h-8 rounded-full hover:bg-rose-100 text-[var(--color-dark)] hover:text-rose-600 flex items-center justify-center text-meta"
                            title="Remove from Queue"
                            aria-label={`Remove ${item.track?.name || 'track'} from queue`}
                          >
                            <CloseIcon size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  <MoreInQueue total={filteredQueue.length} />
                </div>
              </div>
            )}
          </>
        ) : (
          /* Recently Played View */
          <div className="space-y-1">
            <div className="px-2 flex justify-between items-end gap-3 mb-1.5">
              <span className="font-pixel text-body font-bold text-[var(--color-dark)]">Recent sessions</span>
              <span className="font-pixel text-caption font-medium text-[var(--color-text-muted)]">History from your Spotify listening</span>
            </div>

            {isRecentLoading ? (
              <div className="py-20 text-center font-pixel text-body text-[var(--color-dark)] animate-pulse">
                Loading recently played songs…
              </div>
            ) : filteredRecent.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="w-16 h-16 rounded-full bg-[var(--color-light)] border-2 border-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)] mb-2 shadow-inner">
                  <ClockIcon size={28} />
                </div>
                <h3 className="font-pixel text-body font-bold text-[var(--color-dark)]">
                  {searchFilter ? 'No Matches Found' : 'No History Yet'}
                </h3>
                <p className="font-pixel text-caption text-[var(--color-dark)] max-w-sm mt-1">
                  {searchFilter ? `No history matches "${searchFilter}"` : "Once you start listening, your recent tracks will appear here so you can easily replay them ~"}
                </p>
              </div>
            ) : (
              <div className={`${QUEUE_ROW_PANEL_CLASS} overflow-hidden`}>
                {filteredRecent.map((item: any, idx: number) => {
                  const track = item.track;
                  if (!track) return null;

                  return (
                    <div
                      key={`${track.id}-${item.played_at || idx}`}
                      className="mw-list-row-cv group flex items-center gap-3 px-3.5 py-2.5 mw-row bg-transparent border-transparent hover:bg-[var(--row-hover)]"
                    >
                      <span className="font-pixel text-caption font-bold text-[var(--color-dark)] w-7 text-center shrink-0">
                        {idx + 1}
                      </span>

                      {track.album?.images?.[0]?.url ? (
                        <img
                          src={track.album.images[0].url}
                          alt=""
                          className="w-11 h-11 rounded-xl object-cover shrink-0 shadow-2xs border border-[var(--color-muted)]"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-[var(--color-muted)] shrink-0 flex items-center justify-center text-[var(--color-dark)] text-body font-bold">
                          <MusicNoteIcon size={18} />
                        </div>
                      )}

                      <div className="flex flex-col flex-1 min-w-0">
                        <span className="font-pixel text-body font-bold text-[var(--color-dark)] truncate">
                          {track.name}
                        </span>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="font-pixel text-caption text-[var(--color-dark)] truncate">
                            {track.artists?.map((a: any) => a.name).join(', ')}
                          </span>
                          {item.played_at && (
                            <span className="font-pixel text-caption text-[var(--color-dark)] bg-[var(--color-light)] px-2 py-0.5 rounded-full shrink-0 font-medium">
                              {formatAgo(item.played_at)}
                            </span>
                          )}
                        </div>
                      </div>

                      <span className="font-pixel text-caption text-[var(--color-text-muted)] font-bold shrink-0">
                        {track.duration_ms ? formatTime(track.duration_ms) : ''}
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onPlayTrack(track.uri, item.context?.uri, track)}
                          className="mw-btn w-8 h-8 rounded-full bg-[var(--color-light)] hover:bg-[var(--color-vibrant)] hover:text-[var(--on-vibrant)] text-[var(--color-dark)] flex items-center justify-center text-meta shadow-2xs"
                          title="Play Track"
                        >
                          <PlayIcon size={13} />
                        </button>
                        {!isFree && (
                          <QueueAddButton
                            onAdd={() => handleAddToQueue(track, item.context?.uri)}
                            className="mw-btn min-h-[30px] px-3 py-1 rounded-full bg-white hover:bg-[var(--color-light)] border border-[var(--color-muted)] text-[var(--color-dark)] font-pixel text-meta font-bold shadow-2xs flex items-center gap-1"
                            title="Add to Up Next Queue"
                          />
                        )}
                        {showAddToPlaylistButton && (
                          <button
                            type="button"
                            onClick={(e) => handleTriggerAddToPlaylist(track.uri, e.currentTarget)}
                            className="mw-btn w-8 h-8 rounded-full bg-[var(--color-light)] hover:bg-[var(--color-vibrant)] hover:text-[var(--on-vibrant)] text-[var(--color-dark)] flex items-center justify-center text-body font-bold shadow-2xs"
                            title="Add to Playlist"
                            aria-label={`Add ${track.name || 'track'} to playlist`}
                          >
                            <PlusIcon size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer info bar */}
      <div className="px-6 py-3 border-t border-[var(--color-muted)] bg-white/70 flex items-center justify-between font-pixel text-caption text-[var(--color-dark)] shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3">
        <div className="font-bold">
          {(() => {
            const listBeingShown =
              activeTab === 'queue' ? filteredQueue.map((q: any) => q.item) : filteredRecent;
            const songCount = listBeingShown.length;
            const totalDurationMs = listBeingShown.reduce((acc: number, item: any) => {
              const d = item?.track?.duration_ms ?? item?.duration_ms ?? 0;
              return typeof d === 'number' && d > 0 ? acc + d : acc;
            }, 0);
            if (totalDurationMs <= 0) {
              return `${songCount} ${songCount === 1 ? 'song' : 'songs'}`;
            }
            const totalMinutes = Math.floor(totalDurationMs / 60000);
            const totalHours = Math.floor(totalMinutes / 60);
            const remainingMinutes = totalMinutes % 60;
            const totalDurationText =
              totalHours > 0
                ? `${totalHours} hr ${remainingMinutes} min`
                : `${totalMinutes} min`;
            return `${songCount} ${songCount === 1 ? 'song' : 'songs'} · ${totalDurationText}`;
          })()}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="font-pixel text-caption font-bold text-[var(--color-dark)] hover:underline transition-colors inline-flex items-center gap-1"
        >
          Back to Player <ChevronRightIcon size={12} />
        </button>
      </div>

      {canAddToPlaylist && !onAddToPlaylist && (
        <AddToPlaylistModal
          trackUri={nestedAddTrackUri}
          onClose={() => setNestedAddTrackUri(null)}
          finalFocus={addReturnFocusRef}
        />
      )}
    </div>
  );
}
