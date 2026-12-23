"use client";

import React, { useState, useEffect, useRef, memo } from 'react';
import { usePlayerVolumeStore } from '@/providers/volumeStore';
import { StickerIcon } from '../StickerIcon';
import { createTideWaves, type TideWaves } from './tideWaves';
import './now-playing.css';

export interface SoundWavesProps {
  currentTrack: any;
  isPaused: boolean;
  likeTrigger?: number;
  isPanelInactive?: boolean;
  /** Lyrics lies over the whole panel. */
  isCovered?: boolean;
}

export const SoundWaves = memo(function SoundWaves({
  currentTrack,
  isPaused,
  likeTrigger = 0,
  isPanelInactive = false,
  isCovered = false,
}: SoundWavesProps) {
  const volume = usePlayerVolumeStore((s) => s.volume);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wavesRef = useRef<TideWaves | null>(null);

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

  // The tide waves: one canvas behind the record, drawn only while the song plays (tideWaves.ts).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const waves = createTideWaves(canvas);
    wavesRef.current = waves;
    return () => {
      waves.destroy();
      wavesRef.current = null;
    };
  }, []);

  useEffect(() => {
    wavesRef.current?.set({
      level: waveLevel,
      playing: !isPaused && !isSuspended && !reducedMotion,
      still: isSuspended || reducedMotion,
      covered: isCovered || undefined,
    });
  }, [waveLevel, isPaused, isSuspended, reducedMotion, isCovered]);

  useEffect(() => {
    if (isRippling) wavesRef.current?.pulse();
  }, [isRippling]);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="soundwave-tide absolute inset-0 w-full h-full pointer-events-none z-0 text-[var(--color-vibrant)]"
      />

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
