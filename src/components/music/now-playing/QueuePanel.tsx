"use client";

import React, { useState, useMemo, useRef, memo } from 'react';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useRecentlyPlayed, usePlayerQueue } from '@/hooks/useSpotify';
import { useIsTouchDevice } from '@/hooks/useIsTouchDevice';
import { formatTime } from '../playback/playbackHelpers';
import { QUEUE_ROWS_SHOWN } from '../playback/queueOrder';
import { MoreInQueue } from '../MoreInQueue';
import { ChevronRightIcon, MusicNoteIcon, CloseIcon, ClockIcon, ExpandIcon, FlowerIcon } from '../icons';
import { StickerIcon } from '../StickerIcon';
import { MomentSticker } from '../MomentSticker';
import { GlidePill } from '../motion/GlidePill';
import { QueueAddButton } from '../motion/QueueAddButton';
import { rowKeys, slideIn, useListMotion } from '../motion/listMotion';
import { pop } from '../motion/play';
import { useOnChange } from '../motion/useOnChange';
import { useRowDrag } from '../motion/useRowDrag';
import '../motion/player-motion.css';

export interface QueuePanelProps {
  onExpand: (tab: 'queue' | 'recent') => void;
  playQueueItem: (index: number) => Promise<void>;
  playTrack: (uri: string, contextUri?: string, trackObj?: unknown) => Promise<void>;
  playContextTrack: (contextUri: string, trackUri: string) => Promise<void>;
  handleAddToQueue: (trackOrUri: unknown, contextUri?: string) => Promise<void>;
  token: string | null;
}

interface QueueTrackArtist {
  name: string;
}

interface QueueTrackImage {
  url: string;
}

interface QueueTrackAlbum {
  images?: QueueTrackImage[];
}

interface QueueTrackInfo {
  id?: string;
  uri?: string;
  name?: string;
  duration_ms?: number;
  album?: QueueTrackAlbum;
  artists?: QueueTrackArtist[];
}

interface QueueEntry {
  track?: QueueTrackInfo;
  contextUri?: string;
  context?: { uri?: string };
}

