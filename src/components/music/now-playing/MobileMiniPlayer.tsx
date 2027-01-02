/* eslint-disable @typescript-eslint/no-explicit-any, @next/next/no-img-element */
"use client";

import React, { memo, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useSeason } from "@/lib/season";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { pickImage } from "@/lib/spotify/images";
import { useReportMobileBottomBarHeight } from "@/hooks/useMobileBottomBarHeight";
import { useIsChromeHidden, useIsChromeInert } from "@/context/OverlayStackContext";
import { SongLikeButton } from "../SongLikeButton";
import { MusicNoteIcon } from "../icons";
import { PlayPauseIcon } from "../motion/IconSwap";
import { SongSwap } from "../motion/SongSwap";
import { haptic } from "@/lib/haptics";

// Loaded only in the New Year. When it does not come over a weak network, the app goes on without it.
const PartyHat = dynamic(() => import("../season/Tinsel").then((m) => m.PartyHat, () => () => null), { ssr: false });

export interface MobileMiniPlayerProps {
  onOpen: () => void;
  onPressStart?: () => void;
  togglePlay: () => Promise<void>;
  /** Only for a view that already knows it. Without it, the star reads the song's own state. */
  isSaved?: boolean;
  toggleSaveTrack: (save: boolean) => Promise<void>;
  getPositionMs: () => number;
  coverRef?: React.RefObject<HTMLDivElement | null>;
  triggerRef?: React.RefObject<HTMLButtonElement | null>;
  isCoverHidden?: boolean;
  isInert?: boolean;
}

export const MobileMiniPlayer = memo(function MobileMiniPlayer({
  onOpen,
  onPressStart,
  togglePlay,
  isSaved,
  toggleSaveTrack,
  getPositionMs,
  coverRef,
  triggerRef,
  isCoverHidden = false,
  isInert = false,
}: MobileMiniPlayerProps) {
  const isChromeInert = useIsChromeInert();
  const isChromeHidden = useIsChromeHidden();
  const resolvedInert = isInert || isChromeInert;
  const resolvedHidden = isInert || isChromeHidden;
  const currentTrack = useSpotifyPlayerStore((s) => s.currentTrack);
  const isPaused = useSpotifyPlayerStore((s) => s.isPaused);
  const duration = useSpotifyPlayerStore((s) => s.duration);
  const accountTier = useSpotifyPlayerStore((s) => s.accountTier);
  const isFree = accountTier === "free";
  const isNewYear = useSeason() === "newyear";
  const containerRef = useRef<HTMLDivElement>(null);
  const hairlineFillRef = useRef<HTMLDivElement>(null);

  useReportMobileBottomBarHeight("miniPlayer", containerRef, true);

  useEffect(() => {
    const el = hairlineFillRef.current;
    if (!el) return;

    if (!currentTrack || !duration || isFree) {
      el.style.transform = "scaleX(0)";
      return;
    }

    // One step a second, about a pixel and a half. No glide: that would draw 13 more pictures each second.
    const sync = () => {
      const ratio = Math.max(0, Math.min(1, getPositionMs() / duration));
      el.style.transform = `scaleX(${ratio})`;
    };
    let id: number | undefined;
    const run = () => {
      window.clearInterval(id);
      // Nobody sees the line under Now Playing or on a hidden page. It is right again when it shows.
      if (isChromeInert || document.hidden) return;
      sync();
      if (!isPaused) id = window.setInterval(sync, 1000);
    };

    run();
    document.addEventListener("visibilitychange", run);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", run);
    };
  }, [currentTrack, duration, isPaused, isFree, isChromeInert, getPositionMs]);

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
      ref={containerRef}
      data-testid="mobile-mini-player"
      inert={resolvedInert ? true : undefined}
      aria-hidden={resolvedHidden ? true : undefined}
      className="lg:hidden relative shrink-0 px-2.5 pb-2 pt-1 bg-transparent z-(--z-chrome)"
    >
      <div className="relative overflow-hidden rounded-2xl border-2 border-[var(--color-muted)] bg-white/95 shadow-[var(--shadow-mini-player)] flex items-center gap-2 pr-2">
        {/* Progress hairline */}
        {currentTrack && !isFree && (
          <div
            className="absolute top-0 left-0 right-0 h-[3px] bg-[var(--color-light)] pointer-events-none"
            aria-hidden="true"
          >
            <div
              ref={hairlineFillRef}
              className="h-full w-full origin-left bg-[var(--color-vibrant)]"
              style={{ transform: "scaleX(0)" }}
            />
          </div>
        )}

        {/* Expand area */}
        <button
          ref={triggerRef}
          type="button"
          onPointerDown={() => onPressStart?.()}
          onClick={onOpen}
          className="flex-1 min-w-0 flex items-center gap-3 px-2.5 py-2 min-h-[58px] text-left cursor-pointer rounded-l-2xl transition-[transform,scale,background-color] duration-75 active:scale-[0.985] active:bg-[var(--color-light)]/50 motion-reduce:active:scale-100"
        >
          <div
            ref={coverRef}
            className={`w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-[var(--color-muted)] bg-[var(--color-light)] flex items-center justify-center shadow-2xs ${
              isCoverHidden ? "opacity-0" : "opacity-100"
            }`}
          >
            <SongSwap songKey={currentTrack?.id} travel="cover" className="w-full h-full" contentClassName="flex items-center justify-center">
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
            </SongSwap>
          </div>

          <div className="flex-1 min-w-0 overflow-hidden">
            <SongSwap songKey={currentTrack?.id} contentClassName="flex flex-col justify-center">
              <span className="font-pixel text-body font-semibold text-[var(--color-dark)] truncate leading-snug">
                {currentTrack ? currentTrack.name : "Nothing playing yet"}
              </span>
              <span className="font-pixel text-caption text-[var(--color-text-muted)] truncate leading-tight">
                {artistNames}
              </span>
            </SongSwap>
            <span className="sr-only">, open Now Playing</span>
          </div>
        </button>

        {/* Quick Controls */}
        <div className="flex items-center gap-1 shrink-0">
          {currentTrack && (
            <SongLikeButton
              trackId={currentTrack.id}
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
                haptic("tap");
                void togglePlay();
              }
            }}
            aria-label={isPaused ? "Play" : "Pause"}
            className="mw-btn mw-deck-play w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[var(--color-vibrant)] text-[var(--on-vibrant)] flex items-center justify-center"
          >
            <PlayPauseIcon isPaused={isPaused || !currentTrack} size={18} />
          </button>
        </div>
      </div>
      {isNewYear && <PartyHat />}
    </div>
  );
});

MobileMiniPlayer.displayName = "MobileMiniPlayer";
