/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { slideshowSlides, type SlideItem } from "@/config/slideshow";
import { HERO_FIRST_SLIDE } from "@/config/heroFirstSlide";
import { CurrentlyPlayingHero } from "./CurrentlyPlayingHero";
import { SlideLayer } from "./SlideLayer";
import { PlayIcon, PauseIcon, HeartIcon } from "../icons";
import { useReplay } from "../pageMotion";

// Timing constants: each slide stays for 60s by default
export const STILL_MS = 60000;
// No current slide has animated: true, so this value is currently unused
export const ANIMATED_MS = 180000;
export const FADE_MS = 800;
export const PRELOAD_LEAD_MS = 15000;
export const SAFETY_TIMEOUT_MS = 10000;
export const SLIDESHOW_DEBUG = false;
let debugOverride: boolean | null = null;
export function _setSlideshowDebugForTesting(val: boolean | null) { debugOverride = val; }
const isDebug = () => debugOverride ?? SLIDESHOW_DEBUG;

// Module-level persistence across tab switches
let savedSlides: SlideItem[] | null = null, savedCurrentIndex = 0, savedRemainingMs: number | null = null;

export function _resetSlideshowStateForTesting() {
  savedSlides = null; savedCurrentIndex = 0; savedRemainingMs = null; debugOverride = null;
}

export const BG_OPACITY = 0.55;
export const BG_BLUR = "1px";
export const SCRIM_GRADIENT =
  "linear-gradient(to right, color-mix(in srgb, var(--color-bg, #ffffff) 92%, transparent) 0%, color-mix(in srgb, var(--color-bg, #ffffff) 92%, transparent) 40%, transparent 75%)";

export interface HeroSlideshowProps {
  currentTrack: any;
  isPaused: boolean;
  heroArt: string;
  birthdayMixTracks: any[];
  likedTracks: any[];
  onNavigate: (tab: any) => void;
  playTracks: (uris: string[], tracks?: any[]) => void;
  togglePlay: () => void;
  stillMs?: number;
  animatedMs?: number;
  preloadLeadMs?: number;
}

