"use client";

import React, { memo, useRef } from 'react';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { haptic } from '@/lib/haptics';
import { cssSpring } from '@/lib/motion/presets';
import { PlayPauseIcon } from '../motion/IconSwap';
import { nudge, play, prefersReducedMotion } from '../motion/play';
import { noteSkip, type SongDirection } from '../motion/songDirection';
import { useOnChange } from '../motion/useOnChange';
import '../motion/player-motion.css';

export interface PlaybackControlsProps {
  token: string | null;
  togglePlay: () => Promise<void>;
  prevTrack: () => void;
  nextTrack: () => void;
  toggleShuffle: () => Promise<void>;
  toggleRepeat: () => Promise<void>;
  isPanelInactive?: boolean;
  /** No song yet: the buttons are there, but they rest. */
  isEmpty?: boolean;
}

export const PlaybackControls = memo(function PlaybackControls({
  token,
  togglePlay,
  prevTrack,
  nextTrack,
  toggleShuffle,
  toggleRepeat,
  isPanelInactive = false,
  isEmpty = false,
}: PlaybackControlsProps) {
  const isShuffle = useSpotifyPlayerStore((s) => s.isShuffle);
  const isReady = useSpotifyPlayerStore((s) => s.isReady);
  const isPaused = useSpotifyPlayerStore((s) => s.isPaused);
  const accountTier = useSpotifyPlayerStore((s) => s.accountTier);
  const repeatMode = useSpotifyPlayerStore((s) => s.repeatMode);

  const isLoading = accountTier === 'unknown';
  const isFree = accountTier === 'free';

  const shuffleIconRef = useRef<SVGSVGElement>(null);
  const repeatIconRef = useRef<SVGGElement>(null);
  // One turn for one change of state. The icons look the same after half a turn, so nothing has to turn back.
  const turn = (icon: SVGElement | null, from: string) => {
    if (!prefersReducedMotion()) play(icon, [{ transform: from }, { transform: 'none' }], { id: 'turn', ...cssSpring.snappy });
  };
  useOnChange(isShuffle, () => turn(shuffleIconRef.current, 'scaleY(-1)'));
  useOnChange(repeatMode, () => turn(repeatIconRef.current, 'rotate(-180deg)'));

  const skip = (button: HTMLElement, direction: SongDirection) => {
    haptic('tap');
    noteSkip(direction);
    nudge(button.querySelector('svg'), direction);
    if (direction === 1) nextTrack();
    else prevTrack();
  };

  return (
    <div data-testid="np-main-controls" className="mw-deck relative flex items-center justify-between w-full mt-2.5 lg:mt-3 px-3 py-1.5 rounded-full">
      {/* The strip is a sticker taped to the page (round 4). Decoration only. */}
      <span aria-hidden="true" className="mw-deck-tape absolute -top-2 left-6 rounded-[2px]" />
      {/* Shuffle Button: 44px on phones, 40px on desktop */}
      <button
        onClick={toggleShuffle}
        data-cursor="music"
        className={`kitty-music-control relative w-11 h-11 min-w-[44px] min-h-[44px] lg:w-10 lg:h-10 lg:min-w-[40px] lg:min-h-[40px] rounded-full flex items-center justify-center transition-transform duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)] focus-visible:ring-offset-2 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:active:scale-100 ${
          isShuffle
            ? 'text-[var(--on-vibrant)]'
            : 'bg-transparent text-[var(--color-dark)] hover:bg-[var(--color-dark)]/5'
        }`}
        disabled={isEmpty || (!isReady && !token)}
        aria-label="Shuffle"
        title="Shuffle"
      >
        <span aria-hidden="true" className="mw-mode-fill shadow-xs" data-on={isShuffle} />
        <svg ref={shuffleIconRef} className="relative w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 3h5v5" />
          <path d="M4 20l5.5-5.5M21 3l-7.5 7.5" />
          <path d="M21 21v-5h-5" />
          <path d="M4 4l16 16" />
        </svg>
        <span aria-hidden="true" className="mw-mode-dot" data-on={isShuffle} />
      </button>

      {/* Previous Track */}
      <button
        onClick={(e) => skip(e.currentTarget, -1)}
        data-cursor="music"
        className="kitty-music-control w-11 h-11 min-w-[44px] min-h-[44px] lg:w-10 lg:h-10 lg:min-w-[40px] lg:min-h-[40px] rounded-full flex items-center justify-center bg-transparent text-[var(--color-dark)] hover:bg-[var(--color-dark)]/5 transition-transform duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)] focus-visible:ring-offset-2 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:active:scale-100"
        disabled={isEmpty || (!isReady && !token)}
        aria-label="Previous track"
        title="Previous"
      >
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="19 20 9 12 19 4 19 20" />
          <line x1="5" y1="4" x2="5" y2="20" strokeWidth="2.5" />
        </svg>
      </button>

      {/* Play / Pause: 64px on phones (PR-6), 56px on desktop, with a soft ring */}
      <button
        onClick={() => {
          haptic('tap');
          void togglePlay();
        }}
        data-cursor="music"
        className={`kitty-music-control mw-deck-play ${!isPaused && !isFree && !isLoading && !isPanelInactive ? 'kitty-play-pulse' : ''} w-16 h-16 min-w-[64px] min-h-[64px] lg:w-14 lg:h-14 lg:min-w-[56px] lg:min-h-[56px] rounded-full flex items-center justify-center text-[var(--on-vibrant)] transition-transform duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)] focus-visible:ring-offset-2 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:active:scale-100 ${
          isFree
            ? 'bg-[#1DB954] mw-deck-play-free'
            : 'bg-[var(--color-vibrant)]'
        }`}
        disabled={isEmpty || isLoading || (!isReady && !token && accountTier === 'premium')}
        aria-label={
          isLoading
            ? 'Loading player'
            : isFree
            ? 'Open in Spotify'
            : isPaused
            ? 'Play'
            : 'Pause'
        }
        title={
          isLoading
            ? 'Loading player'
            : isFree
            ? 'Open in Spotify'
            : isPaused
            ? 'Play'
            : 'Pause'
        }
      >
        {isLoading ? (
          <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
        ) : isFree ? (
          <span className="font-pixel text-caption leading-tight text-center px-1 font-bold">
            OPEN IN<br />SPOTIFY
          </span>
        ) : (
          <PlayPauseIcon
            isPaused={isPaused}
            play={
              <svg className="w-6 h-6 ml-0.5" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polygon points="6 4 20 12 6 20 6 4" />
              </svg>
            }
            pause={
              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="6" y="4" width="4" height="16" rx="1.5" />
                <rect x="14" y="4" width="4" height="16" rx="1.5" />
              </svg>
            }
          />
        )}
      </button>

      {/* Next Track */}
      <button
        onClick={(e) => skip(e.currentTarget, 1)}
        data-cursor="music"
        className="kitty-music-control w-11 h-11 min-w-[44px] min-h-[44px] lg:w-10 lg:h-10 lg:min-w-[40px] lg:min-h-[40px] rounded-full flex items-center justify-center bg-transparent text-[var(--color-dark)] hover:bg-[var(--color-dark)]/5 transition-transform duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)] focus-visible:ring-offset-2 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:active:scale-100"
        disabled={isEmpty || (!isReady && !token)}
        aria-label="Next track"
        title="Next"
      >
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="5 4 15 12 5 20 5 4" />
          <line x1="19" y1="4" x2="19" y2="20" strokeWidth="2.5" />
        </svg>
      </button>

      {/* Repeat Button */}
      <button
        onClick={toggleRepeat}
        data-cursor="music"
        className={`kitty-music-control relative w-11 h-11 min-w-[44px] min-h-[44px] lg:w-10 lg:h-10 lg:min-w-[40px] lg:min-h-[40px] rounded-full flex items-center justify-center transition-transform duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)] focus-visible:ring-offset-2 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:active:scale-100 ${
          repeatMode !== 'off'
            ? 'text-[var(--on-vibrant)]'
            : 'bg-transparent text-[var(--color-dark)] hover:bg-[var(--color-dark)]/5'
        }`}
        disabled={isEmpty || (!isReady && !token)}
        aria-label="Repeat mode"
        title={
          repeatMode === 'off'
            ? 'Enable Repeat'
            : repeatMode === 'context'
            ? 'Repeat: All (Click for Repeat 1)'
            : 'Repeat: One (Click to turn off)'
        }
      >
        <span aria-hidden="true" className="mw-mode-fill shadow-xs" data-on={repeatMode !== 'off'} />
        <svg className="relative w-4 h-4 overflow-visible" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <g ref={repeatIconRef} className="mw-mode-arrows">
            <polyline points="17 1 21 5 17 9" />
            <path d="M3 11V9a4 4 0 0 1 4-4h14" />
            <polyline points="7 23 3 19 7 15" />
            <path d="M21 13v2a4 4 0 0 1-4 4H3" />
          </g>
          <text x="12" y="14.5" textAnchor="middle" fontSize="8" fontWeight="bold" fill="currentColor" stroke="none" className="font-pixel mw-mode-one" data-on={repeatMode === 'track'}>1</text>
        </svg>
        <span aria-hidden="true" className="mw-mode-dot" data-on={repeatMode === 'context'} />
      </button>
    </div>
  );
});

PlaybackControls.displayName = 'PlaybackControls';