export const QueuePanel = memo(function QueuePanel({
  onExpand,
  playQueueItem,
  playTrack,
  playContextTrack,
  handleAddToQueue,
  token,
}: QueuePanelProps) {
  const [rightPanelTab, setRightPanelTab] = useState<'queue' | 'recent'>('queue');
  const [draggedQueueIndex, setDraggedQueueIndex] = useState<number | null>(null);
  const [dragOverQueueIndex, setDragOverQueueIndex] = useState<number | null>(null);
  const isDraggingRef = React.useRef(false);

  const queue = useSpotifyPlayerStore((s) => s.queue);
  const accountTier = useSpotifyPlayerStore((s) => s.accountTier);
  const isFree = accountTier === 'free';
  const queueIndex = useSpotifyPlayerStore((s) => s.queueIndex);
  const setQueue = useSpotifyPlayerStore((s) => s.setQueue);
  const setQueueIndex = useSpotifyPlayerStore((s) => s.setQueueIndex);
  const clearUpcoming = useSpotifyPlayerStore((s) => s.clearUpcoming);
  const reorderQueue = useSpotifyPlayerStore((s) => s.reorderQueue);
  const removeFromQueue = useSpotifyPlayerStore((s) => s.removeFromQueue);
  const currentTrack = useSpotifyPlayerStore((s) => s.currentTrack);
  const isTouchDevice = useIsTouchDevice();

  const { data: playerQueueData } = usePlayerQueue({ enabled: false });
  const { data: recentTracks = [] } = useRecentlyPlayed({
    enabled: !currentTrack || rightPanelTab === 'recent',
  });

  const isLiveQueue = queue.length === 0 && Boolean(playerQueueData?.queue?.length);

  const effectiveQueue = useMemo<QueueEntry[]>(() => {
    if (queue && queue.length > 0) return queue as QueueEntry[];
    if (playerQueueData?.queue && playerQueueData.queue.length > 0) {
      return playerQueueData.queue.map((t: QueueTrackInfo) => ({ track: t, contextUri: undefined }));
    }
    return [];
  }, [queue, playerQueueData]);

  const ensureQueueInitialized = () => {
    if (queue.length === 0 && effectiveQueue.length > 0) {
      setQueue(effectiveQueue as Parameters<typeof setQueue>[0]);
      setQueueIndex(-1);
      return effectiveQueue;
    }
    return queue;
  };

  const upcomingQueue = useMemo<{ item: QueueEntry; storeIndex: number }[]>(() => {
    if (isLiveQueue) {
      return effectiveQueue.map((item, idx) => ({ item, storeIndex: idx }));
    }
    if (!queue || queue.length === 0) return [];
    const startIndex = queueIndex >= 0 ? queueIndex + 1 : 0;
    const items: { item: QueueEntry; storeIndex: number }[] = [];
    for (let i = startIndex; i < queue.length; i++) {
      items.push({ item: queue[i] as QueueEntry, storeIndex: i });
    }
    return items;
  }, [isLiveQueue, effectiveQueue, queue, queueIndex]);

  const listRef = useRef<HTMLDivElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const shownQueue = upcomingQueue.slice(0, QUEUE_ROWS_SHOWN);
  const queueKeys = rowKeys(shownQueue.map(({ item }) => item));
  useListMotion(rowsRef, queueKeys, queueIndex);
  // With a finger. A mouse uses the drag of the browser, on the rows below.
  useRowDrag(rowsRef, {
    enabled: isTouchDevice && rightPanelTab === 'queue' && shownQueue.length > 1,
    itemsKey: queueKeys.join(' '),
    onMove: (from, to) => {
      ensureQueueInitialized();
      reorderQueue(shownQueue[from].storeIndex, shownQueue[to].storeIndex);
    },
  });
  useOnChange(rightPanelTab, (tab) => slideIn(listRef.current, tab === 'recent' ? 1 : -1));
  useOnChange(upcomingQueue.length, () => pop(countRef.current));

  return (
    <div className="mw-queue-panel-container flex flex-col flex-1 overflow-hidden px-4 pb-4">
      {/* Tab Switcher & Bow */}
      <div className="flex items-center justify-between bg-[var(--color-light)] rounded-full p-1 mb-2.5 shrink-0 border border-[var(--color-muted)]">
        <div className="relative flex flex-1 gap-1" data-pill-track>
          <button
            onClick={() => setRightPanelTab('queue')}
            className={`mw-tab kitty-pill-bounce relative flex-1 font-pixel text-meta min-h-[32px] py-1 rounded-full flex items-center justify-center gap-1 transition-all font-bold ${rightPanelTab === 'queue'
                ? 'text-[var(--on-vibrant)]'
                : 'z-[1] text-[var(--color-dark)] hover:text-[var(--color-dark)]'
              }`}
          >
            {rightPanelTab === 'queue' && <GlidePill className="bg-[var(--color-vibrant)] shadow-xs" />}
            <span ref={countRef} className="relative">Queue ({upcomingQueue.length})</span>
          </button>
          <button
            onClick={() => setRightPanelTab('recent')}
            className={`mw-tab kitty-pill-bounce relative flex-1 font-pixel text-meta min-h-[32px] py-1 rounded-full flex items-center justify-center gap-1 transition-all font-bold ${rightPanelTab === 'recent'
                ? 'text-[var(--on-vibrant)]'
                : 'z-[1] text-[var(--color-dark)] hover:text-[var(--color-dark)]'
              }`}
          >
            {rightPanelTab === 'recent' && <GlidePill className="bg-[var(--color-vibrant)] shadow-xs" />}
            <span className="relative inline-flex items-center gap-1"><ClockIcon size={12} /> Recent</span>
          </button>
        </div>
        <StickerIcon name="queueTab" size={28} className="mx-2 object-contain select-none shrink-0" />
      </div>

      {/* Header with Title and Clear / Expand */}
      <div className="flex items-center justify-between mb-1.5 shrink-0 px-1">
        <span className="font-pixel text-caption text-[var(--color-dark)] font-bold tracking-wide inline-flex items-center gap-1">
          {rightPanelTab === 'queue' ? '+ Up Next' : (<><ClockIcon size={12} /> Recently Played</>)}
        </span>
        <div className="flex items-center gap-2">
          {rightPanelTab === 'queue' && upcomingQueue.length > 0 && (
            <button
              onClick={() => clearUpcoming()}
              className="kitty-interactive-btn font-pixel text-meta min-h-[24px] px-2 py-0.5 rounded flex items-center justify-center text-[var(--color-dark)] hover:text-[var(--color-dark)] transition-colors font-bold"
            >
              Clear
            </button>
          )}
          <button
            onClick={() => onExpand(rightPanelTab)}
            className="kitty-interactive-btn font-pixel text-meta min-h-[28px] text-[var(--color-dark)] hover:text-[var(--on-vibrant)] bg-white hover:bg-[var(--color-vibrant)] border border-[var(--color-muted)] px-2.5 py-1 rounded-full flex items-center gap-1 shadow-xs font-bold"
            title="Open large pop-up screen to tune queue & history"
          >
            <ExpandIcon size={12} /> Expand
          </button>
        </div>
      </div>

      {/* Tracks List */}
      <div ref={listRef} className="flex-1 overflow-y-auto overscroll-contain custom-scrollbar pr-1 flex flex-col gap-1 pb-8 [mask-image:linear-gradient(to_bottom,black_calc(100%-32px),transparent_100%)] [-webkit-mask-image:linear-gradient(to_bottom,black_calc(100%-32px),transparent_100%)]">
        {rightPanelTab === 'queue' ? (
          upcomingQueue.length === 0 ? (
            <div className="mw-item-in flex flex-col items-center justify-center text-center px-2 py-4">
              <MomentSticker
                moment="queueEmpty"
                size={64}
                className="mb-1"
                fallback={<div className="mb-1 text-[var(--color-vibrant)]"><FlowerIcon size={24} /></div>}
              />
              <div className="text-[var(--color-dark)] font-pixel text-meta font-bold">QUEUE IS EMPTY</div>
              <p className="text-[var(--color-dark)] font-pixel text-caption mt-0.5 font-medium">
                Play or add tracks to build your list
              </p>
              <button
                onClick={() => onExpand('recent')}
                className="kitty-pill-bounce mt-2 font-pixel text-meta min-h-[28px] text-[var(--color-dark)] bg-white border border-[var(--color-muted)] px-3 py-1 rounded-full hover:bg-[var(--color-light)] font-bold shadow-xs inline-flex items-center gap-1"
              >
                Browse History <ChevronRightIcon size={12} />
              </button>
            </div>
          ) : (
            <>
            <div ref={rowsRef} className="relative flex flex-col gap-1">
            {shownQueue.map(({ item, storeIndex }, idx: number) => {
              const isCurrentlyActive = !isLiveQueue && storeIndex === queueIndex;
              const minUpcomingIndex = !isLiveQueue && queueIndex >= 0 ? queueIndex + 1 : 0;
              return (
                <div
                  key={queueKeys[idx]}
                  draggable={!isTouchDevice && effectiveQueue.length > 0}
                  data-cursor={!isTouchDevice ? 'grab' : undefined}
                  onDragStart={(e) => {
                    if (effectiveQueue.length === 0) return;
                    ensureQueueInitialized();
                    isDraggingRef.current = true;
                    setDraggedQueueIndex(storeIndex);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    if (effectiveQueue.length === 0) return;
                    e.preventDefault();
                    setDragOverQueueIndex(storeIndex);
                  }}
                  onDragEnd={() => {
                    setDraggedQueueIndex(null);
                    setDragOverQueueIndex(null);
                    setTimeout(() => {
                      isDraggingRef.current = false;
                    }, 50);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    ensureQueueInitialized();
                    if (
                      draggedQueueIndex !== null &&
                      draggedQueueIndex !== storeIndex &&
                      draggedQueueIndex >= minUpcomingIndex &&
                      storeIndex >= minUpcomingIndex
                    ) {
                      reorderQueue(draggedQueueIndex, storeIndex);
                    }
                    setDraggedQueueIndex(null);
                    setDragOverQueueIndex(null);
                    setTimeout(() => {
                      isDraggingRef.current = false;
                    }, 50);
                  }}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl mw-row group cursor-pointer ${isCurrentlyActive
                      ? 'bg-[var(--color-light)] border-[var(--color-vibrant)]'
                      : ''
                    } ${dragOverQueueIndex === storeIndex
                      ? draggedQueueIndex !== null && draggedQueueIndex < storeIndex
                        ? 'border-b-[var(--color-vibrant)] border-b-2'
                        : 'border-t-[var(--color-vibrant)] border-t-2'
                      : ''
                    } ${draggedQueueIndex === storeIndex ? 'opacity-50' : 'opacity-100'}`}
                  onClick={() => {
                    if (isDraggingRef.current) return;
                    ensureQueueInitialized();
                    playQueueItem(storeIndex);
                  }}
                >
                  <span
                    className="font-pixel text-caption w-6 text-center shrink-0 font-bold text-[var(--color-dark)]"
                  >
                    {idx + 1}
                  </span>
                  {item.track?.album?.images?.[0]?.url ? (
                    <img
                      src={(item.track.album.images[2] || item.track.album.images[0]).url}
                      loading="lazy"
                      alt=""
                      className="w-9 h-9 rounded-lg object-cover shrink-0 shadow-2xs border border-[var(--color-muted)]"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-lg bg-[var(--color-muted)] border border-[var(--color-muted)] shrink-0 shadow-2xs flex items-center justify-center text-[var(--color-dark)]">
                      <MusicNoteIcon size={14} />
                    </div>
                  )}
                  <div className="flex flex-col overflow-hidden flex-1 min-w-0">
                    <span
                      className="font-pixel text-body font-bold truncate text-[var(--color-dark)]"
                    >
                      {item.track?.name}
                    </span>
                    <span className="font-pixel text-body text-[var(--color-dark)] font-medium truncate">
                      {item.track?.artists?.map((a: { name: string }) => a.name).join(', ')}
                    </span>
                  </div>
                  <span className="font-pixel text-caption text-[var(--color-dark)] font-bold shrink-0">
                    {item.track?.duration_ms ? formatTime(item.track.duration_ms) : ''}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      ensureQueueInitialized();
                      removeFromQueue(storeIndex);
                    }}
                    className={`mw-btn kitty-interactive-btn mw-row-action text-[var(--color-dark)] hover:text-[var(--color-dark)] w-6 h-6 min-w-[24px] min-h-[24px] rounded shrink-0 flex items-center justify-center ${effectiveQueue.length > 0 ? '' : 'hidden'
                      }`}
                    aria-label="Remove from queue"
                    title="Remove from queue"
                  >
                    <CloseIcon size={12} />
                  </button>
                </div>
              );
            })}
            </div>
            <MoreInQueue total={upcomingQueue.length} />
            </>
          )
        ) : recentTracks.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 text-center px-2 py-4">
            <div className="mb-1 text-[var(--color-dark)]"><ClockIcon size={22} /></div>
            <div className="text-[var(--color-dark)] font-pixel text-caption font-bold">NO RECENT TRACKS</div>
            <p className="text-[var(--color-dark)] font-pixel text-caption mt-0.5 font-medium">
              Play some tunes to see them here
            </p>
          </div>
        ) : (
          recentTracks.slice(0, 15).map((item: QueueEntry, idx: number) => {
            const track = item.track;
            if (!track) return null;
            return (
              <div
                key={`${track.id}-${idx}`}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl mw-row group cursor-pointer"
                onClick={() => {
                  if (item.context?.uri) playContextTrack(item.context.uri, track.uri || '');
                  else playTrack(track.uri || '', undefined, track);
                }}
              >
                <span className="font-pixel text-caption w-6 text-center shrink-0 text-[var(--color-dark)] font-bold">
                  {idx + 1}
                </span>
                {track.album?.images?.[0]?.url ? (
                  <img
                    src={(track.album.images[2] || track.album.images[0]).url}
                    loading="lazy"
                    alt=""
                    className="w-9 h-9 rounded-lg object-cover shrink-0 shadow-2xs border border-[var(--color-muted)]"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-lg bg-[var(--color-muted)] border border-[var(--color-muted)] shrink-0 shadow-2xs flex items-center justify-center text-[var(--color-dark)]">
                    <MusicNoteIcon size={14} />
                  </div>
                )}
                <div className="flex flex-col overflow-hidden flex-1 min-w-0">
                  <span className="font-pixel text-body font-bold text-[var(--color-dark)] truncate">
                    {track.name}
                  </span>
                  <span className="font-pixel text-body text-[var(--color-dark)] font-medium truncate">
                    {track.artists?.map((a: { name: string }) => a.name).join(', ')}
                  </span>
                </div>
                {!isFree && (
                  <QueueAddButton
                    onAdd={() => void handleAddToQueue(track, item.context?.uri)}
                    className="mw-btn mw-row-action text-[var(--color-dark)] bg-white border border-[var(--color-muted)] hover:bg-[var(--color-vibrant)] hover:text-[var(--on-vibrant)] min-h-[28px] px-2.5 py-1 rounded-full font-pixel text-meta font-bold shadow-xs shrink-0 flex items-center gap-1"
                    title="Add to queue"
                  />
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
});

QueuePanel.displayName = 'QueuePanel';
