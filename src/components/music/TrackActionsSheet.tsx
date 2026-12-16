"use client";

import React from "react";
import { ResponsiveSheet } from "@/components/ui/ResponsiveSheet";
import { useMobileTrackActionsStore } from "@/store/mobileTrackActionsStore";
import { useRetainedValue } from "@/hooks/useRetainedValue";
import { pickImage } from "@/lib/spotify/images";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { MusicNoteIcon } from "./icons";

export function TrackActionsSheet() {
  const payload = useMobileTrackActionsStore((s) => s.payload);
  const closeTrackActions = useMobileTrackActionsStore((s) => s.closeTrackActions);
  const accountTier = useSpotifyPlayerStore((s) => s.accountTier);
  const isFree = accountTier === "free";

  const { open, value: active, onOpenChangeComplete } = useRetainedValue(payload);
  const track = active?.track;
  const coverUrl = pickImage(track?.album?.images, 96);
  const artistNames = track?.artists?.map((a: any) => a.name).join(", ") || "Unknown artist";

  const runAction = (fn?: () => void) => {
    closeTrackActions();
    fn?.();
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(open) => {
        if (!open) closeTrackActions();
      }}
      onOpenChangeComplete={onOpenChangeComplete}
      title={track?.name || "Track actions"}
      breakpoint="lg"
      backdropClassName="lg:hidden bg-black/45 backdrop-blur-xs"
      popupClassName="lg:hidden rounded-t-3xl border-t-2 border-x-2 border-b-0 border-[var(--color-muted)] bg-[var(--color-bg)] shadow-[0_-12px_36px_rgba(32,35,63,0.2)]"
      headerClassName="pt-2.5 pb-2 px-4 border-b border-[var(--color-muted)]/40 bg-white/75"
      titleClassName="font-pixel text-title font-bold text-[var(--color-dark)] truncate"
      bodyClassName="p-4 flex flex-col gap-2"
    >
      {track && (
        <>
          <div className="flex items-center gap-3 pb-3 mb-1 border-b border-[var(--color-muted)]/40">
            {coverUrl ? (
              <img
                src={coverUrl}
                alt=""
                width={48}
                height={48}
                className="w-12 h-12 rounded-[var(--radius-thumb)] object-cover shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-[var(--radius-thumb)] bg-[var(--color-muted)]/25 flex items-center justify-center shrink-0">
                <MusicNoteIcon size={22} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="font-pixel text-[var(--text-mobile-base)] font-bold text-[var(--color-dark)] truncate">
                {track.name}
              </div>
              <div className="font-pixel text-[var(--text-mobile-sm)] font-medium text-[var(--color-text-muted)] truncate">
                {artistNames}
              </div>
            </div>
          </div>

          {active?.onAddToQueue && !isFree && (
            <button
              type="button"
              onClick={() => runAction(() => active.onAddToQueue?.(track))}
              className="w-full min-h-[48px] px-4 rounded-xl flex items-center gap-3 text-left font-pixel text-[var(--text-mobile-base)] font-semibold text-[var(--color-dark)] hover:bg-[var(--color-light)] active:bg-[var(--color-light)] transition-colors"
            >
              Add to Queue
            </button>
          )}

          {active?.onAddToPlaylist && (
            <button
              type="button"
              onClick={() => runAction(() => active.onAddToPlaylist?.(track.uri))}
              className="w-full min-h-[48px] px-4 rounded-xl flex items-center gap-3 text-left font-pixel text-[var(--text-mobile-base)] font-semibold text-[var(--color-dark)] hover:bg-[var(--color-light)] active:bg-[var(--color-light)] transition-colors"
            >
              Add to Playlist
            </button>
          )}

          {active?.onAddMemory && (
            <button
              type="button"
              onClick={() => runAction(() => active.onAddMemory?.(track))}
              className="w-full min-h-[48px] px-4 rounded-xl flex items-center gap-3 text-left font-pixel text-[var(--text-mobile-base)] font-semibold text-[var(--color-dark)] hover:bg-[var(--color-light)] active:bg-[var(--color-light)] transition-colors"
            >
              Save Memory
            </button>
          )}

          {active?.onRemoveFromPlaylist && (
            <button
              type="button"
              onClick={() => runAction(() => active.onRemoveFromPlaylist?.(track.uri))}
              className="w-full min-h-[48px] px-4 rounded-xl flex items-center gap-3 text-left font-pixel text-[var(--text-mobile-base)] font-semibold text-[var(--color-vibrant)] hover:bg-[var(--color-light)] active:bg-[var(--color-light)] transition-colors"
            >
              Remove from Playlist
            </button>
          )}
        </>
      )}
    </ResponsiveSheet>
  );
}