export const HeroSlideshow = React.memo(function HeroSlideshow(props: HeroSlideshowProps) {
  const [slides, setSlides] = useState<SlideItem[]>([]);
  const [hasInitialized, setHasInitialized] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [nextIndex, setNextIndex] = useState<number | null>(null);
  const [isFading, setIsFading] = useState(false);
  const [isDocHidden, setIsDocHidden] = useState(false);
  const [isIntersecting, setIsIntersecting] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  // The text changes over with the song. The slideshow behind it keeps its own time.
  const songRun = useReplay(props.currentTrack?.uri);
  const playRun = useReplay(props.isPaused);

  const sectionRef = useRef<HTMLElement | null>(null);
  const remainingMsRef = useRef<number | null>(savedRemainingMs);
  const activeStartMarkRef = useRef<number | null>(null);
  const nextReadyRef = useRef(false);
  const timerExpiredRef = useRef(false);
  const preloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const slidesRef = useRef<SlideItem[]>([]);
  const currentIndexRef = useRef(0);
  const nextIndexRef = useRef<number | null>(null);
  const isFadingRef = useRef(false);
  slidesRef.current = slides;
  currentIndexRef.current = currentIndex;
  nextIndexRef.current = nextIndex;
  isFadingRef.current = isFading;

  const clearTimers = () => {
    if (preloadTimerRef.current) clearTimeout(preloadTimerRef.current);
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
  };

  // Initialize slides: the fixed first slide, then the rest shuffled; reduced motion shows only the
  // first slide. The page preloads that slide, so it is already loading when Home first draws.
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mediaQuery.matches);

    const setupSlides = (isReduced: boolean) => {
      if (isReduced) {
        setSlides(HERO_FIRST_SLIDE && !HERO_FIRST_SLIDE.animated ? [HERO_FIRST_SLIDE] : []);
      } else if (slideshowSlides.length > 0) {
        if (savedSlides && savedSlides.length === slideshowSlides.length) {
          setSlides(savedSlides);
          setCurrentIndex(savedCurrentIndex);
          setNextIndex(null);
          setIsFading(false);
          return;
        }
        const rest = slideshowSlides.filter((slide) => slide !== HERO_FIRST_SLIDE);
        for (let i = rest.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [rest[i], rest[j]] = [rest[j], rest[i]];
        }
        const shuffled = [HERO_FIRST_SLIDE, ...rest];
        savedSlides = shuffled;
        savedCurrentIndex = 0;
        savedRemainingMs = null;
        setSlides(shuffled);
      } else {
        setSlides([]);
      }
      setCurrentIndex(0);
      setNextIndex(null);
      setIsFading(false);
    };

    setupSlides(mediaQuery.matches);
    const handleMotionChange = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
      setupSlides(e.matches);
    };
    mediaQuery.addEventListener("change", handleMotionChange);
    const handleVisibility = () => setIsDocHidden(document.hidden);
    setIsDocHidden(document.hidden);
    document.addEventListener("visibilitychange", handleVisibility);
    setHasInitialized(true);

    return () => {
      mediaQuery.removeEventListener("change", handleMotionChange);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  // IntersectionObserver: attaches when hero card mounts; pauses only when entry is not intersecting
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setIsIntersecting(entry.isIntersecting);
    }, { threshold: 0 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasInitialized]);

  // Clear timers on unmount or <Activity> hide
  useEffect(() => () => {
    clearTimers();
    if (fadeTimerRef.current) {
      clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
      if (isFadingRef.current) {
        const finished = nextIndexRef.current;
        if (finished !== null) {
          setCurrentIndex(finished);
          savedCurrentIndex = finished;
        }
        setNextIndex(null);
        setIsFading(false);
        nextReadyRef.current = false;
        timerExpiredRef.current = false;
        remainingMsRef.current = null;
        savedRemainingMs = null;
      }
    }
  }, []);

  const skipToFollowingSlide = useCallback(() => {
    if (isDebug()) console.debug("[HeroSlideshow] safety skip");
    const count = slidesRef.current.length;
    if (count <= 1) return;
    const currentNext = nextIndexRef.current ?? ((currentIndexRef.current + 1) % count);
    const following = (currentNext + 1) % count;
    nextReadyRef.current = false;
    setNextIndex(following);
    if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
    safetyTimerRef.current = setTimeout(() => {
      if (!nextReadyRef.current && timerExpiredRef.current) skipToFollowingSlide();
    }, SAFETY_TIMEOUT_MS);
  }, []);

  const triggerCrossfade = useCallback(() => {
    if (isFadingRef.current || nextIndexRef.current === null) return;
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    if (isDebug()) console.debug("[HeroSlideshow] crossfade start");
    setIsFading(true);

    fadeTimerRef.current = setTimeout(() => {
      fadeTimerRef.current = null;
      const finished = nextIndexRef.current;
      if (finished !== null) {
        setCurrentIndex(finished);
        savedCurrentIndex = finished;
      }
      setNextIndex(null);
      setIsFading(false);
      nextReadyRef.current = false;
      timerExpiredRef.current = false;
      remainingMsRef.current = null;
      savedRemainingMs = null;
      if (isDebug()) console.debug("[HeroSlideshow] crossfade end");
    }, FADE_MS);
  }, []);

  const handleNextReady = useCallback(() => {
    if (isDebug()) console.debug("[HeroSlideshow] next image ready");
    nextReadyRef.current = true;
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    if (timerExpiredRef.current) triggerCrossfade();
  }, [triggerCrossfade]);

  const handleNextError = useCallback(() => {
    const count = slidesRef.current.length;
    if (count <= 1 || nextIndexRef.current === null) return;
    const skipped = (nextIndexRef.current + 1) % count;
    nextReadyRef.current = false;
    setNextIndex(skipped);
    if (timerExpiredRef.current) {
      if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = setTimeout(() => {
        if (!nextReadyRef.current && timerExpiredRef.current) skipToFollowingSlide();
      }, SAFETY_TIMEOUT_MS);
    }
  }, [skipToFollowingSlide]);

  // Auto-advance & preload timer: pauses when hidden/offscreen, resumes with remaining time
  useEffect(() => {
    clearTimers();
    if (isFading && !fadeTimerRef.current) {
      setNextIndex(null);
      setIsFading(false);
      nextReadyRef.current = false;
      timerExpiredRef.current = false;
      return;
    }
    const earlyReason = !hasInitialized ? "not initialised"
      : slides.length <= 1 ? "one slide"
      : isFading ? "fading"
      : isDocHidden ? "tab hidden"
      : !isIntersecting ? "not intersecting"
      : reducedMotion ? "reduced motion"
      : null;

    if (earlyReason) {
      if (isDebug()) console.debug(`[HeroSlideshow] effect start: ${earlyReason}`);
      return;
    }

    if (isDebug()) console.debug("[HeroSlideshow] effect start");

    const currentSlide = slides[currentIndex];
    if (!currentSlide) return;

    const stayDuration = currentSlide.animated ? (props.animatedMs ?? ANIMATED_MS) : (props.stillMs ?? STILL_MS);
    const remaining = remainingMsRef.current ?? stayDuration;
    remainingMsRef.current = remaining;

    // Fix A: preload lead = min(PRELOAD_LEAD_MS, half of slide duration), never negative
    const baseLead = props.preloadLeadMs ?? PRELOAD_LEAD_MS;
    const preloadLead = Math.max(0, Math.min(baseLead, Math.floor(stayDuration / 2)));
    const preloadDelay = Math.max(0, remaining - preloadLead);

    // If remaining time is 0 (timer expired before or during pause)
    if (remaining <= 0 || timerExpiredRef.current) {
      if (nextReadyRef.current) {
        triggerCrossfade();
      } else {
        timerExpiredRef.current = true;
        if (nextIndexRef.current === null) {
          if (isDebug()) console.debug("[HeroSlideshow] preload started");
          nextReadyRef.current = false;
          setNextIndex((currentIndex + 1) % slides.length);
        }
        if (slides.length > 1) {
          safetyTimerRef.current = setTimeout(() => {
            if (!nextReadyRef.current && timerExpiredRef.current) skipToFollowingSlide();
          }, SAFETY_TIMEOUT_MS);
        }
      }
      return;
    }

    activeStartMarkRef.current = Date.now();

    // 1. Preload timing: start preloading and decoding before switch
    if (preloadDelay === 0) {
      if (nextIndexRef.current === null) {
        if (isDebug()) console.debug("[HeroSlideshow] preload started");
        nextReadyRef.current = false;
        setNextIndex((currentIndex + 1) % slides.length);
      }
    } else {
      preloadTimerRef.current = setTimeout(() => {
        if (nextIndexRef.current === null) {
          if (isDebug()) console.debug("[HeroSlideshow] preload started");
          nextReadyRef.current = false;
          setNextIndex((currentIndexRef.current + 1) % slidesRef.current.length);
        }
      }, preloadDelay);
    }

    // 2. Advance timing: switch after remaining time expires
    if (isDebug()) console.debug(`[HeroSlideshow] advance scheduled (${remaining}ms)`);
    advanceTimerRef.current = setTimeout(() => {
      remainingMsRef.current = 0;
      savedRemainingMs = 0;
      activeStartMarkRef.current = null;
      if (nextReadyRef.current) {
        triggerCrossfade();
      } else {
        timerExpiredRef.current = true;
        if (slidesRef.current.length > 1) {
          safetyTimerRef.current = setTimeout(() => {
            if (!nextReadyRef.current && timerExpiredRef.current) skipToFollowingSlide();
          }, SAFETY_TIMEOUT_MS);
        }
      }
    }, remaining);

    return () => {
      clearTimers();
      if (activeStartMarkRef.current !== null) {
        const elapsed = Date.now() - activeStartMarkRef.current;
        const newRemaining = Math.max(0, remaining - elapsed);
        remainingMsRef.current = newRemaining;
        savedRemainingMs = newRemaining;
        activeStartMarkRef.current = null;
      }
      savedCurrentIndex = currentIndexRef.current;
      savedSlides = slidesRef.current;
    };
  }, [
    hasInitialized,
    slides,
    currentIndex,
    isFading,
    isDocHidden,
    isIntersecting,
    reducedMotion,
    props.stillMs,
    props.animatedMs,
    props.preloadLeadMs,
    triggerCrossfade,
    skipToFollowingSlide,
  ]);

  const handlePlayClick = () => {
    if (props.currentTrack) {
      props.togglePlay();
    } else {
      const tracksToPlay = props.birthdayMixTracks.length > 0 ? props.birthdayMixTracks : props.likedTracks;
      if (tracksToPlay.length > 0) {
        props.playTracks(tracksToPlay.map((t: any) => t.uri), tracksToPlay);
      } else {
        props.onNavigate("mix");
      }
    }
  };

  // The server's HTML and the first render. The picture is the first slide, which the page preloads. The
  // song's cover here made every start download the 206 KB fallback cover, and then not show it.
  if (!hasInitialized) {
    return <CurrentlyPlayingHero {...props} heroArt={HERO_FIRST_SLIDE.src} />;
  }

  // If the slideshow list is empty, render the existing hero unchanged
  if (slides.length === 0) {
    return <CurrentlyPlayingHero {...props} />;
  }

  const currentSlide = slides[currentIndex];
  const nextSlide = nextIndex !== null ? slides[nextIndex] : null;

  return (
    <section
      ref={sectionRef}
      data-testid="home-hero-card"
      className="relative min-h-[196px] sm:h-[260px] overflow-hidden rounded-[var(--radius-card)] lg:rounded-[24px] border border-[var(--color-muted)] lg:border-2 bg-[var(--color-light)] shadow-sm"
    >
      {/* Background Slideshow Layer: softened with opacity and blur */}
      <div
        className="absolute inset-0 overflow-hidden pointer-events-none select-none"
        aria-hidden="true"
        style={{
          opacity: BG_OPACITY,
          filter: `blur(${BG_BLUR})`,
          transform: "scale(1.02)",
        }}
      >
        {currentSlide && (
          <SlideLayer key={currentSlide.src} slide={currentSlide} isPriority={true} opacity={1} isFading={false} fadeMs={FADE_MS} />
        )}
        {nextSlide && (
          <SlideLayer key={nextSlide.src} slide={nextSlide} isPriority={false} opacity={isFading ? 1 : 0} isFading={isFading} fadeMs={FADE_MS} onReady={handleNextReady} onError={handleNextError} />
        )}
      </div>

      {/* Scrim: horizontal gradient from var(--color-bg) at ~92% opacity to transparent at ~75% width */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true" style={{ background: SCRIM_GRADIENT }} />

      {/* Foreground Hero Content: restored from CurrentlyPlayingHero */}
      <div className="relative z-10 flex h-full items-center px-5 sm:px-8 py-5 sm:py-8">
        <div className="max-w-lg min-w-0">
          <p className="font-pixel text-[length:var(--text-mobile-xs)] lg:text-body font-semibold lg:font-bold tracking-widest text-[var(--color-dark)] uppercase">
            {props.currentTrack ? "CURRENTLY PLAYING" : "GOOD EVENING"}
          </p>
          <h2 className={`mt-1.5 sm:mt-2 font-pixel text-[length:var(--text-mobile-xl)] lg:text-display font-bold leading-tight text-[var(--color-dark)] drop-shadow-[0_2px_0_#FFFFFF] line-clamp-2 ${songRun && `pg-rise-${songRun}`}`}>
            {props.currentTrack ? props.currentTrack.name : (
              <>
                Let&apos;s listen together <HeartIcon size={18} filled={false} className="inline-block ml-1 align-middle" />
              </>
            )}
          </h2>
          <p style={{ "--i": 1 } as React.CSSProperties} className={`mt-1.5 sm:mt-3 font-pixel text-[length:var(--text-mobile-sm)] lg:text-title font-medium text-[var(--color-dark)] opacity-90 truncate ${songRun && `pg-rise-${songRun}`}`}>
            {props.currentTrack ? props.currentTrack.artists?.map((a: any) => a.name).join(", ") : "What are we listening to today?"}
          </p>
          <button
            type="button"
            data-haptic="tap"
            onClick={handlePlayClick}
            className="mt-4 sm:mt-6 inline-flex items-center gap-2 rounded-[var(--radius-pill)] bg-[var(--color-vibrant)] px-5 sm:px-6 py-2.5 min-h-[44px] font-pixel text-[length:var(--text-mobile-sm)] lg:text-body font-semibold lg:font-bold text-[var(--on-vibrant)] shadow-md mw-btn group cursor-pointer"
          >
            <span className={playRun && `pg-pop-${playRun}`}>{props.currentTrack ? (props.isPaused ? <PlayIcon size={16} /> : <PauseIcon size={16} />) : <PlayIcon size={16} />}</span>
            {props.currentTrack ? (props.isPaused ? "Resume" : "Playing") : "Play Mix"}
          </button>
        </div>
      </div>
    </section>
  );
});
