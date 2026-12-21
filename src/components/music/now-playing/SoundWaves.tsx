"use client";

import React, { useState, useEffect, useRef, memo } from 'react';
import { usePlayerVolumeStore } from '@/providers/volumeStore';
import { StickerIcon } from '../StickerIcon';
import { useIsBelowBreakpoint } from '@/hooks/useIsBelowBreakpoint';
import './now-playing.css';

export interface SoundWavesProps {
  currentTrack: any;
  isPaused: boolean;
  likeTrigger?: number;
  isPanelInactive?: boolean;
}

interface BarConfig {
  keyframe: string;
  durationMs: number;
  delayMs: number;
}

// Desktop: an equalizer. Each bar steps between five or six heights on its own beat.
const BAR_CONFIGS: BarConfig[] = [
  { keyframe: 'eq-bar-1', durationMs: 820, delayMs: -650 },
  { keyframe: 'eq-bar-3', durationMs: 1140, delayMs: -1900 },
  { keyframe: 'eq-bar-2', durationMs: 740, delayMs: -450 },
  { keyframe: 'eq-bar-4', durationMs: 1260, delayMs: -2800 },
  { keyframe: 'eq-bar-1', durationMs: 910, delayMs: -1200 },
  { keyframe: 'eq-bar-3', durationMs: 1180, delayMs: -2300 },
  { keyframe: 'eq-bar-2', durationMs: 770, delayMs: -750 },
  { keyframe: 'eq-bar-4', durationMs: 1050, delayMs: -1600 },
  { keyframe: 'eq-bar-1', durationMs: 860, delayMs: -3100 },
  { keyframe: 'eq-bar-3', durationMs: 1290, delayMs: -850 },
  { keyframe: 'eq-bar-2', durationMs: 710, delayMs: -2500 },
  { keyframe: 'eq-bar-4', durationMs: 1110, delayMs: -1400 },
  { keyframe: 'eq-bar-1', durationMs: 950, delayMs: -500 },
  { keyframe: 'eq-bar-3', durationMs: 1220, delayMs: -2100 },
];

// Phones: smooth waves (rule 3: desktop keeps its equalizer). Two wave trains share the 14 bars: a tall
// swell on the even bars and a small ripple on the odd bars. Each bar rises and falls one time per cycle.
// In one train every bar has the same cycle, and each bar starts a little later than the bar on its left,
// so the crest moves left to right. The two cycles differ, so the trains drift and the shape does not
// repeat soon. The phone keyframes with these names are in now-playing.css.
const WAVE_CONFIGS: BarConfig[] = [
  { keyframe: 'eq-bar-1', durationMs: 1300, delayMs: -1300 },
  { keyframe: 'eq-bar-3', durationMs: 1120, delayMs: -392 },
  { keyframe: 'eq-bar-2', durationMs: 1300, delayMs: -1066 },
  { keyframe: 'eq-bar-4', durationMs: 1120, delayMs: -269 },
  { keyframe: 'eq-bar-1', durationMs: 1300, delayMs: -832 },
  { keyframe: 'eq-bar-3', durationMs: 1120, delayMs: -146 },
  { keyframe: 'eq-bar-2', durationMs: 1300, delayMs: -598 },
  { keyframe: 'eq-bar-4', durationMs: 1120, delayMs: -22 },
  { keyframe: 'eq-bar-1', durationMs: 1300, delayMs: -364 },
  { keyframe: 'eq-bar-3', durationMs: 1120, delayMs: -1019 },
  { keyframe: 'eq-bar-2', durationMs: 1300, delayMs: -130 },
  { keyframe: 'eq-bar-4', durationMs: 1120, delayMs: -896 },
  { keyframe: 'eq-bar-1', durationMs: 1300, delayMs: -1196 },
  { keyframe: 'eq-bar-3', durationMs: 1120, delayMs: -773 },
];

