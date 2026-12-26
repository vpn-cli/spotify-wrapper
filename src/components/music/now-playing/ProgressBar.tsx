"use client";

import React, {
  useRef,
  useEffect,
  useCallback,
  useImperativeHandle,
  forwardRef,
  memo,
  useState,
} from 'react';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { formatTime } from '../playback/playbackHelpers';
import { subscribeToClockJumps } from '../playback/playbackClock';
import { haptic, playedHapticWithin } from '@/lib/haptics';
import { StickerIcon } from '../StickerIcon';
import { SNOOPY_STICKERS_ENABLED } from '../stickerConfig';
import './now-playing.css';
import '../motion/player-motion.css';

const KEY_STEP_MS = 5_000;
const KEY_PAGE_MS = 30_000;

const SECOND_MS = 1000;
/** The bar reaches the place of the next full second this long before it, and rests there. That is less than half a pixel. */
const GLIDE_REST_MS = 200;

/**
 * Distance from lowest non-transparent pixel in r5c2.png (129x160) to the bottom of the image:
 * Measured via alpha channel inspection: lowest non-transparent pixel is at row y=159 (out of 160 rows).
 * Distance to bottom edge = 0px (0% of image height).
 * (With alpha > 13 anti-aliasing cutoff: y=158, 1px / 0.625%).
 */
const SCOOTER_WHEEL_BOTTOM_OFFSET_PCT = 0;

export interface ProgressBarApplyStateParams {
  positionMs?: number;
  durationMs?: number;
  paused?: boolean;
}

export interface ProgressBarHandle {
  applyState: (params: ProgressBarApplyStateParams) => void;
  showPosition: (ms: number) => void;
}

export interface ProgressBarProps {
  getPositionMs: () => number;
  onSeek: (positionMs: number) => void;
  onDragSeek: (newPosMs: number) => void;
  isActive?: boolean;
  /** A picture behind the bar, placed from the touch box of the bar. */
  scenery?: React.ReactNode;
}

