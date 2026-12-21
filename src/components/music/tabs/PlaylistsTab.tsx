"use client";

import React, { useRef, useState } from "react";
import { usePlaylists } from "@/hooks/useSpotify";
import { MediaRow } from "../MediaRow";
import { PlaylistCover } from "../PlaylistCover";
import { PlusIcon } from "../icons";
import { StaggerItem, useFirstMountStagger } from "../motion/StaggerItem";
import { prefetchPlaylistDetail, useOptionalQueryClient } from "@/lib/motion/prefetchDetail";
import { useDelegatedTapRecovery } from "@/lib/motion/tapRecovery";
import { formatCount } from "@/lib/plural";
import { SectionHeader } from "../SectionHeader";
import { StickerIcon } from "../StickerIcon";
import { useIsBelowBreakpoint } from "@/hooks/useIsBelowBreakpoint";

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
  const { data: playlists = [], isLoading: isPlaylistsLoading, isError: isPlaylistsError, error: playlistsError } = usePlaylists({ enabled: true });
  const staggerPlaylists = useFirstMountStagger(playlists.length);
  // Below lg: a sticker header, sticker covers and an end of list.
  const isMobile = useIsBelowBreakpoint("lg");

  return (
    <div className="flex flex-col gap-2">
      {isMobile && (
        <SectionHeader
          title="Your playlists"
          tape
          sticker="r3c1"
          stickerSize={48}
          titleClassName="text-[length:var(--text-mobile-lg)]"
          className="!mb-0"
        />
      )}
      <div className="flex items-center gap-2 shrink-0">
        <input
          id="playlist-filter"
          name="playlist-filter"
          type="text"
          value={playlistSearch}
          onChange={(e) => setPlaylistSearch(e.target.value)}
          placeholder="Filter playlists..."
          aria-label="Filter playlists"
          className="flex-1 min-w-0 bg-white/95 border-2 border-[var(--color-muted)] rounded-full px-4 py-2 font-pixel text-base sm:text-body pointer-coarse:text-base text-[var(--color-dark)] placeholder:text-[var(--color-dark)]/75 focus:outline-none focus:border-[var(--color-vibrant)] focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)]/20"
        />
        <button
          onClick={onCreatePlaylist}
          className="bg-[var(--color-vibrant)] hover:bg-[var(--color-vibrant)] text-[var(--on-vibrant)] border-2 border-transparent px-4 py-2 rounded-full font-pixel text-base sm:text-body font-bold hover:scale-105 active:scale-95 transition-transform shadow-xs flex items-center gap-1.5 shrink-0"
          title="Create Playlist"
        >
          <PlusIcon size={14} /> {isMobile ? "New" : "NEW"}
        </button>
      </div>
      {(() => {
        if (isPlaylistsError && (playlistsError as any)?.status === 429) return <div className="flex items-center justify-center h-20 text-[var(--color-dark)] font-pixel text-caption font-bold text-center px-4">RATE LIMITED BY SPOTIFY.<br />WAIT {rateLimitTimer || ((playlistsError as any)?.retryAfter ?? 60)} SECONDS.</div>;
        if (isPlaylistsLoading) return <div className="flex items-center justify-center h-20 text-[var(--color-dark)] font-pixel text-caption font-medium animate-pulse">LOADING LIBRARY…</div>;
        if (playlists.length === 0) return <div className="flex items-center justify-center h-20 text-[var(--color-dark)] font-pixel text-caption font-medium">NO PLAYLISTS FOUND</div>;

        const filteredPlaylists = playlists.filter((p: any) => p.name.toLowerCase().includes(playlistSearch.toLowerCase()));
        if (filteredPlaylists.length === 0) return <div className="flex items-center justify-center h-20 text-[var(--color-dark)] font-pixel text-caption font-medium">NO MATCHES FOUND</div>;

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
                <StaggerItem
                  key={`${p.id || 'playlist'}-${idx}`}
                  index={idx}
                  enabled={staggerPlaylists}
                >
                <div data-playlist-row-id={p.id}>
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
                </StaggerItem>
              );
            })}
          </div>
          {isMobile && playlistSearch.trim() === "" && (
            <>
              {/* An empty slot on the page: the next action stays clear when the list is short. */}
              <button
                type="button"
                onClick={onCreatePlaylist}
                className="mw-btn mt-1.5 w-full h-[var(--mobile-row-height)] flex items-center gap-2.5 text-left rounded-[var(--radius-thumb)] focus-visible:outline-2 focus-visible:outline-[var(--color-dark)] focus-visible:outline-offset-2"
              >
                <span
                  aria-hidden="true"
                  className="w-[58px] h-[58px] shrink-0 rounded-[var(--radius-thumb)] border-2 border-dashed border-[var(--color-muted)] flex items-center justify-center text-[var(--color-text-muted)] -rotate-3"
                >
                  <PlusIcon size={20} />
                </span>
                <span className="flex flex-col min-w-0">
                  <span className="font-pixel text-[length:var(--text-mobile-base)] font-semibold text-[var(--color-dark)] leading-snug">New playlist</span>
                  <span className="font-pixel text-[length:var(--text-mobile-sm)] font-normal text-[var(--color-text-muted)] mt-0.5 leading-tight">Create a new mix</span>
                </span>
              </button>
              {/* End of the list: a resting sticker and the count. */}
              <div className="flex flex-col items-center gap-1.5 pt-7 pb-3">
                <StickerIcon name="r5c3" size={84} />
                <p className="font-pixel text-[length:var(--text-mobile-sm)] font-normal text-[var(--color-text-muted)]">
                  {formatCount(playlists.length, "playlist")}
                </p>
              </div>
            </>
          )}
          </>
        );
      })()}
    </div>
  );
});