export const SoundWaves = memo(function SoundWaves({
  currentTrack,
  isPaused,
  likeTrigger = 0,
  isPanelInactive = false,
}: SoundWavesProps) {
  const volume = usePlayerVolumeStore((s) => s.volume);
  const barConfigs = useIsBelowBreakpoint('lg') ? WAVE_CONFIGS : BAR_CONFIGS;

  const [isDocHidden, setIsDocHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isDipping, setIsDipping] = useState(false);
  const [isRippling, setIsRippling] = useState(false);
  const [showRestingSticker, setShowRestingSticker] = useState(false);

  const prevTrackIdRef = useRef<string | null>(currentTrack?.id || null);
  const prevLikeTriggerRef = useRef(likeTrigger);
  const dipTimerRef = useRef<NodeJS.Timeout | null>(null);
  const rippleTimerRef = useRef<NodeJS.Timeout | null>(null);
  const pauseTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Tab visibility listener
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

  // Track change: wave dips during sleeve slide-in (~220ms) and rises with new record
  useEffect(() => {
    const prevId = prevTrackIdRef.current;
    const nextId = currentTrack?.id;

    if (prevId && nextId && prevId !== nextId) {
      prevTrackIdRef.current = nextId;
      if (!reducedMotion && !isDocHidden && !isPanelInactive) {
        setIsDipping(true);
        if (dipTimerRef.current) clearTimeout(dipTimerRef.current);
        dipTimerRef.current = setTimeout(() => {
          setIsDipping(false);
        }, 220);
      }
    } else {
      prevTrackIdRef.current = nextId;
    }

    return () => {
      if (dipTimerRef.current) clearTimeout(dipTimerRef.current);
    };
  }, [currentTrack?.id, reducedMotion, isDocHidden, isPanelInactive]);

  // Like ripple trigger
  useEffect(() => {
    if (likeTrigger > 0 && likeTrigger !== prevLikeTriggerRef.current) {
      prevLikeTriggerRef.current = likeTrigger;
      if (!reducedMotion && !isDocHidden && !isPanelInactive) {
        setIsRippling(true);
        if (rippleTimerRef.current) clearTimeout(rippleTimerRef.current);
        rippleTimerRef.current = setTimeout(() => {
          setIsRippling(false);
        }, 600);
      }
    }
  }, [likeTrigger, reducedMotion, isDocHidden, isPanelInactive]);

  // Paused for 10 seconds: sticker r5c3 (56px) fades in, fades out on play
  useEffect(() => {
    if (isPanelInactive) {
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
      setIsDipping(false);
      setIsRippling(false);
      setShowRestingSticker(false);
      return;
    }
    if (isPaused) {
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = setTimeout(() => {
        setShowRestingSticker(true);
      }, 10000);
    } else {
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
      setShowRestingSticker(false);
    }

    return () => {
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    };
  }, [isPaused, isPanelInactive]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (dipTimerRef.current) clearTimeout(dipTimerRef.current);
      if (rippleTimerRef.current) clearTimeout(rippleTimerRef.current);
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    };
  }, []);

  // Compute wave level:
  // - follows volume while playing (taller when louder: 0.35 to 1.0)
  // - sinks low (0.15) on pause or during track dip
  const effectiveVolumeLevel = 0.35 + (typeof volume === 'number' && !isNaN(volume) ? volume : 0.5) * 0.65;
  const waveLevel = isPaused || isDipping || isPanelInactive ? 0.15 : effectiveVolumeLevel;
  const isSuspended = isDocHidden || isPanelInactive;
  const isPausedAnim = isPaused || isSuspended || reducedMotion;

  return (
    <>
      <div
        className={`soundwave-container absolute bottom-0 left-0 w-full h-1/2 flex items-end justify-between gap-1.5 px-3 pointer-events-none z-0 overflow-hidden ${
          isSuspended ? 'tab-hidden' : ''
        }`}
        style={
          {
            '--wave-level': waveLevel,
            '--wave-speed': 1,
            transform: 'scaleY(var(--wave-level, 1))',
            transformOrigin: 'bottom center',
            transition: isPanelInactive ? 'none' : 'transform 600ms cubic-bezier(0.2, 0.8, 0.2, 1)',
          } as React.CSSProperties
        }
      >
        {barConfigs.map((config, i) => {
          return (
            <div
              key={i}
              className={`soundwave-bar flex-1 h-full rounded-full bg-[var(--color-vibrant)] opacity-25 select-none origin-bottom ${
                isRippling ? 'is-rippling' : ''
              }`}
              style={{
                animationName: isPanelInactive ? 'none' : isRippling ? undefined : config.keyframe,
                animationDuration: isPanelInactive || isRippling ? undefined : `calc(${config.durationMs}ms / var(--wave-speed, 1))`,
                animationDelay: isPanelInactive || isRippling ? undefined : `${config.delayMs}ms`,
                animationTimingFunction: 'ease-in-out',
                animationIterationCount: 'infinite',
                animationPlayState: isPausedAnim ? 'paused' : 'running',
                transformOrigin: 'bottom center',
              }}
            />
          );
        })}
      </div>

      {/* Paused for 10s sticker resting on settled wave */}
      <div
        data-testid="resting-wave-sticker"
        className={`absolute bottom-1 left-1/2 -translate-x-1/2 z-10 pointer-events-none ${
          reducedMotion ? '' : 'transition-opacity duration-500 ease-out'
        } ${showRestingSticker ? 'opacity-100' : 'opacity-0'}`}
      >
        <StickerIcon
          name="restingWave"
          size={56}
          className="max-w-none w-14 h-14 object-contain drop-shadow-sm select-none"
        />
      </div>
    </>
  );
});

SoundWaves.displayName = 'SoundWaves';
