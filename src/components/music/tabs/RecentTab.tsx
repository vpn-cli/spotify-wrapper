"use client";

import React, { useCallback, useMemo } from "react";
import { useRecentlyPlayed } from "@/hooks/useSpotify";
import { LoadError } from "../LoadError";
import { TrackList } from "../TrackList";
import { SectionHeader } from "../SectionHeader";
import { uniqueSongs } from "../playback/queueOrder";
import { Arrive, arriveItem, RowsLoading, useArrival } from "../pageMotion";

export interface RecentTabProps {
  playTrack: (uri: string, contextUri?: string, track?: any, list?: any[]) => void;
  onAddToQueue: (track: any) => void;
  onAddToPlaylist: (uri: string) => void;
  onAddMemory: (entity: any, type: 'track' | 'artist' | 'playlist') => void;
  rateLimitTimer?: number | null;
}

export const RecentTab = React.memo(function RecentTab({
  playTrack,
  onAddToQueue,
  onAddToPlaylist,
  onAddMemory,
  rateLimitTimer,
}: RecentTabProps) {
  const { data: recentTracks = [], isLoading: isRecentLoading, isError: isRecentError, error: recentError, refetch: refetchRecent } = useRecentlyPlayed({ enabled: true });

  const tracks = useMemo(() => {
    // Keep each play time with its song, so phone rows can show "3h ago" (the Home convention).
    return recentTracks
      .map((item: any) => (item.track && item.played_at ? { ...item.track, _playedAt: item.played_at } : item.track))
      .filter(Boolean);
  }, [recentTracks]);

  const handlePlayTrack = useCallback(
    (uri: string, _contextUri?: string, track?: any) => playTrack(uri, undefined, track, uniqueSongs(tracks)),
    [playTrack, tracks]
  );

  const title = arriveItem(useArrival(true), 0);

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* The title on tape, as on Home. Phones and desktop keep their own texts. */}
      <SectionHeader title="Recently Played" tape sticker="recentlyPlayed" stickerSize={48} titleClassName="text-[length:var(--text-mobile-lg)]" className={`lg:hidden ${title.className ?? ""}`} />
      <div className="hidden lg:flex justify-between items-center mb-2 shrink-0">
        <span className={`mw-tape ${title.className ?? ""} font-pixel text-body font-bold uppercase tracking-wider text-[var(--color-dark)]`}>RECENTLY PLAYED</span>
      </div>
      {(() => {
        if (isRecentError && tracks.length === 0 && (recentError as any)?.status === 429) {
          return (
            <div className="flex items-center justify-center h-20 text-[var(--color-dark)] font-pixel text-caption font-bold text-center px-4">
              RATE LIMITED BY SPOTIFY.<br />WAIT {rateLimitTimer ?? ((recentError as any)?.retryAfter ?? 60)} SECONDS.
            </div>
          );
        }
        if (isRecentError && tracks.length === 0) {
          return <LoadError what="your recent songs" onRetry={() => void refetchRecent()} />;
        }
        return (
          <Arrive ready={!isRecentLoading} skeleton={<RowsLoading label="Loading your recent songs" rows={8} />}>
            <TrackList
              tracks={tracks}
              onPlayTrack={handlePlayTrack}
              onAddToQueue={onAddToQueue}
              onAddToPlaylist={onAddToPlaylist}
              onAddMemory={(track) => onAddMemory(track, 'track')}
              emptyMessage="NO RECENTLY PLAYED TRACKS"
            />
          </Arrive>
        );
      })()}
    </div>
  );
});
