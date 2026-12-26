"use client";

import React, { useEffect, useCallback } from "react";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { useSpotifySession, useSpotifyMutations } from "@/hooks/useSpotify";
import { getSharedPositionMs } from "../playback/playbackClock";
import { ArrowUpRightIcon } from "../icons";
import {
  togglePlayGlobal,
  nextTrackGlobal,
  prevTrackGlobal,
  seekGlobal,
} from "../playback/globalPlaybackActions";
import { useMusicView, isStandaloneMode } from "../hooks/useMusicView";
import { PaletteBackground } from "../palette/PaletteBackground";
import { SongLikeButton } from "../SongLikeButton";
import { CushionClipDefs, CushionCover } from "../CushionShape";
import { ProgressBar } from "../now-playing/ProgressBar";
import { PlayPauseIcon } from "../motion/IconSwap";
import { SongSwap } from "../motion/SongSwap";
import { nudge } from "../motion/play";
import { noteSkip } from "../motion/songDirection";
import { haptic } from "@/lib/haptics";
import "./widget.css";

const noop = () => {};

/**
 * The small player: a paper sticker with the cover, the song and the buttons. The CSS picks the shape: a low
 * card in the small window of a PC (440 x 210), a tall one on a phone. The record behind the cover is out
 * while the song plays and goes back into its sleeve on a pause.
 */
