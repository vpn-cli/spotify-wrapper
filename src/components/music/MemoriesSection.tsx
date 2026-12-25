import React, { useMemo, useRef, useState } from 'react';
import { useMemoriesStore, type Memory } from '@/store/useMemoriesStore';
import { useQueries } from '@tanstack/react-query';
import { proxyFetch } from '@/lib/spotifyClient';
import { SectionHeader } from './SectionHeader';
import { WarningIcon, CloseIcon, SearchIcon } from './icons';
import { MemoryCard } from './MemoryCard';
import { arriveItem, useArrival, useCameBack, useGlide, useReplay } from './pageMotion';
import { getMemoryDecor, MemoryDecor } from './memoryDecor';
import { StickerIcon } from './StickerIcon';
import { SegmentedControl } from './SegmentedControl';
import { findMemories, MEMORY_SORTS, yearsAgoToday, type MemorySort } from '@/lib/memories/find';
import { useIsBelowBreakpoint } from '@/hooks/useIsBelowBreakpoint';

/** Fewer memories than this fit on the screen, so nobody has to search or sort. */
const TOOLS_FROM = 6;

interface MemoriesSectionProps {
  onPlayTrack: (uri: string) => void;
  onPlayPlaylist: (uri: string) => void;
  onAddToQueue: (track: any) => void;
  onAddToPlaylist: (uri: string) => void;
  onClickArtist: (id: string, sourceElement?: HTMLElement | null) => void;
  onClickPlaylist: (id: string, sourceElement?: HTMLElement | null) => void;
  onEditMemory: (entity: any | null, type: 'track' | 'artist' | 'playlist', memoryId?: string) => void;
}

