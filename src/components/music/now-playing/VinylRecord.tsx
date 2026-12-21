import React, { useState, useEffect, useRef, useMemo, memo } from 'react';
import { useMemoriesStore } from '@/store/useMemoriesStore';
import { trackChange, SNOOPY_STICKERS_ENABLED } from '../stickerConfig';
import { useIsBelowBreakpoint } from '@/hooks/useIsBelowBreakpoint';
import { rampSpinRate, setSpinRate } from './vinylSpin';
import './now-playing.css';

export interface VinylRecordProps {
  currentTrack: any;
  isPaused: boolean;
  onAddMemory?: (entity: any, type: 'track' | 'artist' | 'playlist') => void;
  likeTrigger?: number;
  isPanelInactive?: boolean;
  morphTargetRef?: React.RefObject<HTMLDivElement | null>;
  isRecordHidden?: boolean;
}

import {
  LIKE_REACTION_DURATION_MS, TRACK_CHANGE_SLIDE_IN_MS,
  TRACK_CHANGE_SLIDE_OUT_MS, TRACK_CHANGE_TOTAL_MS,
  VINYL_SPIN_DOWN_MS, VINYL_SPIN_UP_MS,
} from './vinylConstants';
import { FALLBACK_COVER_URL } from '@/lib/spotify/images';
export {
  LIKE_REACTION_DURATION_MS, TRACK_CHANGE_SLIDE_IN_MS,
  TRACK_CHANGE_SLIDE_OUT_MS, TRACK_CHANGE_TOTAL_MS,
} from './vinylConstants';

type SleevePhase = 'idle' | 'slide-in' | 'slide-out';

