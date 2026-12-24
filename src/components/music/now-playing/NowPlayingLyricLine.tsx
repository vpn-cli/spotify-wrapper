"use client";

import React, { memo, useEffect, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { useLyrics } from '../lyrics/useLyrics';
import { findActiveLyricIndex } from '../lyrics/useLyricsScroll';
import { subscribeToClockJumps } from '../playback/playbackClock';
import { QuoteIcon } from '../icons';

export interface NowPlayingLyricLineProps {
  trackId: string | null | undefined;
  trackName?: string;
  artistName?: string;
  durationMs?: number;
  getPositionMs: () => number;
  isPaused: boolean;
  /** False while Now Playing is closed or covered: the line does not update then (Phase 3 pause rule). */
  isActive: boolean;
  reducedMotion: boolean;
  onOpenLyrics: () => void;
}

// The longest sleep between two reads of the position. A seek wakes the line at once (clock jump),
// so this only bounds the error of a timer that the browser slowed down.
const MAX_SLEEP_MS = 4000;
const MIN_SLEEP_MS = 40;

// Both lines of a crossfade lie on the same place, so a new line moves nothing.
const LINE_TEXT_CLASS =
  'absolute inset-0 truncate text-left font-pixel text-body font-semibold leading-6 text-[var(--color-dark)]';

/**
 * The current lyric line under the record (PR-30). Same lyrics data and same line rule as LyricsView
 * (`useLyrics`, `findActiveLyricIndex`). It does not run a frame loop: it sleeps until the next line starts.
 * The slot keeps its height with and without lyrics, so nothing moves when a line comes or goes.
 */
export const NowPlayingLyricLine = memo(function NowPlayingLyricLine({
  trackId,
  trackName,
  artistName,
  durationMs,
  getPositionMs,
  isPaused,
  isActive,
  reducedMotion,
  onOpenLyrics,
}: NowPlayingLyricLineProps) {
  const { lyricsData } = useLyrics(trackId, trackName, artistName, durationMs);
  const synced = lyricsData?.synced && lyricsData.synced.length > 0 ? lyricsData.synced : null;
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    if (!synced) {
      setActiveIndex(-1);
      return;
    }
    if (!isActive) return;

    let timer: number | undefined;
    const read = () => {
      window.clearTimeout(timer);
      if (document.hidden) return; // It reads the position again when the page comes back.
      const positionMs = getPositionMs();
      const index = findActiveLyricIndex(synced, positionMs);
      setActiveIndex(index);
      if (isPaused) return;
      const next = synced[index + 1];
      if (!next) return;
      const sleepMs = Math.min(MAX_SLEEP_MS, Math.max(MIN_SLEEP_MS, next.timeMs - positionMs));
      timer = window.setTimeout(read, sleepMs);
    };

    read();
    const unsubscribe = subscribeToClockJumps(read);
    document.addEventListener('visibilitychange', read);
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
      document.removeEventListener('visibilitychange', read);
    };
  }, [synced, isActive, isPaused, getPositionMs]);

  const text = synced && activeIndex >= 0 ? synced[activeIndex]?.text?.trim() ?? '' : '';

  if (!text) {
    return <div data-testid="np-lyric-line" data-lyric-index={-1} className="mw-np-lyric-slot" aria-hidden="true" />;
  }

  return (
    <button
      type="button"
      data-testid="np-lyric-line"
      data-lyric-index={activeIndex}
      onClick={onOpenLyrics}
      // The name of the button is the line itself (the text on the screen); the title tells what a tap does.
      title="Open lyrics"
      className="mw-np-lyric-slot mw-np-lyric-button"
    >
      <QuoteIcon size={12} className="shrink-0 text-[var(--color-vibrant)]" />
      <span className="relative flex-1 min-w-0 h-6">
        {reducedMotion ? (
          <span data-lyric-text className={LINE_TEXT_CLASS}>
            {text}
          </span>
        ) : (
          <AnimatePresence initial={false}>
            <m.span
              key={activeIndex}
              data-lyric-text
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: 'linear' }}
              className={LINE_TEXT_CLASS}
            >
              {text}
            </m.span>
          </AnimatePresence>
        )}
      </span>
    </button>
  );
});

NowPlayingLyricLine.displayName = 'NowPlayingLyricLine';