export function MemoriesSection({
  onPlayTrack,
  onClickArtist,
  onClickPlaylist,
  onEditMemory,
}: MemoriesSectionProps) {
  const memories = useMemoriesStore((state) => state.memories);
  const deleteMemory = useMemoriesStore((state) => state.deleteMemory);
  const error = useMemoriesStore((state) => state.error);
  const clearError = useMemoriesStore((state) => state.clearError);
  // The empty state says where to save a memory. The way differs: a long press on phones, a menu on desktop.
  const isMobile = useIsBelowBreakpoint('lg');

  // Group IDs by entity type
  const { trackIds, artistIds, playlistIds } = useMemo(() => {
    const tIds: string[] = [];
    const aIds: string[] = [];
    const pIds: string[] = [];

    memories.forEach((m) => {
      const id = m.spotifyUri.split(':').pop() || '';
      if (m.entityType === 'track') tIds.push(id);
      else if (m.entityType === 'artist') aIds.push(id);
      else if (m.entityType === 'playlist') pIds.push(id);
    });

    return { trackIds: tIds, artistIds: aIds, playlistIds: pIds };
  }, [memories]);

  // Fetch Tracks individually
  const trackQueries = useQueries({
    queries: trackIds.map((id) => ({
      queryKey: ['memories', 'track', id],
      queryFn: () => proxyFetch(`/tracks/${id}`),
      staleTime: 5 * 60 * 1000,
      retry: (failureCount: number, error: any) => {
        if (error?.status >= 400 && error?.status < 500) return false;
        return failureCount < 3;
      },
    })),
  });
  const tracksLoading = trackQueries.some((q) => q.isLoading);
  const tracksData = trackQueries.map((q) => q.data).filter(Boolean);

  // Fetch Artists individually
  const artistQueries = useQueries({
    queries: artistIds.map((id) => ({
      queryKey: ['memories', 'artist', id],
      queryFn: () => proxyFetch(`/artists/${id}`),
      staleTime: 5 * 60 * 1000,
      retry: (failureCount: number, error: any) => {
        if (error?.status >= 400 && error?.status < 500) return false;
        return failureCount < 3;
      },
    })),
  });
  const artistsLoading = artistQueries.some((q) => q.isLoading);
  const artistsData = artistQueries.map((q) => q.data).filter(Boolean);

  // Fetch Playlists individually
  const playlistQueries = useQueries({
    queries: playlistIds.map((id) => ({
      queryKey: ['memories', 'playlist', id],
      queryFn: () => proxyFetch(`/playlists/${id}`),
      staleTime: 5 * 60 * 1000,
      retry: (failureCount: number, error: any) => {
        if (error?.status >= 400 && error?.status < 500) return false;
        return failureCount < 3;
      },
    })),
  });
  const playlistsLoading = playlistQueries.some((q) => q.isLoading);
  const playlistsData = playlistQueries.map((q) => q.data).filter(Boolean);

  const isLoading = tracksLoading || artistsLoading || playlistsLoading;

  // Map to entity
  const entityMap = useMemo(() => {
    const map = new Map<string, any>();
    tracksData?.forEach((t: any) => t && map.set(t.uri, t));
    artistsData?.forEach((a: any) => a && map.set(a.uri, a));
    playlistsData?.forEach((p: any) => p && map.set(p.uri, p));
    return map;
  }, [tracksData, artistsData, playlistsData]);

  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<MemorySort>('newest');
  const [today] = useState(() => new Date());
  const hasTools = memories.length >= TOOLS_FROM;

  const { onThisDay, others } = useMemo(() => {
    const shown = hasTools ? findMemories(memories, query, sort, (m) => entityMap.get(m.spotifyUri)) : memories;
    // Not in the results of a search: those stay in one list.
    const isAnniversary = (m: Memory) => !query.trim() && yearsAgoToday(m, today) > 0;
    return {
      onThisDay: withDecor(shown.filter(isAnniversary)),
      others: withDecor(shown.filter((m) => !isAnniversary(m))),
    };
  }, [memories, hasTools, query, sort, today, entityMap]);

  const cameBack = useCameBack();
  const isArriving = useArrival(true);
  const title = arriveItem(isArriving, 0).className;
  const countRun = useReplay(memories.length);
  const countClass = `inline-block font-pixel text-[length:var(--text-mobile-sm)] font-normal lowercase text-[var(--color-text-muted)] ${countRun && `pg-pop-${countRun}`}`;

  if (memories.length === 0) {
    return (
      <div className="flex flex-col h-full overflow-y-auto min-h-0 pb-10">
        <SectionHeader
          title="My memories"
          tape
          sticker="r3c4"
          className={title}
          actions={<span className={countClass}>0 SAVED</span>}
        />
        <div className="flex flex-col items-center justify-center flex-1 min-h-[200px] gap-2 px-6 text-center">
          <div className="pg-land"><StickerIcon name="r4c3" size={96} /></div>
          <div className="font-pixel text-[length:var(--text-mobile-lg)] font-bold text-[var(--color-dark)] mt-1">No memories yet</div>
          <p className="font-pixel text-[length:var(--text-mobile-sm)] font-normal text-[var(--color-text-muted)] max-w-[270px] leading-snug">
            Save a song, artist, or playlist here when it means something special to you.
          </p>
          <p className="font-pixel text-[length:var(--text-mobile-sm)] font-medium text-[var(--color-dark)] max-w-[270px] leading-snug">
            {isMobile
              ? 'Hold a song, then choose Save Memory.'
              : 'Open the three-dot menu in Now Playing, then choose Add memory.'}
          </p>
        </div>
      </div>
    );
  }

  const grid = { entityMap, isLoading, onPlayTrack, onClickArtist, onClickPlaylist, onEditMemory, deleteMemory };

  return (
    <div className={`flex flex-col h-full overflow-y-auto min-h-0 pb-10 ${cameBack ? 'pg-return' : ''}`}>
      <SectionHeader
        title="My memories"
        tape
        sticker="r3c4"
        className={title}
        actions={<span className={countClass}>{memories.length} SAVED</span>}
      />

      {error && (
        <div className="pg-message bg-[var(--color-light)] border border-[var(--color-vibrant)] text-[var(--color-vibrant)] p-2.5 rounded-xl font-pixel text-caption flex items-center justify-between font-bold mb-3 shrink-0 shadow-2xs">
          <span className="flex items-center gap-1.5">
            <WarningIcon size={14} className="shrink-0 text-[var(--color-vibrant)]" />
            {error}
          </span>
          <button
            onClick={clearError}
            className="text-[var(--color-dark)] hover:opacity-75 w-6 h-6 min-w-[24px] min-h-[24px] rounded flex items-center justify-center cursor-pointer"
            aria-label="Clear error"
          >
            <CloseIcon size={12} />
          </button>
        </div>
      )}

      {/* The cards hold their own places while they load, so this line is for screen readers only: a line
          that comes and goes above the cards would push them down and up. */}
      {isLoading && <div role="status" className="sr-only">RECALLING MEMORIES…</div>}

      {hasTools && (
        <div className="flex flex-col gap-2.5 px-3 pt-1 pb-2 sm:px-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <SearchIcon
              size={18}
              aria-hidden="true"
              className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your memories"
              aria-label="Search your memories"
              autoComplete="off"
              className="mw-paper-field w-full min-h-[44px] rounded-full pl-11 pr-4 py-2 font-pixel text-base sm:text-body pointer-coarse:text-base text-[var(--color-dark)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
            />
          </div>
          <SegmentedControl value={sort} onChange={setSort} options={MEMORY_SORTS} ariaLabel="Sort memories" className="self-start lg:self-auto" />
        </div>
      )}

      {onThisDay.length > 0 && (
        <>
          <h3 className={`${GROUP_TITLE} ${title ?? ''}`}>
            On this day, {yearsAgoToday(onThisDay[0].memory, today) === 1 ? 'a year' : `${yearsAgoToday(onThisDay[0].memory, today)} years`} ago
          </h3>
          <MemoriesGrid memoriesWithDecor={onThisDay} {...grid} />
          {others.length > 0 && <h3 className={GROUP_TITLE}>All your other memories</h3>}
        </>
      )}

      {/* Scrapbook Grid: one column when narrow, two when wide */}
      <MemoriesGrid memoriesWithDecor={others} morphFrom={onThisDay.length} {...grid} />

      {others.length === 0 && onThisDay.length === 0 && (
        <div role="status" className="flex flex-col items-center gap-2 px-6 pt-6 text-center">
          <div className="pg-land"><StickerIcon name="r5c1" size={80} /></div>
          <p className="font-pixel text-[length:var(--text-mobile-base)] font-medium text-[var(--color-dark)]">
            No memory matches &ldquo;{query.trim()}&rdquo;.
          </p>
        </div>
      )}
    </div>
  );
}

