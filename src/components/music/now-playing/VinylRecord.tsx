import React, { useState, useEffect, useRef, memo } from 'react';
import './now-playing.css';

export interface VinylRecordProps {
  currentTrack: any;
  isPaused: boolean;
  onAddMemory?: (entity: any, type: 'track' | 'artist' | 'playlist') => void;
  likeTrigger?: number;
}

import {
  LIKE_REACTION_DURATION_MS, TRACK_CHANGE_SLIDE_IN_MS,
  TRACK_CHANGE_SLIDE_OUT_MS, TRACK_CHANGE_TOTAL_MS,
} from './vinylConstants';
export {
  LIKE_REACTION_DURATION_MS, TRACK_CHANGE_SLIDE_IN_MS,
  TRACK_CHANGE_SLIDE_OUT_MS, TRACK_CHANGE_TOTAL_MS,
} from './vinylConstants';

type SleevePhase = 'idle' | 'slide-in' | 'slide-out';

export const VinylRecord = memo(function VinylRecord({
  currentTrack, isPaused, likeTrigger = 0,
}: VinylRecordProps) {
  const [isFlipped, setIsFlipped] = useState(false);
  const [displayTrack, setDisplayTrack] = useState(currentTrack);
  const [sleevePhase, setSleevePhase] = useState<SleevePhase>('idle');
  const [isDocHidden, setIsDocHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const originTrackRef = useRef(currentTrack);
  const targetTrackRef = useRef(currentTrack);
  const latestTrackRef = useRef(currentTrack);
  latestTrackRef.current = currentTrack;
  const isMidAnimationRef = useRef(false);
  const sleeveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const likeTimerRef = useRef<NodeJS.Timeout | null>(null);
  const prevLikeTriggerRef = useRef(likeTrigger);

  // Tab hidden listener for pausing animations
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => setIsDocHidden(document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // prefers-reduced-motion listener
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  const snapToTrack = (track: any) => {
    if (sleeveTimerRef.current) clearTimeout(sleeveTimerRef.current);
    isMidAnimationRef.current = false;
    setSleevePhase('idle');
    setDisplayTrack(track);
    originTrackRef.current = track;
    targetTrackRef.current = track;
  };

  const startTransition = (target: any, isReconcile = false) => {
    if (reducedMotion || (typeof document !== 'undefined' && document.hidden)) {
      snapToTrack(target);
      return;
    }

    targetTrackRef.current = target;
    isMidAnimationRef.current = true;
    setIsFlipped(false);
    setSleevePhase('slide-in');

    sleeveTimerRef.current = setTimeout(() => {
      const nextDisplay = latestTrackRef.current || target;
      setDisplayTrack(nextDisplay);
      setSleevePhase('slide-out');

      sleeveTimerRef.current = setTimeout(() => {
        setSleevePhase('idle');
        isMidAnimationRef.current = false;
        originTrackRef.current = nextDisplay;

        const latest = latestTrackRef.current;
        if (latest?.id && nextDisplay?.id !== latest.id && !isReconcile) {
          startTransition(latest, true);
        } else {
          if (latest && nextDisplay?.id !== latest.id) {
            setDisplayTrack(latest);
            originTrackRef.current = latest;
          }
        }
      }, TRACK_CHANGE_SLIDE_OUT_MS);
    }, TRACK_CHANGE_SLIDE_IN_MS);
  };

  // Sleeve animation on track change: 500ms slide-in, 650ms slide-out (1150ms total)
  useEffect(() => {
    const next = currentTrack;
    if (!next?.id) return;

    if (originTrackRef.current?.id !== next.id && targetTrackRef.current?.id !== next.id) {
      setIsFlipped(false);
    }

    if (isMidAnimationRef.current) {
      if (next.id === targetTrackRef.current?.id || next.id === originTrackRef.current?.id) return;
      snapToTrack(next);
      return;
    }

    if (originTrackRef.current?.id === next.id) {
      setDisplayTrack(next);
      return;
    }

    startTransition(next, false);
  }, [currentTrack?.id, reducedMotion]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (sleeveTimerRef.current) clearTimeout(sleeveTimerRef.current);
      if (likeTimerRef.current) clearTimeout(likeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (likeTrigger > 0 && likeTrigger !== prevLikeTriggerRef.current) {
      prevLikeTriggerRef.current = likeTrigger;
    }
  }, [likeTrigger]);

  const getArtUrl = (t: any) =>
    t?.album?.images?.[0]?.url ||
    (typeof t?.album?.images?.[0] === 'string' ? t.album.images[0] : '') ||
    '';

  const albumArtUrl = getArtUrl(displayTrack);
  const sleeveCoverTrack =
    sleevePhase === 'slide-in'
      ? originTrackRef.current
      : latestTrackRef.current || targetTrackRef.current || displayTrack;
  const sleeveArtUrl = getArtUrl(sleeveCoverTrack);

  const recordSlideClass =
    sleevePhase === 'slide-in'
      ? 'vinyl-slide-into-sleeve'
      : sleevePhase === 'slide-out'
      ? 'vinyl-slide-to-center'
      : '';

  return (
    <div
      className="relative w-full h-full flex items-center justify-center"
      style={{
        '--vinyl-reaction-duration': `${LIKE_REACTION_DURATION_MS}ms`,
        '--vinyl-slide-in-duration': `${TRACK_CHANGE_SLIDE_IN_MS}ms`,
        '--vinyl-slide-out-duration': `${TRACK_CHANGE_SLIDE_OUT_MS}ms`,
        '--vinyl-track-change-duration': `${TRACK_CHANGE_TOTAL_MS}ms`,
        '--vinyl-label-size': '25%',
      } as React.CSSProperties}
    >
      {/* Sleeve Jacket (square record sleeve showing album art) */}
      <div
        aria-hidden="true"
        className={`absolute left-0 top-1/2 -translate-y-1/2 w-4/5 aspect-square z-20 pointer-events-none vinyl-sleeve-jacket ${
          sleevePhase !== 'idle' ? 'vinyl-sleeve-jacket-active' : ''
        }`}
      >
        <div className="relative z-10 w-full h-full rounded-2xl overflow-hidden border border-[var(--color-muted)] shadow-[0_8px_20px_rgba(0,0,0,0.15)] bg-[var(--color-light)]">
          {sleeveArtUrl && (
            <img
              src={sleeveArtUrl}
              alt="Sleeve Cover"
              className="w-full h-full object-cover"
            />
          )}
          <div className="absolute right-0 top-2 bottom-2 w-1 bg-[var(--color-dark)]/50 rounded-l" />
        </div>
      </div>

      {/* Record Container */}
      <div
        className={`relative w-4/5 h-4/5 z-10 vinyl-perspective ${recordSlideClass} ${
          isDocHidden ? 'tab-hidden' : ''
        }`}
      >
        {/* 3D Flipper */}
        <div
          className={`w-full h-full relative vinyl-flipper ${
            isFlipped ? 'vinyl-flipped' : ''
          }`}
        >
          {/* Side A: Front Face (Real Button) */}
          <button
            type="button"
            inert={isFlipped ? true : undefined}
            aria-hidden={isFlipped ? true : undefined}
            onClick={() => setIsFlipped(true)}
            data-cursor="music"
            aria-label="Flip record to side B"
            title="Flip record to side B"
            className="w-full h-full rounded-full cursor-pointer relative vinyl-face focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)] transition-transform duration-300 hover:scale-[1.03] active:scale-95"
          >
            {/* Album Cover disc */}
            {albumArtUrl ? (
              <img
                src={albumArtUrl}
                alt="Album Cover"
                className={`w-full h-full object-cover rounded-full shadow-[0_8px_24px_rgba(255,105,180,0.5)] border-4 border-[#FFFFFF] origin-center ${
                  !isPaused && !isDocHidden && !isFlipped ? 'vinyl-spin-running' : ''
                }`}
              />
            ) : (
              <div
                className={`w-full h-full rounded-full bg-gradient-to-br from-[var(--color-light)] to-[var(--color-muted)] shadow-[0_8px_24px_rgba(0,0,0,0.15)] border-4 border-[#FFFFFF] origin-center ${
                  !isPaused && !isDocHidden && !isFlipped ? 'vinyl-spin-running' : ''
                }`}
              />
            )}

            {/* Center Spindle Label */}
            <div
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-gradient-to-br from-[var(--color-light)] to-[var(--color-muted)] rounded-full border-2 border-[#FFFFFF] shadow-inner flex items-center justify-center"
              style={{ width: 'var(--vinyl-label-size)', height: 'var(--vinyl-label-size)' }}
            >
              <div className="w-2.5 h-2.5 rounded-full bg-white/80 border border-[var(--color-muted)]" />
            </div>
          </button>

          {/* Side B: Back Face */}
          <div
            inert={!isFlipped ? true : undefined}
            aria-hidden={!isFlipped ? true : undefined}
            className="absolute inset-0 w-full h-full rounded-full vinyl-face vinyl-back bg-[#1F2937] border-4 border-[#374151] shadow-[0_8px_24px_rgba(0,0,0,0.4)] flex items-center justify-center overflow-hidden"
          >
            <div className="absolute inset-3 rounded-full border border-gray-700/50 pointer-events-none" />
            <div className="absolute inset-6 rounded-full border border-gray-700/30 pointer-events-none" />

            <button
              type="button"
              onClick={() => setIsFlipped(false)}
              data-cursor="music"
              aria-label="Flip record to front (side A)"
              title="Flip record to front (side A)"
              className="absolute inset-0 w-full h-full rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)]"
            />

            <div className="relative z-10 w-3/5 h-3/5 bg-[var(--color-light)] rounded-full border-2 border-[var(--color-muted)] shadow-md flex flex-col items-center justify-center p-3 text-center pointer-events-auto">
              <span className="font-pixel text-meta text-[var(--color-dark)]/70 mb-1 font-bold uppercase tracking-wider">
                Side B
              </span>
              <p className="font-pixel text-caption text-[var(--color-dark)] line-clamp-2 leading-tight font-bold px-1">
                {displayTrack?.album?.name || displayTrack?.name || 'No track loaded'}
              </p>
              {displayTrack?.album?.release_date && (
                <span className="font-pixel text-meta text-[var(--color-dark)]/70 mt-1">
                  {displayTrack.album.release_date.slice(0, 4)}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

VinylRecord.displayName = 'VinylRecord';
