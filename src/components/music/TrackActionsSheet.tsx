"use client";

import React, { useEffect } from "react";
import { ResponsiveSheet } from "@/components/ui/ResponsiveSheet";
import { useMobileTrackActionsStore } from "@/store/mobileTrackActionsStore";
import { useRetainedValue } from "@/hooks/useRetainedValue";
import { pickImage } from "@/lib/spotify/images";
import { useSpotifyMutations, useTrackSavedStatus } from "@/hooks/useSpotify";
import { haptic } from "@/lib/haptics";
import { prepareSongLink, shareSong, songLink } from "@/lib/shareSong";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { useToastStore } from "@/store/toastStore";
import { MusicNoteIcon } from "./icons";
import "./motion/player-motion.css";

const ACTION =
  "w-full min-h-[48px] px-4 rounded-xl flex items-center gap-3 text-left font-pixel text-[var(--text-mobile-base)] font-semibold text-[var(--color-dark)] hover:bg-[var(--color-light)] active:bg-[var(--color-light)] transition-[scale,background-color] duration-150 active:scale-[0.98] motion-reduce:active:scale-100";

interface TrackActionsSheetProps {
  onOpenArtist: (artistId: string) => void;
  onOpenAlbum: (albumId: string) => void;
}

export function TrackActionsSheet({ onOpenArtist, onOpenAlbum }: TrackActionsSheetProps) {
  const payload = useMobileTrackActionsStore((s) => s.payload);
  const closeTrackActions = useMobileTrackActionsStore((s) => s.closeTrackActions);
  const accountTier = useSpotifyPlayerStore((s) => s.accountTier);
  const isFree = accountTier === "free";

  const { open, value: active, onOpenChangeComplete } = useRetainedValue(payload);
  const track = active?.track;
  const coverUrl = pickImage(track?.album?.images, 96);
  const artistNames = track?.artists?.map((a: any) => a.name).join(", ") || "Unknown artist";

  const { data: isSaved } = useTrackSavedStatus(track?.id);
  const { toggleSave } = useSpotifyMutations();
  const artistId = track?.artists?.[0]?.id;
  const albumId = track?.album?.id;

  // The link of an opened sheet is on its way before anybody taps Share.
  useEffect(() => {
    if (payload) prepareSongLink(payload.track);
  }, [payload]);

  const changeLiked = (trackId: string, wasSaved: boolean, withUndo = true) => {
    const { showToast } = useToastStore.getState();
    toggleSave.mutate(
      { trackId, isSaved: wasSaved },
      {
        onSuccess: () =>
          showToast({
            message: wasSaved ? "Removed from Liked Songs" : "Saved to Liked Songs",
            onUndo: withUndo ? () => changeLiked(trackId, !wasSaved, false) : undefined,
          }),
        onError: () => {
          haptic("warning");
          showToast({ message: wasSaved ? "Couldn't remove from Liked Songs" : "Couldn't save to Liked Songs" });
        },
      }
    );
  };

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
      bodyClassName="mw-item-stagger p-4 flex flex-col gap-2"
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
              onClick={() => {
                haptic("success");
                runAction(() => active.onAddToQueue?.(track));
              }}
              className={ACTION}
            >
              Add to Queue
            </button>
          )}

          {active?.onAddToPlaylist && (
            <button
              type="button"
              onClick={() => runAction(() => active.onAddToPlaylist?.(track.uri))}
              className={ACTION}
            >
              Add to Playlist
            </button>
          )}

          {active?.onAddMemory && (
            <button
              type="button"
              onClick={() => runAction(() => active.onAddMemory?.(track))}
              className={ACTION}
            >
              Save Memory
            </button>
          )}

          {track.id && isSaved !== undefined && (
            <button type="button" onClick={() => runAction(() => changeLiked(track.id, isSaved))} className={ACTION}>
              {isSaved ? "Remove from Liked Songs" : "Save to Liked Songs"}
            </button>
          )}

          {artistId && (
            <button type="button" onClick={() => runAction(() => onOpenArtist(artistId))} className={ACTION}>
              Go to Artist
            </button>
          )}

          {albumId && (
            <button type="button" onClick={() => runAction(() => onOpenAlbum(albumId))} className={ACTION}>
              Go to Album
            </button>
          )}

          {songLink(track) && (
            <button type="button" onClick={() => runAction(() => void shareSong(track))} className={ACTION}>
              Share
            </button>
          )}

          {active?.onRemoveFromPlaylist && (
            <button
              type="button"
              onClick={() => runAction(() => active.onRemoveFromPlaylist?.(track.uri))}
              className="w-full min-h-[48px] px-4 rounded-xl flex items-center gap-3 text-left font-pixel text-[var(--text-mobile-base)] font-semibold text-[var(--color-vibrant)] hover:bg-[var(--color-light)] active:bg-[var(--color-light)] transition-[scale,background-color] duration-150 active:scale-[0.98] motion-reduce:active:scale-100"
            >
              Remove from Playlist
            </button>
          )}
        </>
      )}
    </ResponsiveSheet>
  );
}