const GROUP_TITLE = 'px-3 sm:px-4 pt-4 font-pixel text-[length:var(--text-mobile-lg)] font-bold text-[var(--color-dark)]';

/** Derives the decor for each memory in order, so two neighbours never look the same. */
function withDecor(list: Memory[]) {
  let prevDecor: MemoryDecor | null = null;
  return list.map((memory) => {
    const decor = getMemoryDecor(memory.id, prevDecor);
    prevDecor = decor;
    return { memory, decor };
  });
}

function MemoriesGrid({
  memoriesWithDecor,
  morphFrom = 0,
  entityMap,
  isLoading,
  onPlayTrack,
  onClickArtist,
  onClickPlaylist,
  onEditMemory,
  deleteMemory,
}: {
  memoriesWithDecor: Array<{ memory: any; decor: any }>;
  /** The number of cards above this grid, so each cover keeps its own place in the cover animation. */
  morphFrom?: number;
  entityMap: Map<string, any>;
  isLoading: boolean;
  onPlayTrack: (uri: string) => void;
  onClickArtist: (id: string, sourceElement?: HTMLElement | null) => void;
  onClickPlaylist: (id: string, sourceElement?: HTMLElement | null) => void;
  onEditMemory: (entity: any | null, type: 'track' | 'artist' | 'playlist', memoryId?: string) => void;
  deleteMemory: (id: string) => void;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const isArriving = useArrival(memoriesWithDecor.length > 0);
  // A deleted card, a new sort or a search: the cards that stay go to their new places.
  useGlide(gridRef, memoriesWithDecor.map(({ memory }) => memory.id).join());
  return (
    // Two columns only where each card gets 300px or more: the scrapbook card does not fit a narrower cell.
    <div ref={gridRef} className="relative grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-6 pt-3 px-3 sm:px-4">
      {memoriesWithDecor.map(({ memory, decor }, idx) => {
        const entity = entityMap.get(memory.spotifyUri);
        return (
          <div key={memory.id} {...arriveItem(isArriving, idx + 1, 'grid grid-cols-1')}>
            <MemoryCard
              memory={memory}
              entity={entity}
              isLoading={isLoading}
              decor={decor}
              morphIndex={morphFrom + idx}
              onPlayTrack={onPlayTrack}
              onClickArtist={onClickArtist}
              onClickPlaylist={onClickPlaylist}
              onEditMemory={onEditMemory}
              onDeleteMemory={deleteMemory}
            />
          </div>
        );
      })}
    </div>
  );
}
