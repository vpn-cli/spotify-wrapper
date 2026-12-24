"use client";

import React, { useMemo, useRef, useState } from "react";
import { usePlaylists } from "@/hooks/useSpotify";
import { LoadError } from "../LoadError";
import { MediaRow } from "../MediaRow";
import { PlaylistCover } from "../PlaylistCover";
import { PlusIcon, SearchIcon } from "../icons";
import { prefetchPlaylistDetail, useOptionalQueryClient } from "@/lib/motion/prefetchDetail";
import { useDelegatedTapRecovery } from "@/lib/motion/tapRecovery";
import { formatCount } from "@/lib/plural";
import { SectionHeader } from "../SectionHeader";
import { StickerIcon } from "../StickerIcon";
import { arriveItem, RowsLoading, useArrival, useCameBack, useGlide } from "../pageMotion";

export interface PlaylistsTabProps {
  onOpenPlaylist: (id: string, sourceElement?: HTMLElement | null) => void;
  onCreatePlaylist: () => void;
  rateLimitTimer?: number | null;
}

export const PlaylistsTab = React.memo(function PlaylistsTab({
  onOpenPlaylist,
  onCreatePlaylist,
  rateLimitTimer,
}: PlaylistsTabProps) {
  const queryClient = useOptionalQueryClient();
  const listRef = useRef<HTMLDivElement>(null);
  const { consumeClick: consumePlaylistClick } = useDelegatedTapRecovery<string>({
    containerRef: listRef,
    getKey: (target) => {
      const row = target?.closest<HTMLElement>("[data-playlist-row-id]");
      const pid = row?.dataset.playlistRowId;
      const btn = row?.querySelector<HTMLElement>("button") ?? row;
      return row && pid && btn ? { key: pid, element: btn } : null;
    },
    onRecover: (pid, element) => {
      onOpenPlaylist(pid, element);
    },
  });
  const [playlistSearch, setPlaylistSearch] = useState("");
  const { data: playlists = [], isLoading: isPlaylistsLoading, isError: isPlaylistsError, error: playlistsError, refetch: refetchPlaylists } = usePlaylists({ enabled: true });
  const cameBack = useCameBack();
  const isArriving = useArrival(true);
  const isArrivingRows = useArrival(playlists.length > 0);
  const filteredPlaylists = useMemo(
    () => playlists.filter((p: any) => p.name.toLowerCase().includes(playlistSearch.toLowerCase())),
    [playlists, playlistSearch]
  );
  // The rows that stay in the list go to their new places when the filter changes.
  useGlide(listRef, filteredPlaylists.map((p: any) => p.id).join());

  return (
    <div className={`flex flex-col gap-2 ${cameBack ? "pg-return" : ""}`}>
      {/* Round 4: the header with its tape stays, with the count under the title. The filter is a paper
          pill, "New" is a cushion sticker pill beside it (PR-9), and the moon Snoopy closes the list. */}
      <SectionHeader
        title="Your playlists"
        tape
        sticker="r3c1"
        stickerSize={48}
        titleClassName="text-[length:var(--text-mobile-lg)] lg:text-heading"
        className={arriveItem(isArriving, 0, "!mb-0 lg:!mb-2").className}
        subtitle={playlists.length > 0 ? formatCount(playlists.length, "playlist") : undefined}
      />
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="relative flex-1 min-w-0">
          <SearchIcon
            size={18}
            aria-hidden="true"
            className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none"
          />
          <input
            id="playlist-filter"
            name="playlist-filter"
            type="text"
            value={playlistSearch}
            onChange={(e) => setPlaylistSearch(e.target.value)}
            placeholder="Filter playlists..."
            aria-label="Filter playlists"
            autoComplete="off"
            spellCheck={false}
            className="mw-paper-field w-full min-h-[44px] rounded-full pl-11 pr-4 py-2 font-pixel text-base sm:text-body pointer-coarse:text-base text-[var(--color-dark)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
          />
        </div>
        {/* "New" is a cushion sticker pill: the album color, a white paper edge and a lower lip (as Play). */}
        <button
          type="button"
          onClick={onCreatePlaylist}
          className="mw-deck-play kitty-pill-bounce min-h-[44px] px-4 rounded-full bg-[var(--color-vibrant)] text-[var(--on-vibrant)] font-pixel text-base sm:text-body font-bold flex items-center gap-1.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)] focus-visible:ring-offset-2"
          title="Create Playlist"
        >
          <PlusIcon size={14} /> New
        </button>
      </div>
      {(() => {
        if (isPlaylistsError && playlists.length === 0 && (playlistsError as any)?.status === 429) return <div className="flex items-center justify-center h-20 text-[var(--color-dark)] font-pixel text-caption font-bold text-center px-4">RATE LIMITED BY SPOTIFY.<br />WAIT {rateLimitTimer ?? ((playlistsError as any)?.retryAfter ?? 60)} SECONDS.</div>;
        if (isPlaylistsLoading) return <RowsLoading label="Loading your playlists" framed={false} rows={8} />;
        if (isPlaylistsError && playlists.length === 0) return <LoadError what="your playlists" onRetry={() => void refetchPlaylists()} />;
        if (playlists.length === 0) return <div className="flex items-center justify-center h-20 text-[var(--color-dark)] font-pixel text-caption font-medium">NO PLAYLISTS FOUND</div>;

        if (filteredPlaylists.length === 0) return <div className="pg-message flex items-center justify-center h-20 text-[var(--color-dark)] font-pixel text-caption font-medium">NO MATCHES FOUND</div>;

        return (
          <>
          <div ref={listRef} className="mw-sticker-rows flex flex-col gap-1.5">
            {filteredPlaylists.map((p: any, idx: number) => {
              const trackCount =
                p.items?.total ??
                p.tracks?.total ??
                p.total_tracks ??
                (Array.isArray(p.items)
                  ? p.items.length
                  : Array.isArray(p.tracks?.items)
                  ? p.tracks.items.length
                  : Array.isArray(p.tracks)
                  ? p.tracks.length
                  : undefined);

              const subtitle = trackCount !== undefined ? formatCount(trackCount, 'song') : '';

              return (
                <div key={p.id || idx} data-playlist-row-id={p.id} {...arriveItem(isArrivingRows, idx)}>
                <MediaRow
                  title={p.name}
                  subtitle={subtitle}
                  imageSlot={<PlaylistCover images={p.images} playlistId={p.id} size={56} />}
                  imageSize={56}
                  imageShape="rounded"
                  morphKind="playlist"
                  morphEntityId={p.id}
                  morphOrigin="playlists"
                  morphIndex={idx}
                  onPointerDown={() => {
                    const firstUrl = p.images?.[0]?.url || (typeof p.images?.[0] === 'string' ? p.images[0] : null);
                    prefetchPlaylistDetail(queryClient, p.id, firstUrl);
                  }}
                  onClick={(e) => {
                    if (!consumePlaylistClick(p.id)) return;
                    onOpenPlaylist(p.id, e?.currentTarget);
                  }}
                />
                </div>
              );
            })}
          </div>
          {/* End of the list: the moon Snoopy (PR-keep: the picture and its size are unchanged) and a tape note. */}
          {playlistSearch.trim() === "" && (
            <div className="flex flex-col items-center gap-2 pt-6 pb-3">
              <StickerIcon name="r5c3" size={84} />
              <p className="mw-tape font-pixel text-[length:var(--text-mobile-sm)] lg:text-caption font-semibold text-[var(--color-dark)]">
                That’s all your playlists
              </p>
            </div>
          )}
          </>
        );
      })()}
    </div>
  );
});