export function WidgetPlayer({ floating }: { /** The small window over all programs (floatingPlayer.tsx). */ floating?: Window }) {
  const { expandToFull: showFull } = useMusicView();
  const expandToFull = floating
    ? () => {
        floating.close();
        window.focus();
      }
    : showFull;
  const { data: sessionData } = useSpotifySession();
  const token = sessionData?.accessToken || null;

  const currentTrack = useSpotifyPlayerStore((s) => s.currentTrack);
  const isPaused = useSpotifyPlayerStore((s) => s.isPaused);
  const accountTier = useSpotifyPlayerStore((s) => s.accountTier);

  const isLoading = accountTier === "unknown";
  const isFree = accountTier === "free";

  const { toggleSave } = useSpotifyMutations();

  // The installed app on a PC: its window takes the size of the card.
  useEffect(() => {
    if (floating || !isStandaloneMode()) return;
    try {
      window.resizeTo(440, 210);
    } catch {
      // Not allowed: the card stands in the middle of the window
    }
  }, [floating]);

  const handleToggleLike = useCallback(async (save: boolean) => {
    if (!token || !currentTrack?.id) return;
    try {
      await toggleSave.mutateAsync({ trackId: currentTrack.id, isSaved: !save });
    } catch (err) {
      console.error("[WidgetPlayer] toggleLike error:", err);
      haptic("warning");
    }
  }, [token, currentTrack?.id, toggleSave]);

  const seek = useCallback((positionMs: number) => void seekGlobal(Math.round(positionMs)), []);

  const skip = (button: HTMLElement, direction: 1 | -1) => {
    haptic("tap");
    noteSkip(direction);
    nudge(button.querySelector("svg"), direction);
    if (direction === 1) nextTrackGlobal();
    else prevTrackGlobal();
  };

  const artUrl =
    currentTrack?.album?.images?.[0]?.url ||
    (typeof currentTrack?.album?.images?.[0] === "string" ? currentTrack.album.images[0] : null) ||
    "/icons/app/icon-512.png";

  const title = !token ? "NOT SIGNED IN" : currentTrack?.name || "Nothing playing yet";
  const artistName = !token
    ? "Open the full app to sign in"
    : currentTrack?.artists
    ? currentTrack.artists.map((a: { name: string }) => a.name).join(", ")
    : "Select music in full app";
  const playLabel = isLoading ? "Loading player" : isFree ? "Open in Spotify" : isPaused ? "Play" : "Pause";

  return (
    <div className="mw-widget-page selection:bg-[var(--color-muted)]/40">
      {!floating && <PaletteBackground currentTrack={currentTrack} />}
      <CushionClipDefs />
      <div aria-hidden="true" className="mw-widget-dots absolute inset-0" />

      <div className="mw-widget app-region-drag select-none">
        <span aria-hidden="true" className="mw-deck-tape mw-widget-tape absolute rounded-[2px]" />

        <div className="mw-widget-art" data-playing={!isPaused && !!token}>
          <span aria-hidden="true" className="mw-queue-record mw-widget-record" />
          <CushionCover sticker>
            <SongSwap songKey={currentTrack?.id} travel="cover" className="w-full h-full">
              <img src={artUrl} alt={currentTrack?.album?.name || "Album Artwork"} className="w-full h-full object-cover" />
            </SongSwap>
          </CushionCover>
        </div>

        <button
          onClick={expandToFull}
          className="mw-widget-expand mw-btn mw-paper-btn app-region-no-drag rounded-full flex items-center justify-center text-[var(--color-dark)] cursor-pointer"
          title="Expand to full player"
          aria-label="Expand to full player"
        >
          <svg className="w-4 h-4 stroke-current fill-none" viewBox="0 0 24 24" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 3h6v6" />
            <path d="M9 21H3v-6" />
            <path d="M21 3l-7 7" />
            <path d="M3 21l7-7" />
          </svg>
        </button>

        <div className="mw-widget-words">
          <SongSwap songKey={currentTrack?.id} className="min-w-0 overflow-hidden">
            <div className="mw-widget-title font-pixel font-bold text-[var(--color-dark)] truncate" title={title}>
              {title}
            </div>
            <div className="font-pixel text-body text-[var(--color-text-muted)] truncate leading-tight" title={artistName}>
              {artistName}
            </div>
          </SongSwap>
        </div>

        {!token ? (
          <div className="mw-widget-deck flex items-center">
            <button
              onClick={expandToFull}
              className="mw-btn-primary app-region-no-drag inline-flex items-center gap-2 cursor-pointer"
            >
              <ArrowUpRightIcon size={14} />
              <span>Open Full App</span>
            </button>
          </div>
        ) : (
          <>
            {!isFree && (
              <div className="mw-widget-seek app-region-no-drag">
                <ProgressBar getPositionMs={getSharedPositionMs} onSeek={seek} onDragSeek={noop} />
              </div>
            )}

            <div className="mw-widget-deck mw-deck app-region-no-drag rounded-full flex items-center justify-between">
              <button
                onClick={(e) => skip(e.currentTarget, -1)}
                className="mw-widget-key kitty-music-control rounded-full flex items-center justify-center text-[var(--color-dark)] active:scale-95 transition-transform cursor-pointer"
                aria-label="Previous track"
                title="Previous"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="19 20 9 12 19 4 19 20" />
                  <line x1="5" y1="4" x2="5" y2="20" strokeWidth="2.5" />
                </svg>
              </button>

              <button
                onClick={() => {
                  haptic("tap");
                  void togglePlayGlobal();
                }}
                disabled={isLoading}
                className={`mw-widget-play mw-deck-play kitty-music-control rounded-full flex items-center justify-center text-[var(--on-vibrant)] active:scale-95 transition-transform ${
                  isFree ? "bg-[#1DB954] mw-deck-play-free" : "bg-[var(--color-vibrant)]"
                } ${isLoading ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
                aria-label={playLabel}
                title={playLabel}
              >
                {isLoading ? (
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                ) : isFree ? (
                  <svg className="w-5 h-5 fill-current ml-0.5" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                ) : (
                  <PlayPauseIcon
                    isPaused={isPaused}
                    play={
                      <svg className="w-5 h-5 ml-0.5" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polygon points="6 4 20 12 6 20 6 4" />
                      </svg>
                    }
                    pause={
                      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="6" y="4" width="4" height="16" rx="1.5" />
                        <rect x="14" y="4" width="4" height="16" rx="1.5" />
                      </svg>
                    }
                  />
                )}
              </button>

              <button
                onClick={(e) => skip(e.currentTarget, 1)}
                className="mw-widget-key kitty-music-control rounded-full flex items-center justify-center text-[var(--color-dark)] active:scale-95 transition-transform cursor-pointer"
                aria-label="Next track"
                title="Next"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="5 4 15 12 5 20 5 4" />
                  <line x1="19" y1="4" x2="19" y2="20" strokeWidth="2.5" />
                </svg>
              </button>

            </div>
            <SongLikeButton trackId={currentTrack?.id} onToggle={handleToggleLike} className="mw-widget-like mw-btn mw-paper-btn app-region-no-drag rounded-full" />
          </>
        )}
      </div>
    </div>
  );
}
