/* eslint-disable @typescript-eslint/no-explicit-any, @next/next/no-img-element */
"use client";

import React, { memo, useEffect, useState } from "react";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { pickImage } from "@/lib/spotify/images";
import { LikeButton } from "../LikeButton";
import { MusicNoteIcon, PlayIcon, PauseIcon } from "../icons";

export interface MobileMiniPlayerProps {
  onOpen: () => void;
  togglePlay: () => Promise<void>;
  isSaved: boolean;
  toggleSaveTrack: () => Promise<void>;
  getPositionMs: () => number;
}

export const MobileMiniPlayer = memo(function MobileMiniPlayer({
  onOpen,
  togglePlay,
  isSaved,
  toggleSaveTrack,
  getPositionMs,
}: MobileMiniPlayerProps) {
  const currentTrack = useSpotifyPlayerStore((s) => s.currentTrack);
  const isPaused = useSpotifyPlayerStore((s) => s.isPaused);
  const duration = useSpotifyPlayerStore((s) => s.duration);
  const accountTier = useSpotifyPlayerStore((s) => s.accountTier);
  const isFree = accountTier === "free";
  const [progressPct, setProgressPct] = useState(0);

  useEffect(() => {
    if (!currentTrack || !duration || isFree) {
      setProgressPct(0);
      return;
    }

    const sync = () => {
      const pos = getPositionMs();
      const pct = Math.max(0, Math.min(100, (pos / duration) * 100));
      setProgressPct(pct);
    };

    sync();
    if (isPaused) return;
    const id = window.setInterval(sync, 1000);
    return () => window.clearInterval(id);
  }, [currentTrack, duration, isPaused, isFree, getPositionMs]);

  const [imgError, setImgError] = useState(false);

  const coverUrl = currentTrack
    ? pickImage(currentTrack.album?.images, 64)
    : null;

  useEffect(() => {
    setImgError(false);
  }, [coverUrl]);
  const artistNames = currentTrack?.artists
    ? currentTrack.artists.map((a: { name: string }) => a.name).join(", ")
    : "Tap to open player";

  return (
    <div
      data-testid="mobile-mini-player"
      className="lg:hidden shrink-0 px-2.5 pb-2 pt-1 bg-transparent z-(--z-chrome)"
    >
      <div className="relative overflow-hidden rounded-2xl border-2 border-[var(--color-muted)] bg-white/95 backdrop-blur-md shadow-[0_6px_20px_rgba(32,35,63,0.12)] flex items-center gap-2 pr-2">
        {/* Progress hairline */}
        {currentTrack && !isFree && (
          <div
            className="absolute top-0 left-0 right-0 h-[3px] bg-[var(--color-light)] pointer-events-none"
            aria-hidden="true"
          >
            <div
              className="h-full bg-[var(--color-vibrant)] transition-[width] duration-300 ease-linear"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        {/* Expand area */}
        <button
          type="button"
          onClick={onOpen}
          aria-label={
            currentTrack
              ? `Open Now Playing for ${currentTrack.name}`
              : "Open Now Playing player"
          }
          className="flex-1 min-w-0 flex items-center gap-3 px-2.5 py-2 min-h-[58px] text-left cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-[var(--color-muted)] bg-[var(--color-light)] flex items-center justify-center shadow-2xs">
            {coverUrl && !imgError ? (
              <img
                src={coverUrl}
                alt=""
                width={44}
                height={44}
                onError={() => setImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <MusicNoteIcon size={20} className="text-[var(--color-vibrant)]" />
            )}
          </div>

          <div className="flex-1 min-w-0 flex flex-col justify-center">
            <span className="font-pixel text-body font-bold text-[var(--color-dark)] truncate leading-snug">
              {currentTrack ? currentTrack.name : "No track loaded"}
            </span>
            <span className="font-pixel text-caption text-[var(--color-text-muted)] truncate leading-tight">
              {artistNames}
            </span>
          </div>
        </button>

        {/* Quick Controls */}
        <div className="flex items-center gap-1 shrink-0">
          {currentTrack && (
            <LikeButton
              isSaved={isSaved}
              onToggle={toggleSaveTrack}
              disableSnoopyPop
              className="w-11 h-11 min-w-[44px] min-h-[44px]"
            />
          )}

          <button
            type="button"
            onClick={() => {
              if (!currentTrack) {
                onOpen();
              } else {
                void togglePlay();
              }
            }}
            aria-label={isPaused ? "Play" : "Pause"}
            className="mw-btn w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[var(--color-vibrant)] text-[var(--on-vibrant)] flex items-center justify-center shadow-sm"
          >
            {isPaused || !currentTrack ? (
              <PlayIcon size={18} className="ml-0.5" />
            ) : (
              <PauseIcon size={18} />
            )}
          </button>
        </div>
      </div>
    </div>
  );
});

MobileMiniPlayer.displayName = "MobileMiniPlayer";
