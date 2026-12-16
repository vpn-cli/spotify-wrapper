"use client";

import React, { useEffect, useState } from "react";
import { m } from "motion/react";
import { sfx } from "@/lib/audio";
import { spring } from "@/lib/motion/presets";
import { useIsMobile } from "@/hooks/useIsMobile";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import SpotifyPlayerUI from "./SpotifyPlayerUI";
import { useMusicView } from "./hooks/useMusicView";
import { WidgetPlayer } from "./widget/WidgetPlayer";
import { useMusicWorldMemories } from "./hooks/useMusicWorldMemories";

export default function MusicWorld({ onGoHome }: { onGoHome?: () => void }) {
  useMusicWorldMemories();
  const { isWidgetView } = useMusicView();
  const prefersReducedMotion = usePrefersReducedMotion();
  const isMobile = useIsMobile();
  const [isAmbientPaused, setIsAmbientPaused] = useState(false);

  interface FloatingNote {
    id: number;
    top: string;
    left: string;
    delay: string;
    duration: string;
    color: string;
    size: string;
    rotation: string;
    symbol: string;
  }
  const [notes, setNotes] = useState<FloatingNote[]>([]);

  useEffect(() => {
    // Generate random notes
    const generatedNotes: FloatingNote[] = Array.from({ length: 25 }).map((_, i) => ({
      id: i,
      top: `${Math.random() * 100}%`,
      left: `${Math.random() * 100}%`,
      delay: `${Math.random() * 5}s`,
      duration: `${10 + Math.random() * 20}s`,
      color: ['var(--color-vibrant)', 'var(--color-muted)', 'var(--color-dark)', 'var(--color-vibrant)', 'var(--color-muted)'][Math.floor(Math.random() * 5)],
      size: `${1 + Math.random() * 3}rem`,
      rotation: `${Math.random() * 60 - 30}deg`, // slight tilt
      symbol: ['♪', '♫', '♬', '♩', '♭', '♮', '♯'][Math.floor(Math.random() * 7)]
    }));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Generate ambient music notes on mount
    setNotes(generatedNotes);
  }, []);

  if (isWidgetView) {
    return <WidgetPlayer />;
  }

  const visibleNotes = isMobile ? notes.slice(0, 8) : notes;

  return (
    <div
      data-testid="music-world"
      className="relative w-full h-[100dvh] max-h-[100dvh] bg-[var(--color-light)] text-[var(--color-dark)] overflow-clip selection:bg-[var(--color-muted)]/40"
    >
      
      {/* Background Ambience */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 pointer-events-none z-0 ${
          isAmbientPaused ? "mw-ambient-paused" : ""
        }`}
      >
        {/* Soft glowing orbs (radial gradients, no blur filter) */}
        <div
          className="absolute top-[calc(20%-100px)] left-[calc(20%-100px)] w-[600px] h-[600px] rounded-full animate-pulse"
          style={{
            animationDuration: '8s',
            background:
              'radial-gradient(circle, color-mix(in srgb, var(--color-muted) 26%, transparent) 0%, color-mix(in srgb, var(--color-muted) 12%, transparent) 38%, transparent 72%)',
          }}
        />
        <div
          className="absolute bottom-[calc(20%-100px)] right-[calc(20%-100px)] w-[550px] h-[550px] rounded-full animate-pulse"
          style={{
            animationDuration: '12s',
            animationDelay: '2s',
            background:
              'radial-gradient(circle, color-mix(in srgb, var(--color-light) 42%, transparent) 0%, color-mix(in srgb, var(--color-light) 20%, transparent) 38%, transparent 72%)',
          }}
        />
        
        {/* Retro dot grid */}
        <div 
          className="absolute inset-0 opacity-[0.1]"
          style={{
            backgroundImage: "radial-gradient(var(--color-muted) 2px, transparent 2px)",
            backgroundSize: "24px 24px"
          }}
        />

        {/* Floating musical notes */}
        {visibleNotes.map((note) => (
          <div 
            key={note.id}
            className="absolute animate-float font-pixel opacity-40 drop-shadow-md select-none pointer-events-none"
            style={{
              top: note.top,
              left: note.left,
              animationDelay: note.delay,
              animationDuration: note.duration,
              color: note.color,
              fontSize: note.size,
              rotate: note.rotation,
            }}
          >
            {note.symbol}
          </div>
        ))}
      </div>



      {/* Main Content Flow */}
      <m.main
        initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={prefersReducedMotion ? { duration: 0 } : spring.entrance}
        className="mw-world-main relative z-(--z-content) w-full h-full overflow-hidden"
      >
        <SpotifyPlayerUI
          onAmbientPausedChange={setIsAmbientPaused}
          onGoHome={
            onGoHome
              ? () => {
                  sfx.select();
                  onGoHome();
                }
              : undefined
          }
        />
      </m.main>
    </div>
  );
}