export const ProgressBar = memo(
  forwardRef<ProgressBarHandle, ProgressBarProps>(function ProgressBar(
    { getPositionMs, onSeek, onDragSeek, isActive = true, scenery },
    ref
  ) {
    const duration = useSpotifyPlayerStore((s) => s.duration);
    const isPaused = useSpotifyPlayerStore((s) => s.isPaused);
    const player = useSpotifyPlayerStore((s) => s.player);
    const currentTrackId = useSpotifyPlayerStore((s) => s.currentTrack?.id);

    const progressBarRef = useRef<HTMLDivElement>(null);
    const progressBarFillRef = useRef<HTMLDivElement>(null);
    const progressBarThumbRef = useRef<HTMLDivElement>(null);
    const positionLabelRef = useRef<HTMLSpanElement>(null);

    // Keep duration and paused out of React state for animations
    const durationRef = useRef(duration > 0 ? duration : 0);
    const isPausedRef = useRef(isPaused);
    const isDraggingRef = useRef(false);
    const [isDragging, setIsDragging] = useState(false);
    /** 0 or 1 while the finger holds the thumb at that end of the bar. */
    const heldEndRef = useRef<number | null>(null);
    const hasMovedRef = useRef(false);
    /** The place that the bar shows, or glides to. */
    const shownMsRef = useRef(0);
    /** Looks at the clock now and sets the next look. Empty while the bar is closed or covered. */
    const wakeClockRef = useRef<() => void>(() => {});
    const lastTrackIdRef = useRef(currentTrackId);

    /** What a screen reader says: "0:46 of 4:21", not a number of milliseconds. */
    const tellPosition = useCallback((positionMs: number) => {
      const slider = progressBarRef.current;
      if (!slider) return;
      const durationMs = durationRef.current;
      const position = Math.floor(durationMs > 0 ? Math.min(positionMs, durationMs) : positionMs);
      slider.setAttribute('aria-valuenow', String(position));
      if (durationMs > 0) slider.setAttribute('aria-valuetext', `${formatTime(position)} of ${formatTime(durationMs)}`);
    }, []);

    const showTime = useCallback((positionMs: number) => {
      const label = positionLabelRef.current;
      if (!label) return;
      const durationMs = durationRef.current;
      const ts = Math.floor((durationMs > 0 ? Math.min(positionMs, durationMs) : positionMs) / 1000);
      const text = `${Math.floor(ts / 60)}:${(ts % 60).toString().padStart(2, '0')}`;
      if (label.textContent !== text) label.textContent = text;
    }, []);

    /** Puts the fill and the thumb at a position: at once, or with a straight glide of `glideMs`. */
    const placeBar = useCallback((positionMs: number, glideMs: number) => {
      shownMsRef.current = positionMs;
      const durationMs = durationRef.current;
      const fill = progressBarFillRef.current;
      const thumb = progressBarThumbRef.current;
      if (!fill || !thumb) return;
      const percent = durationMs > 0 ? Math.max(0, Math.min(1, positionMs / durationMs)) : 0;
      const transition = glideMs > 0 ? `transform ${glideMs}ms linear` : 'none';
      fill.style.transition = transition;
      thumb.style.transition = transition;
      fill.style.transform = `scaleX(${percent})`;
      thumb.style.transform = `translateX(${percent * 100 - 100}%)`;
      if (glideMs <= 0) void fill.offsetHeight; // Force reflow so jump is committed immediately without transition
    }, []);

    /** A jump: a seek, a new song, a pause. The clock then goes on from there. */
    const renderProgress = useCallback(
      (positionMs: number) => {
        showTime(positionMs);
        placeBar(positionMs, 0);
        wakeClockRef.current();
      },
      [showTime, placeBar]
    );

    // Sync duration changes from store without overwriting valid duration with 0/missing
    useEffect(() => {
      if (duration && duration > 0) {
        durationRef.current = duration;
        renderProgress(getPositionMs());
      }
    }, [duration, getPositionMs, renderProgress]);

    // Sync isPaused changes from store
    useEffect(() => {
      isPausedRef.current = isPaused;
      renderProgress(getPositionMs());
    }, [isPaused, getPositionMs, renderProgress]);

    // Handle jumps on track changes
    useEffect(() => {
      if (currentTrackId && currentTrackId !== lastTrackIdRef.current) {
        lastTrackIdRef.current = currentTrackId;
        renderProgress(getPositionMs());
      }
    }, [currentTrackId, getPositionMs, renderProgress]);

    // Handle tab / window visibility change jump
    useEffect(() => {
      const handleSync = () => {
        if (document.visibilityState === 'visible') {
          renderProgress(getPositionMs());
        } else {
          wakeClockRef.current(); // The page is hidden: the clock sees that and stops.
        }
      };
      document.addEventListener('visibilitychange', handleSync);
      window.addEventListener('focus', handleSync);
      return () => {
        document.removeEventListener('visibilitychange', handleSync);
        window.removeEventListener('focus', handleSync);
      };
    }, [getPositionMs, renderProgress]);

    // Initial mount sync
    useEffect(() => {
      renderProgress(getPositionMs());
    }, [getPositionMs, renderProgress]);

    useImperativeHandle(
      ref,
      () => ({
        applyState: ({ positionMs, durationMs, paused }: ProgressBarApplyStateParams) => {
          if (typeof durationMs === 'number' && durationMs > 0) {
            durationRef.current = durationMs;
          }
          if (typeof paused === 'boolean') {
            isPausedRef.current = paused;
          }
          const targetPos = typeof positionMs === 'number' ? positionMs : getPositionMs();
          renderProgress(targetPos);
        },
        showPosition: (ms: number) => {
          const storeState = useSpotifyPlayerStore.getState();
          if (storeState.duration && storeState.duration > 0 && (!durationRef.current || durationRef.current <= 0)) {
            durationRef.current = storeState.duration;
          }
          isPausedRef.current = storeState.isPaused;
          renderProgress(ms);
          tellPosition(ms);
        },
      }),
      [getPositionMs, renderProgress, tellPosition]
    );

    const updatePositionFromPointer = (clientX: number) => {
      const currentDuration = durationRef.current;
      if (!progressBarRef.current || !currentDuration || currentDuration <= 0) return;
      const bounds = progressBarRef.current.getBoundingClientRect();
      const percent = Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width));
      const newPos = percent * currentDuration;

      const end = percent === 0 || percent === 1 ? percent : null;
      if (hasMovedRef.current && end !== null && end !== heldEndRef.current) haptic('select');
      heldEndRef.current = end;

      onDragSeek(newPos);

      showTime(newPos);
      if (progressBarFillRef.current && progressBarThumbRef.current) {
        progressBarFillRef.current.style.transition = 'none';
        progressBarThumbRef.current.style.transition = 'none';
        progressBarFillRef.current.style.transform = `scaleX(${percent})`;
        progressBarThumbRef.current.style.transform = `translateX(${percent * 100 - 100}%)`;
      }
      return percent;
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      const currentDuration = durationRef.current;
      if (!player || !currentDuration || currentDuration <= 0) return;
      isDraggingRef.current = true;
      hasMovedRef.current = false;
      setIsDragging(true);
      haptic('select');
      e.currentTarget.setPointerCapture?.(e.pointerId);
      updatePositionFromPointer(e.clientX);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const currentDuration = durationRef.current;
      if (!isDraggingRef.current || !player || !currentDuration || currentDuration <= 0) return;
      hasMovedRef.current = true;
      updatePositionFromPointer(e.clientX);
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      const currentDuration = durationRef.current;
      if (!isDraggingRef.current || !player || !currentDuration || currentDuration <= 0) return;
      isDraggingRef.current = false;
      setIsDragging(false);
      e.currentTarget.releasePointerCapture?.(e.pointerId);
      const percent = updatePositionFromPointer(e.clientX);
      // A tap on the bar has had its feeling. A drag gets a second one where it lets go.
      if (hasMovedRef.current && !playedHapticWithin(120)) haptic('select');
      if (percent !== undefined) {
        onSeek(percent * currentDuration);
      }
      wakeClockRef.current();
    };

    // The clock of the bar: one look each full second. It writes the time and starts the glide to the next second.
    // Nothing runs while the song is paused, the finger holds the bar, the page is hidden or the bar is covered.
    useEffect(() => {
      if (!isActive) return;

      let timer: number | undefined;
      let lastMs = -1;

      const look = () => {
        window.clearTimeout(timer);
        // Its own page: the floating player is still there when the window of punkrose is minimized.
        const page = progressBarRef.current?.ownerDocument ?? document;
        if (isPausedRef.current || isDraggingRef.current || page.hidden) return;
        const positionMs = getPositionMs();
        // The song is somewhere else than the bar: jump there, no glide across the bar.
        if (Math.abs(positionMs - shownMsRef.current) > SECOND_MS) placeBar(positionMs, 0);
        const untilNextMs = SECOND_MS - (positionMs % SECOND_MS);
        showTime(positionMs);
        tellPosition(positionMs);
        if (untilNextMs > GLIDE_REST_MS) placeBar(positionMs + untilNextMs, Math.round(untilNextMs - GLIDE_REST_MS));
        // At the end of a song the clock stands still, maybe 1 ms before a full second: no look each millisecond.
        timer = window.setTimeout(look, positionMs === lastMs ? SECOND_MS : Math.ceil(untilNextMs));
        lastMs = positionMs;
      };

      wakeClockRef.current = look;
      renderProgress(getPositionMs());
      const unsubscribe = subscribeToClockJumps(look);
      return () => {
        window.clearTimeout(timer);
        unsubscribe();
        wakeClockRef.current = () => {};
      };
    }, [isActive, getPositionMs, renderProgress, placeBar, showTime, tellPosition]);

    const handleKeyDown = (e: React.KeyboardEvent) => {
      const durationMs = durationRef.current;
      if (durationMs <= 0 || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
      const now = getPositionMs();
      const target = {
        ArrowLeft: now - KEY_STEP_MS, ArrowDown: now - KEY_STEP_MS,
        ArrowRight: now + KEY_STEP_MS, ArrowUp: now + KEY_STEP_MS,
        PageDown: now - KEY_PAGE_MS, PageUp: now + KEY_PAGE_MS,
        Home: 0, End: durationMs,
      }[e.key];
      if (target === undefined) return;
      e.preventDefault();
      // One second before the end, so the last key press does not jump into the next song.
      onSeek(Math.min(Math.max(0, target), Math.max(0, durationMs - 1000)));
    };

    return (
      <div className="mw-seek w-full flex flex-col gap-1 mt-2 lg:mt-4 group/slider" data-dragging={isDragging}>
        <div
          ref={progressBarRef}
          role="slider"
          aria-label="Playback progress"
          aria-valuenow={0}
          aria-valuemin={0}
          aria-valuemax={duration || durationRef.current || 0}
          aria-disabled={currentTrackId ? undefined : true}
          tabIndex={0}
          data-cursor="grab"
          data-precision="true"
          className="w-full h-8 min-h-[32px] relative flex items-center cursor-pointer touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)]"
          onKeyDown={handleKeyDown}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {scenery}
          <div className="progress-track absolute left-0 right-0 h-4 overflow-hidden rounded-full pointer-events-none scale-y-[0.6] group-hover/slider:scale-y-[0.85] transition-transform duration-300 ease-out origin-bottom bg-[var(--color-muted)]">
            <div
              ref={progressBarFillRef}
              className="progress-fill absolute left-0 top-0 bottom-0 w-full bg-[var(--color-dark)] rounded-full origin-left"
            />
          </div>
          <div
            ref={progressBarThumbRef}
            className="progress-thumb absolute left-0 top-0 bottom-0 w-full pointer-events-none"
          >
            <StickerIcon
              name="progressThumb"
              size={36}
              className={
                SNOOPY_STICKERS_ENABLED
                  ? `mw-seek-thumb progress-handle-scooter absolute right-0 bottom-2 translate-x-1/2 origin-bottom z-10 drop-shadow-md group-hover/slider:scale-125 transition-transform duration-300 ease-out max-w-none ${
                      isDragging ? 'scale-125' : ''
                    }`
                  : `mw-seek-thumb absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 origin-center z-10 drop-shadow-md group-hover/slider:scale-125 transition-transform duration-300 ease-out max-w-none ${
                      isDragging ? 'scale-125' : ''
                    }`
              }
              style={
                SNOOPY_STICKERS_ENABLED
                  ? {
                      transformOrigin:
                        SCOOTER_WHEEL_BOTTOM_OFFSET_PCT === 0
                          ? 'center bottom'
                          : `center calc(100% - ${SCOOTER_WHEEL_BOTTOM_OFFSET_PCT}%)`,
                      bottom: `calc(8px - ${(36 * SCOOTER_WHEEL_BOTTOM_OFFSET_PCT) / 100}px)`,
                    }
                  : {
                      transformOrigin: 'center center',
                    }
              }
            />
          </div>
        </div>
        <div className="flex justify-between w-full lg:mt-1">
          <span ref={positionLabelRef} className="mw-seek-time font-pixel text-caption text-[var(--color-dark)] font-bold tabular-nums">
            0:00
          </span>
          <span className="font-pixel text-caption text-[var(--color-dark)] font-bold tabular-nums">
            {formatTime(duration || durationRef.current || 0)}
          </span>
        </div>
      </div>
    );
  })
);

ProgressBar.displayName = 'ProgressBar';