export const VinylRecord = memo(function VinylRecord({
  currentTrack,
  isPaused,
  onAddMemory,
  likeTrigger = 0,
  isPanelInactive = false,
  morphTargetRef,
  isRecordHidden = false,
}: VinylRecordProps) {
  const [isFlipped, setIsFlipped] = useState(false);
  const [displayTrack, setDisplayTrack] = useState(currentTrack);
  const [sleevePhase, setSleevePhase] = useState<SleevePhase>('idle');
  const [currentTrackChangeSticker, setCurrentTrackChangeSticker] = useState<string | null>(null);
  const [isLikeReacting, setIsLikeReacting] = useState(false);
  const [isDocHidden, setIsDocHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const originTrackRef = useRef(currentTrack);
  const targetTrackRef = useRef(currentTrack);
  const latestTrackRef = useRef(currentTrack);
  latestTrackRef.current = currentTrack;
  const trackChangeIndexRef = useRef(0);
  const isMidAnimationRef = useRef(false);
  const sleeveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const likeTimerRef = useRef<NodeJS.Timeout | null>(null);
  const prevLikeTriggerRef = useRef(likeTrigger);
  // Rule 3: the toy record player (tonearm, platter, face label, speed ramp) is for phones.
  // Desktop keeps its record as it was.
  const isToyPlayer = useIsBelowBreakpoint('lg');
  const discRef = useRef<HTMLImageElement | null>(null);
  const spinRef = useRef<Animation | null>(null);
  const spinRateRef = useRef(1);

  // Tab hidden listener for pausing animations
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => setIsDocHidden(document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);
    const isSuspended = isDocHidden || isPanelInactive;

  return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // prefers-reduced-motion listener
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', handler);
    const isSuspended = isDocHidden || isPanelInactive;

  return () => mq.removeEventListener?.('change', handler);
  }, []);

  // Memory lookup using pre-loaded store data without fetching
  const memories = useMemoriesStore((s) => s.memories);
  const trackUri = currentTrack?.uri || (currentTrack?.id ? `spotify:track:${currentTrack.id}` : null);
  const currentMemory = useMemo(() => {
    if (!trackUri) return null;
    return memories.find((m) => m.spotifyUri === trackUri) || null;
  }, [memories, trackUri]);

  const snapToTrack = (track: any) => {
    if (sleeveTimerRef.current) clearTimeout(sleeveTimerRef.current);
    isMidAnimationRef.current = false;
    setSleevePhase('idle');
    setCurrentTrackChangeSticker(null);
    setDisplayTrack(track);
    originTrackRef.current = track;
    targetTrackRef.current = track;
  };

  const startTransition = (target: any, isReconcile = false) => {
    if (reducedMotion || isPanelInactive || (typeof document !== 'undefined' && document.hidden)) {
      snapToTrack(target);
      return;
    }

    targetTrackRef.current = target;
    isMidAnimationRef.current = true;
    setIsFlipped(false);

    const sticker = SNOOPY_STICKERS_ENABLED && trackChange.length > 0
      ? trackChange[trackChangeIndexRef.current++ % trackChange.length] : null;
    setCurrentTrackChangeSticker(sticker);

    setSleevePhase('slide-in');

    sleeveTimerRef.current = setTimeout(() => {
      const nextDisplay = latestTrackRef.current || target;
      setDisplayTrack(nextDisplay);
      setSleevePhase('slide-out');

      sleeveTimerRef.current = setTimeout(() => {
        setSleevePhase('idle');
        setCurrentTrackChangeSticker(null);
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

    if (isPanelInactive) {
      snapToTrack(next);
      return;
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
  }, [currentTrack?.id, reducedMotion, isPanelInactive]);

  useEffect(() => {
    if (isPanelInactive) {
      if (likeTimerRef.current) clearTimeout(likeTimerRef.current);
      setIsLikeReacting(false);
    }
  }, [isPanelInactive]);

  // Clean up timers on unmount
  useEffect(() => {
    const isSuspended = isDocHidden || isPanelInactive;

  return () => {
      if (sleeveTimerRef.current) clearTimeout(sleeveTimerRef.current);
      if (likeTimerRef.current) clearTimeout(likeTimerRef.current);
    };
  }, []);

  // Like reaction (sticker r2c1 rides one turn around inner label rim, fades)
  useEffect(() => {
    if (likeTrigger > 0 && likeTrigger !== prevLikeTriggerRef.current) {
      prevLikeTriggerRef.current = likeTrigger;
      if (!reducedMotion && !isDocHidden && !isPanelInactive) {
        setIsLikeReacting(true);
        if (likeTimerRef.current) clearTimeout(likeTimerRef.current);
        likeTimerRef.current = setTimeout(() => {
          setIsLikeReacting(false);
        }, LIKE_REACTION_DURATION_MS);
      }
    }
  }, [likeTrigger, reducedMotion, isDocHidden, isPanelInactive]);

  const getArtUrl = (t: any) =>
    t?.album?.images?.[0]?.url ||
    (typeof t?.album?.images?.[0] === 'string' ? t.album.images[0] : '') ||
    FALLBACK_COVER_URL;

  const rawAlbumArtUrl = getArtUrl(displayTrack);
  const sleeveCoverTrack =
    sleevePhase === 'slide-in'
      ? originTrackRef.current
      : latestTrackRef.current || targetTrackRef.current || displayTrack;
  const rawSleeveArtUrl = getArtUrl(sleeveCoverTrack);

  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});
  const albumArtUrl = brokenUrls[rawAlbumArtUrl] ? FALLBACK_COVER_URL : rawAlbumArtUrl;
  const sleeveArtUrl = brokenUrls[rawSleeveArtUrl] ? FALLBACK_COVER_URL : rawSleeveArtUrl;
  const markBroken = (url: string) => {
    if (url && url !== FALLBACK_COVER_URL) {
      setBrokenUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
    }
  };

  const recordSlideClass =
    sleevePhase === 'slide-in'
      ? 'vinyl-slide-into-sleeve'
      : sleevePhase === 'slide-out'
      ? 'vinyl-slide-to-center'
      : '';

  const isSuspended = isDocHidden || isPanelInactive;
  const isSpinning = !isPaused && !isSuspended && !isFlipped;
  // The arm rests on the record only while it turns. It lifts for a pause, a flip and a record change.
  const isArmDown = isSpinning && sleevePhase === 'idle';

  // Phones: the record keeps its angle when it stops, and it changes speed like a real platter.
  // The spin is one CSS animation; this effect only plays, pauses and changes its speed.
  useEffect(() => {
    if (!isToyPlayer) return;
    const spin = (discRef.current?.getAnimations?.() ?? []).find(
      (animation) => (animation as CSSAnimation).animationName === 'vinyl-spin'
    );
    if (!spin) {
      // Reduced motion removes the animation.
      spinRef.current = null;
      return;
    }
    if (spinRef.current !== spin) {
      // CSS starts a new animation at full speed.
      spinRef.current = spin;
      spinRateRef.current = 1;
      if (!isSpinning) {
        spin.pause();
        spinRateRef.current = 0;
        return;
      }
    }
    if (isSuspended) {
      // A hidden page or a closed sheet stops the record at once.
      spin.pause();
      spinRateRef.current = 0;
      return;
    }
    const from = spin.playState === 'paused' ? 0 : spinRateRef.current;
    const to = isSpinning ? 1 : 0;
    if (from === to) return;
    if (to === 1) {
      setSpinRate(spin, Math.max(from, 0.05));
      spin.play();
    }
    return rampSpinRate(spin, from, to, to === 1 ? VINYL_SPIN_UP_MS : VINYL_SPIN_DOWN_MS, {
      onRate: (rate) => {
        spinRateRef.current = rate;
      },
      onDone: () => {
        if (to === 0) spin.pause();
      },
    });
  }, [isToyPlayer, isSpinning, isSuspended, reducedMotion]);

  return (
    <div
      className="relative w-full h-full flex items-center justify-center"
      style={{
        '--vinyl-reaction-duration': `${LIKE_REACTION_DURATION_MS}ms`,
        '--vinyl-slide-in-duration': `${TRACK_CHANGE_SLIDE_IN_MS}ms`,
        '--vinyl-slide-out-duration': `${TRACK_CHANGE_SLIDE_OUT_MS}ms`,
        '--vinyl-track-change-duration': `${TRACK_CHANGE_TOTAL_MS}ms`,
        '--vinyl-label-size': isToyPlayer ? '30%' : '25%',
      } as React.CSSProperties}
    >
      {/* Sleeve Jacket (square record sleeve showing album art) */}
      <div
        aria-hidden="true"
        className={`absolute left-0 top-1/2 -translate-y-1/2 w-4/5 aspect-square z-20 pointer-events-none vinyl-sleeve-jacket ${
          sleevePhase !== 'idle' ? 'vinyl-sleeve-jacket-active' : ''
        }`}
      >
        {/* Snoopy sits on sleeve top edge at 64px for whole time */}
        {SNOOPY_STICKERS_ENABLED && currentTrackChangeSticker && sleevePhase !== 'idle' && (
          <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-[82%] z-0 pointer-events-none select-none">
            <img
              src={`/stickers/snoopy-v1/${currentTrackChangeSticker}.png`}
              alt=""
              aria-hidden="true"
              width={64}
              height={64}
              className="w-[64px] h-[64px] object-contain max-w-none vinyl-sleeve-sticker drop-shadow-sm"
            />
          </div>
        )}

        <div className="relative z-10 w-full h-full rounded-2xl overflow-hidden border border-[var(--color-muted)] shadow-[0_8px_20px_rgba(0,0,0,0.15)] bg-[var(--color-light)]">
          <img
            src={sleeveArtUrl}
            alt="Sleeve Cover"
            onError={() => markBroken(rawSleeveArtUrl)}
            className="w-full h-full object-cover"
          />
          {/* Darker slot line on the edge where the record enters */}
          <div className="absolute right-0 top-2 bottom-2 w-1 bg-[var(--color-dark)]/50 rounded-l" />
        </div>
      </div>

      {/* Platter: the record sits on it, and it stays when the record goes into its sleeve. */}
      {isToyPlayer && <span aria-hidden="true" className="vinyl-platter" />}

      {/* Transform-free morph target wrapper around circular record container */}
      <div
        ref={morphTargetRef}
        className={`relative w-4/5 h-4/5 z-10 ${
          isRecordHidden ? 'opacity-0' : 'opacity-100 transition-opacity duration-100'
        }`}
      >
        {/* Record Container */}
        <div
          className={`relative w-full h-full vinyl-perspective ${recordSlideClass} ${
            isSuspended ? 'tab-hidden' : ''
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
              aria-label={
                currentMemory
                  ? 'Flip record to side B to view memory'
                  : 'Flip record to side B to add a memory'
              }
              title={
                currentMemory
                  ? 'Flip record to side B to view memory'
                  : 'Flip record to side B to add a memory'
              }
              className={`w-full h-full rounded-full cursor-pointer relative vinyl-face focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)] transition-transform duration-300 hover:scale-[1.03] active:scale-95 ${
                isToyPlayer ? 'vinyl-disc-glow' : ''
              }`}
            >
              {/* Album Cover disc */}
              <img
                src={albumArtUrl}
                alt="Album Cover"
                ref={discRef}
                onError={() => markBroken(rawAlbumArtUrl)}
                className={`w-full h-full object-cover rounded-full border-4 border-[#FFFFFF] origin-center ${
                  isToyPlayer
                    ? 'vinyl-spin'
                    : `shadow-[0_8px_24px_rgba(255,105,180,0.5)] ${isSpinning ? 'vinyl-spin-running' : ''}`
                }`}
              />
              {/* Grooves and a fixed shine: the light stays where it is while the picture turns under it. */}
              {isToyPlayer && <span aria-hidden="true" className="vinyl-grooves" />}

            {/* Center Spindle Label */}
            <div
              className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center ${
                isToyPlayer
                  ? 'vinyl-label'
                  : 'bg-gradient-to-br from-[var(--color-light)] to-[var(--color-muted)] border-2 border-[#FFFFFF] shadow-inner'
              }`}
              style={{ width: 'var(--vinyl-label-size)', height: 'var(--vinyl-label-size)' }}
            >
              {currentMemory ? (
                <span
                  aria-hidden="true"
                  title="Memory saved"
                  className={`text-[var(--color-vibrant)] select-none flex items-center justify-center ${
                    isToyPlayer ? 'vinyl-label-mark' : ''
                  }`}
                >
                  <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z" />
                  </svg>
                </span>
              ) : (
                !isToyPlayer && (
                  <div className="w-2.5 h-2.5 rounded-full bg-white/80 border border-[var(--color-muted)]" />
                )
              )}
              {/* Phones: a small face, awake while the record turns and asleep when it stops. */}
              {isToyPlayer && (
                <svg
                  className="vinyl-label-face"
                  data-state={isSpinning ? 'awake' : 'asleep'}
                  viewBox="0 0 32 32"
                  aria-hidden="true"
                >
                  <ellipse className="vinyl-face-blush" cx="7.6" cy="19.4" rx="2.7" ry="1.6" />
                  <ellipse className="vinyl-face-blush" cx="24.4" cy="19.4" rx="2.7" ry="1.6" />
                  <g className="vinyl-face-awake">
                    <circle cx="11" cy="15" r="1.9" />
                    <circle cx="21" cy="15" r="1.9" />
                  </g>
                  <g className="vinyl-face-asleep">
                    <path d="M8.8 15.2q2.2 2 4.4 0" />
                    <path d="M18.8 15.2q2.2 2 4.4 0" />
                  </g>
                  <path className="vinyl-face-mouth" d="M13.4 19.3q2.6 2.6 5.2 0" />
                </svg>
              )}
            </div>
          </button>

          {/* Side B: Back Face */}
          <div
            inert={!isFlipped ? true : undefined}
            aria-hidden={!isFlipped ? true : undefined}
            className={`absolute inset-0 w-full h-full rounded-full vinyl-face vinyl-back border-4 flex items-center justify-center overflow-hidden ${
              isToyPlayer
                ? 'vinyl-disc-glow bg-[var(--color-dark)] border-[#FFFFFF]'
                : 'bg-[#1F2937] border-[#374151] shadow-[0_8px_24px_rgba(0,0,0,0.4)]'
            }`}
          >
            <div
              className={`absolute inset-3 rounded-full border pointer-events-none ${
                isToyPlayer ? 'border-white/20' : 'border-gray-700/50'
              }`}
            />
            <div
              className={`absolute inset-6 rounded-full border pointer-events-none ${
                isToyPlayer ? 'border-white/12' : 'border-gray-700/30'
              }`}
            />

            <button
              type="button"
              onClick={() => setIsFlipped(false)}
              data-cursor="music"
              aria-label="Flip record to front (side A)"
              title="Flip record to front (side A)"
              className="absolute inset-0 w-full h-full rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)]"
            />

            <div
              className={`relative z-10 w-3/5 h-3/5 rounded-full border-2 border-[var(--color-muted)] shadow-md flex flex-col items-center justify-center p-3 text-center pointer-events-auto ${
                isToyPlayer ? 'bg-white' : 'bg-[var(--color-light)]'
              }`}
            >
              {currentMemory ? (
                <div className="flex flex-col items-center justify-center max-w-full">
                  {currentMemory.category && (
                    <span className="font-pixel text-meta text-[var(--color-dark)] uppercase font-bold tracking-wider truncate max-w-[120px] mb-0.5">
                      {currentMemory.category}
                    </span>
                  )}
                  <p className="font-pixel text-caption text-[var(--color-dark)] line-clamp-2 leading-tight font-medium px-1">
                    {currentMemory.note}
                  </p>
                  {currentMemory.dateLabel && (
                    <span className="font-pixel text-meta text-[var(--color-dark)]/70 mt-0.5">
                      {currentMemory.dateLabel}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddMemory?.(currentTrack, 'track');
                    }}
                    className="font-pixel text-meta text-[var(--color-dark)] hover:underline mt-1 font-bold active:scale-95 transition-transform"
                    aria-label="Edit memory"
                  >
                    Edit memory
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center">
                  <span className="font-pixel text-meta text-[var(--color-dark)]/70 mb-1 font-bold">
                    Side B
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddMemory?.(currentTrack, 'track');
                    }}
                    className="font-pixel text-caption px-3.5 py-1 rounded-full bg-[var(--color-vibrant)] text-[var(--on-vibrant)] font-bold shadow-xs hover:scale-105 active:scale-95 transition-transform"
                    aria-label="Add a memory"
                  >
                    Add a memory
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Like reaction sticker (r2c1: 56px, standing on center label rim) */}
        {SNOOPY_STICKERS_ENABLED && isLikeReacting && !reducedMotion && (
          <div
            key={likeTrigger}
            aria-hidden="true"
            className="vinyl-orbit-rotator"
            style={
              {
                '--vinyl-reaction-duration': `${LIKE_REACTION_DURATION_MS}ms`,
              } as React.CSSProperties
            }
          >
            <div className="vinyl-sticker-hop">
              <img
                src="/stickers/snoopy-v1/r2c1.png"
                alt=""
                width={56}
                height={56}
                className="w-[56px] h-[56px] object-contain drop-shadow-sm pointer-events-none select-none max-w-none"
              />
            </div>
          </div>
        )}
        </div>
      </div>

      {/* Phones: the tonearm is down on the record while it plays, and parked at the side when it does not. */}
      {isToyPlayer && (
        <div aria-hidden="true" className="vinyl-tonearm" data-state={isArmDown ? 'playing' : 'parked'}>
          <span className="vinyl-tonearm-base" />
          <svg className="vinyl-tonearm-arm" viewBox="0 0 40 104" focusable="false">
            <rect className="vinyl-arm-keyline" x="12.5" y="0.5" width="15" height="13" rx="5.5" />
            <rect className="vinyl-arm-weight" x="14" y="2" width="12" height="10" rx="4" />
            <path className="vinyl-arm-edge" d="M20 20V66L15.5 82" />
            <path className="vinyl-arm-tube" d="M20 20V66L15.5 82" />
            <g transform="rotate(15.7 13.3 89.7)">
              <path className="vinyl-arm-lift" d="M18 84.5h7" />
              <rect className="vinyl-arm-keyline" x="5.3" y="78.2" width="16" height="23" rx="6.5" />
              <rect className="vinyl-arm-paper" x="6.3" y="79.2" width="14" height="21" rx="5.5" />
              <rect className="vinyl-arm-head" x="8.3" y="81.2" width="10" height="17" rx="3.8" />
              <rect className="vinyl-arm-shine" x="10" y="83.2" width="2.2" height="6.5" rx="1.1" />
            </g>
          </svg>
          <span className="vinyl-tonearm-cap" />
          {/* Two sparkles where the needle lands. They play once for each needle drop. */}
          <svg className="vinyl-spark" viewBox="0 0 20 20" focusable="false">
            <path d="M10 1C10.7 6.4 13.6 9.3 19 10C13.6 10.7 10.7 13.6 10 19C9.3 13.6 6.4 10.7 1 10C6.4 9.3 9.3 6.4 10 1Z" />
          </svg>
          <svg className="vinyl-spark vinyl-spark-small" viewBox="0 0 20 20" focusable="false">
            <path d="M10 1C10.7 6.4 13.6 9.3 19 10C13.6 10.7 10.7 13.6 10 19C9.3 13.6 6.4 10.7 1 10C6.4 9.3 9.3 6.4 10 1Z" />
          </svg>
        </div>
      )}
    </div>
  );
});

VinylRecord.displayName = 'VinylRecord';
