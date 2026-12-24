"use client";

import React, { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { fetchLikedTracks, useLikedTracks } from "@/hooks/useLikedTracks";
import { addRestOfLikedSongs, LIKED_PER_PAGE, LIKED_SONGS } from "@/lib/spotify/likedQueue";
import { LoadError } from "../LoadError";
import { TrackList } from "../TrackList";
import { PlayIcon } from "../icons";
import { SectionHeader } from "../SectionHeader";
import { Pagination } from "../Pagination";
import { Arrive, arriveItem, RowsLoading, Swap, useArrival, useKept } from "../pageMotion";

export interface LibraryTabProps {
  playTracks: (uris: string[], tracks?: any[], offsetPosition?: number, listName?: string) => Promise<void> | void;
  onAddToQueue: (track: any) => void;
  onAddToPlaylist: (uri: string) => void;
  onAddMemory: (entity: any, type: 'track' | 'artist' | 'playlist') => void;
  rateLimitTimer?: number | null;
}

export const LibraryTab = React.memo(function LibraryTab({
  playTracks,
  onAddToQueue,
  onAddToPlaylist,
  onAddMemory,
  rateLimitTimer,
}: LibraryTabProps) {
  const [libraryPage, setLibraryPage] = useState(0);
  const { data: likedData, isError: isLikedError, error: likedError, refetch: refetchLiked } = useLikedTracks(libraryPage, LIKED_PER_PAGE, { enabled: true });

  const queryClient = useQueryClient();
  const loadPage = useCallback(
    (page: number) =>
      queryClient.ensureQueryData({
        queryKey: ["spotify", "likedTracks", page, LIKED_PER_PAGE],
        queryFn: () => fetchLikedTracks(page, LIKED_PER_PAGE),
      }),
    [queryClient]
  );

  /** Plays from a page on, and adds the pages after it to the queue. No song picked: from the first page. */
  const playLiked = useCallback(
    async (page: number, uri?: string) => {
      try {
        const { tracks, total } = await loadPage(page);
        const index = uri ? tracks.findIndex((t: any) => t.uri === uri) : undefined;
        await playTracks(tracks.map((t: any) => t.uri), tracks, index, LIKED_SONGS);
        await addRestOfLikedSongs({ tracks, page, total, loadPage });
      } catch (err) {
        console.warn("Could not load all liked songs for the queue:", err);
      }
    },
    [loadPage, playTracks]
  );

  // The old page stays while the next one loads, so the page number and the list don't jump.
  const shown = useKept(likedData, libraryPage);
  const isArriving = useArrival(true);
  const totalPages = Math.max(1, Math.ceil((shown.value?.total || 0) / 50));
  const currentPage = libraryPage + 1;

  return (
    <div className="flex flex-col h-full">
      <SectionHeader
        title="Liked Songs"
        tape
        sticker="r1c1"
        stickerSize={48}
        titleClassName="text-[length:var(--text-mobile-lg)] lg:text-heading"
        className={arriveItem(isArriving, 0).className}
        actions={
          <div className="flex items-center gap-3 flex-wrap">
            {totalPages > 1 && (
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={(p) => setLibraryPage(p - 1)}
              />
            )}
            <button
              type="button"
              data-haptic="tap"
              onClick={() => playLiked(0)}
              disabled={!likedData?.tracks?.length}
              className="mw-btn-primary"
            >
              <PlayIcon size={14} />
              <span>Play liked songs</span>
            </button>
          </div>
        }
      />

      {(() => {
        if (isLikedError && !likedData && (likedError as any)?.status === 429) {
          return (
            <div className="flex items-center justify-center h-20 text-[var(--color-dark)] font-pixel text-caption font-bold text-center px-4">
              RATE LIMITED BY SPOTIFY.<br />WAIT {rateLimitTimer ?? ((likedError as any)?.retryAfter ?? 60)} SECONDS.
            </div>
          );
        }
        if (isLikedError && !likedData) return <LoadError what="your liked songs" onRetry={() => void refetchLiked()} />;
        return (
          <Arrive ready={Boolean(shown.value)} skeleton={<RowsLoading label="Loading your liked songs" rows={8} />}>
            <Swap at={shown.choice} isBusy={shown.isOld}>
              <TrackList
                tracks={shown.value?.tracks || []}
                onPlayTrack={(uri) => playLiked(shown.choice, uri)}
                onAddToQueue={onAddToQueue}
                onAddToPlaylist={onAddToPlaylist}
                onAddMemory={(track) => onAddMemory(track, 'track')}
                emptyMessage="NO LIKED SONGS"
              />
            </Swap>
          </Arrive>
        );
      })()}
    </div>
  );
});
