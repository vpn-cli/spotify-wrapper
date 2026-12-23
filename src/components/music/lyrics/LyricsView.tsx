import React, { useState, useRef, useCallback, useLayoutEffect, useEffect, useImperativeHandle, forwardRef } from 'react';
import { m, useIsPresent } from 'motion/react';
import './lyrics.css';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useIsMobile } from '@/hooks/useIsMobile';
import { subscribeToClockJumps } from '../playback/playbackClock';
import { exitTween, reducedFade, spring } from '@/lib/motion/presets';
import { useLyrics } from './useLyrics';
import { useLyricsScroll, findActiveLyricIndex, syncActiveLineWordDelays } from './useLyricsScroll';
import { LyricLines } from './LyricLines';
import { LyricsLoadingView, LyricsInstrumentalView, LyricsPlainView, LyricsNotFoundView, LyricsErrorView } from './LyricsStates';
import { AddLyricsModal } from './AddLyricsModal';
import { SyncOffsetControl } from './SyncOffsetControl';
import { useOverlayLayer } from '@/context/OverlayStackContext';
import { trapTabWithinContainer } from '@/lib/focusTrap';
import { CloseIcon, ChevronDownIcon, QuoteIcon } from '../icons';

// The longest sleep between two looks at the clock. A seek wakes the lines at once (clock jump), so this
// only bounds the error when the song or a timer does not run at its normal speed.
const MAX_SLEEP_MS = 1000;

export interface LyricsTrackDisplay {
  name?: string;
  artists?: string;
  art?: string | null;
}

export interface LyricsViewProps {
  trackId: string | null;
  trackDisplay: LyricsTrackDisplay;
  isPaused: boolean;
  getPositionMs: () => number;
  onSeek: (ms: number) => void;
  onClose: () => void;
}

export interface LyricsViewHandle {
  resync: (targetMs?: number) => void;
}

export {
  LYRICS_OVERLAY_COVERS_CONTENT_MIN_WIDTH,
  doesLyricsOverlayCoverContent,
} from './lyricsOverlayLayout';

export const LyricsView = React.memo(
  forwardRef<LyricsViewHandle, LyricsViewProps>(function LyricsView(
    { trackId, trackDisplay, isPaused, getPositionMs, onSeek, onClose },
    ref
  ) {
    const { lyricsData, setLyricsData, isLyricsLoading, offsetMs, setOffsetMs, retryLyrics } =
      useLyrics(trackId, trackDisplay?.name, trackDisplay?.artists);
    const playerDuration = useSpotifyPlayerStore((s) => s.duration);
    const [activeLyricIndex, setActiveLyricIndex] = useState<number>(-1);
    const activeLyricIndexRef = useRef<number>(-1);
    const isSynced = Boolean(lyricsData?.synced && lyricsData.synced.length > 0);

    const {
      lyricsContainerRef,
      lyricsLinesRef,
      manualOffsetRef,
      isManualBrowsingRef,
      isManualBrowsing,
      setIsManualBrowsing,
      manualTimeoutRef,
      updateLyricsPosition,
      resumeToActive,
    } = useLyricsScroll({ activeLyricIndexRef, isSynced });

    // Edit mode & manual lyrics states
    const [editMode, setEditMode] = useState<boolean>(() => {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (params.get('edit') === 'true') return true;
        return window.localStorage.getItem('arh_edit_mode') === 'true';
      }
      return false;
    });

    const [sessionSecret, setSessionSecret] = useState<string>('');
    const [isAddLyricsOpen, setIsAddLyricsOpen] = useState<boolean>(false);
    const [initialLyricsInput, setInitialLyricsInput] = useState<string>('');
    const isMobile = useIsMobile();
    const isPresent = useIsPresent();
    const containerRef = useRef<HTMLDivElement>(null);
    const previousFocusRef = useRef<HTMLElement | null>(null);
    const wasMobileRef = useRef(isMobile);
    wasMobileRef.current = isMobile;
    const [isSettledOpen, setIsSettledOpen] = useState(!isMobile);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;
    const { isTopLayer } = useOverlayLayer('lyrics', isPresent, {
      lockBackground: true,
      inertContent: isSettledOpen,
      inertChrome: isMobile && isSettledOpen,
      hideChrome: isMobile,
      inertNowPlaying: isMobile && isSettledOpen,
      hideNowPlaying: isMobile,
      useCloseWatcher: isPresent,
      onClose: () => onCloseRef.current(),
    });

    useEffect(() => {
      if (!isMobile) {
        setIsSettledOpen(true);
      }
    }, [isMobile]);

    useLayoutEffect(() => {
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        previousFocusRef.current = document.activeElement;
      }
      return () => {
        const prevEl = previousFocusRef.current;
        if (!wasMobileRef.current || !prevEl || !prevEl.isConnected) return;
        requestAnimationFrame(() => {
          if (!prevEl.isConnected || prevEl.closest('[inert]')) return;
          if (document.querySelector('[data-base-ui-portal]')) return;
          prevEl.focus({ preventScroll: true });
        });
      };
    }, []);

    useEffect(() => {
      if (!isMobile || !isPresent || !isSettledOpen) return;
      if (!isTopLayer()) return;
      const el = containerRef.current;
      if (el && !el.contains(document.activeElement)) {
        el.focus({ preventScroll: true });
      }
    }, [isMobile, isPresent, isSettledOpen, isTopLayer]);

    const [isReducedMotion, setIsReducedMotion] = useState<boolean>(() => {
      if (typeof window !== 'undefined') {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      }
      return false;
    });

    useEffect(() => {
      if (typeof window === 'undefined') return;
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const handler = (e: MediaQueryListEvent) => setIsReducedMotion(e.matches);
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }, []);

    const syncDelays = useCallback(
      (lineIdx: number, posMs: number) => {
        if (!lyricsData?.synced) return;
        syncActiveLineWordDelays(
          lineIdx,
          posMs,
          lyricsLinesRef.current[lineIdx],
          lyricsData.synced[lineIdx]
        );
      },
      [lyricsData, lyricsLinesRef]
    );

    // Initial positioning and resync on data/track load
    useLayoutEffect(() => {
      if (manualTimeoutRef.current) {
        clearTimeout(manualTimeoutRef.current);
        manualTimeoutRef.current = null;
      }
      isManualBrowsingRef.current = false;
      manualOffsetRef.current = 0;
      lyricsContainerRef.current?.removeAttribute('data-browsing');
      setIsManualBrowsing((prev) => (prev ? false : prev));

      if (!isSynced || !lyricsData?.synced) {
        activeLyricIndexRef.current = -1;
        setActiveLyricIndex(-1);
        lyricsLinesRef.current = [];
        if (lyricsContainerRef.current) {
          lyricsContainerRef.current.scrollTop = 0;
        }
        return;
      }

      const currentPos = getPositionMs();
      const activeIndex = findActiveLyricIndex(lyricsData.synced, currentPos);

      activeLyricIndexRef.current = activeIndex;
      setActiveLyricIndex(activeIndex);

      updateLyricsPosition(activeIndex, true);
      syncDelays(activeIndex, currentPos);
    }, [
      trackId,
      lyricsData,
      getPositionMs,
      updateLyricsPosition,
      syncDelays,
      manualTimeoutRef,
      isManualBrowsingRef,
      manualOffsetRef,
      setIsManualBrowsing,
      lyricsLinesRef,
    ]);

    // Sync word highlight timing after active line render commits
    useLayoutEffect(() => {
      if (activeLyricIndex < 0) return;
      syncDelays(activeLyricIndex, getPositionMs());
    }, [activeLyricIndex, getPositionMs, syncDelays]);

    // Finds the current line while the song plays, and sleeps until the next line starts.
    useEffect(() => {
      const lines = lyricsData?.synced;
      if (isPaused || !lines || lines.length === 0) return;
      let frameId = 0;
      let timer: number | undefined;

      const checkLine = () => {
        if (document.hidden) return;
        if (lyricsLinesRef.current.length !== lines.length) {
          lyricsLinesRef.current = new Array(lines.length).fill(null);
          activeLyricIndexRef.current = -1;
        }

        const currentPos = getPositionMs();
        const activeIndex = findActiveLyricIndex(lines, currentPos);

        if (activeIndex !== activeLyricIndexRef.current) {
          activeLyricIndexRef.current = activeIndex;
          setActiveLyricIndex(activeIndex);

          if (!isManualBrowsingRef.current) {
            updateLyricsPosition(activeIndex, false);
          }
        }
        const next = lines[activeIndex + 1];
        if (next) timer = window.setTimeout(checkLine, Math.min(MAX_SLEEP_MS, Math.ceil(next.timeMs - currentPos)));
      };

      // A seek, a new player state, or the page that comes back. The look waits for the next frame,
      // so a seek places the list first (resync) and this only sets the next sleep.
      const wake = () => {
        window.clearTimeout(timer);
        cancelAnimationFrame(frameId);
        frameId = requestAnimationFrame(checkLine);
      };

      wake();
      const unsubscribe = subscribeToClockJumps(wake);
      document.addEventListener('visibilitychange', wake);
      return () => {
        window.clearTimeout(timer);
        cancelAnimationFrame(frameId);
        unsubscribe();
        document.removeEventListener('visibilitychange', wake);
      };
    }, [
      isPaused,
      lyricsData,
      getPositionMs,
      updateLyricsPosition,
      lyricsLinesRef,
      isManualBrowsingRef,
    ]);

    // Expose resync imperative handle for seek & player state updates
    const resync = useCallback(
      (targetMs?: number) => {
        if (!lyricsData?.synced || lyricsData.synced.length === 0) return;
        const currentPos = targetMs !== undefined ? targetMs : getPositionMs();
        const targetIndex = findActiveLyricIndex(lyricsData.synced, currentPos);

        if (targetIndex !== activeLyricIndexRef.current) {
          activeLyricIndexRef.current = targetIndex;
          setActiveLyricIndex(targetIndex);
          if (!isManualBrowsingRef.current) {
            updateLyricsPosition(targetIndex, true);
          }
        }
        syncDelays(targetIndex, currentPos);
      },
      [lyricsData, getPositionMs, updateLyricsPosition, syncDelays, isManualBrowsingRef]
    );

    useImperativeHandle(
      ref,
      () => ({
        resync,
      }),
      [resync]
    );

    // Escape key handler
    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && isTopLayer()) {
          e.preventDefault();
          onClose();
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onClose, isTopLayer]);

    const handleLineClick = useCallback(
      (timeMs: number) => {
        onSeek(timeMs);
        resumeToActive();
      },
      [onSeek, resumeToActive]
    );

    const openAddLyrics = useCallback((initialText: string = '') => {
      setInitialLyricsInput(initialText);
      setIsAddLyricsOpen(true);
    }, []);

    const handleLyricsKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (!isMobile || !isPresent || !isTopLayer()) return;
        trapTabWithinContainer(containerRef.current, e);
      },
      [isMobile, isPresent, isTopLayer]
    );

    return (
      <m.div
        ref={containerRef}
        tabIndex={isMobile ? -1 : undefined}
        aria-label="Lyrics"
        onKeyDown={handleLyricsKeyDown}
        onAnimationComplete={() => {
          if (isMobile && isPresent) {
            setIsSettledOpen(true);
          }
        }}
        initial={
          isReducedMotion
            ? { opacity: 0 }
            : { opacity: 0, y: 24 }
        }
        animate={{ opacity: 1, y: 0 }}
        exit={
          isReducedMotion
            ? { opacity: 0, transition: reducedFade }
            : { opacity: 0, y: 24, transition: exitTween }
        }
        transition={
          isReducedMotion
            ? reducedFade
            : spring.sheet
        }
        className="outline-none fixed lg:absolute top-0 bottom-0 z-(--z-overlay) lg:z-(--z-player-sheet) bg-[var(--color-bg)] flex flex-col pointer-events-auto lg:transition-[left,right] lg:duration-300 max-lg:inset-0 max-lg:w-full pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] lg:pt-0 lg:pb-0 lg:left-[var(--sidebar-width)] lg:right-[400px] xl:right-[420px] 2xl:right-[440px]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 sm:p-4 shrink-0 border-b-2 border-[var(--color-muted)] bg-[var(--color-light)]/50">
          <span className="font-pixel text-body font-bold text-[var(--color-dark)] flex items-center gap-2">
            <span className="text-[var(--color-vibrant)] inline-flex items-center"><QuoteIcon size={18} /></span> Lyrics
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {editMode && isSynced && (
              <SyncOffsetControl
                trackId={trackId}
                offsetMs={offsetMs}
                onOffsetChange={setOffsetMs}
                onResync={resync}
                sessionSecret={sessionSecret}
                onSessionSecretChange={setSessionSecret}
              />
            )}
            <button
              data-cursor="music"
              onClick={() => {
                const next = !editMode;
                setEditMode(next);
                if (typeof window !== 'undefined') {
                  window.localStorage.setItem('arh_edit_mode', next ? 'true' : 'false');
                }
              }}
              className={`kitty-pill-bounce font-pixel text-meta min-h-[36px] sm:min-h-[30px] px-3 py-1 rounded-full border transition-all ${
                editMode
                  ? 'bg-[var(--color-light)] text-[var(--color-dark)] border-[var(--color-dark)] font-bold shadow-xs'
                  : 'bg-white hover:bg-[var(--color-light)] text-[var(--color-text-muted)] border-[var(--color-muted)]'
              }`}
              title="Toggle Edit Mode (for VPN)"
            >
              {editMode ? 'EDIT MODE: ON' : 'EDIT MODE'}
            </button>
            <button
              data-cursor="music"
              onClick={onClose}
              className="kitty-interactive-btn w-10 h-10 sm:w-8 sm:h-8 min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-full bg-white hover:bg-[var(--color-vibrant)] text-[var(--color-dark)] hover:text-[var(--on-vibrant)] border border-[var(--color-muted)] transition-colors shadow-xs"
              aria-label="Close Lyrics"
            >
              <CloseIcon size={14} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div
          ref={lyricsContainerRef}
          data-paused={isPaused}
          className={`flex-1 min-h-0 relative select-none lyrics-container overscroll-contain ${
            isSynced ? 'overflow-hidden px-6' : 'overflow-y-auto px-4 custom-scrollbar'
          }`}
          style={{
            position: 'relative',
            animationPlayState: isPaused ? 'paused' : 'running',
            ['--lyrics-play-state' as string]: isPaused ? 'paused' : 'running',
          } as React.CSSProperties}
        >
          {isLyricsLoading ? (
            <LyricsLoadingView />
          ) : lyricsData?.status === 'error' ? (
            <LyricsErrorView
              trackName={trackDisplay.name}
              artistName={trackDisplay.artists}
              albumArt={trackDisplay.art}
              onRetry={retryLyrics}
              isRetrying={isLyricsLoading}
            />
          ) : isSynced && lyricsData?.synced ? (
            <LyricLines
              lines={lyricsData.synced}
              activeLyricIndex={activeLyricIndex}
              isManualBrowsing={isManualBrowsing}
              isReducedMotion={isReducedMotion}
              lyricsLinesRef={lyricsLinesRef}
              onLineClick={handleLineClick}
            />
          ) : lyricsData?.instrumental ? (
            <LyricsInstrumentalView
              editMode={editMode}
              onAddLyrics={() => openAddLyrics('')}
            />
          ) : lyricsData?.plain ? (
            <LyricsPlainView
              plain={lyricsData.plain}
              editMode={editMode}
              trackId={trackId}
              durationMs={playerDuration}
              sessionSecret={sessionSecret}
              onSessionSecretChange={setSessionSecret}
              onAddLyrics={() => openAddLyrics(lyricsData.plain || '')}
              onSaveSuccess={(newData) => setLyricsData(newData)}
            />
          ) : (
            <LyricsNotFoundView
              trackName={trackDisplay.name}
              artistName={trackDisplay.artists}
              albumArt={trackDisplay.art}
              editMode={editMode}
              onAddLyrics={() => openAddLyrics('')}
              onRecheck={retryLyrics}
              isRechecking={isLyricsLoading}
            />
          )}
          {isSynced && !isLyricsLoading && (
            <>
              <div aria-hidden="true" className="lyrics-edge lyrics-edge-top" />
              <div aria-hidden="true" className="lyrics-edge lyrics-edge-bottom" />
            </>
          )}
        </div>

        {/* Back to now pill */}
        <div
          inert={!(isManualBrowsing && isSynced)}
          className={`absolute bottom-[max(2rem,calc(1rem+env(safe-area-inset-bottom)))] lg:bottom-8 left-1/2 -translate-x-1/2 transition-[opacity,translate] duration-300 ease-(--ease-out) motion-reduce:translate-y-0 z-(--z-overlay) ${
            isManualBrowsing && isSynced
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-4 pointer-events-none'
          }`}
        >
          <button
            data-cursor="music"
            onClick={resumeToActive}
            className="bg-[var(--color-dark)] text-[var(--color-bg)] hover:text-[var(--on-vibrant)] font-pixel text-caption font-bold px-4 py-2 rounded-full shadow-lg hover:bg-[var(--color-vibrant)] transition-[color,background-color,border-color,scale] active:scale-95 flex items-center gap-1.5"
          >
            <ChevronDownIcon size={14} /> Back to now
          </button>
        </div>

        {/* Manual Lyrics Modal */}
        <AddLyricsModal
          isOpen={isAddLyricsOpen}
          onClose={() => setIsAddLyricsOpen(false)}
          trackId={trackId}
          trackName={trackDisplay.name}
          artistName={trackDisplay.artists}
          durationMs={playerDuration}
          initialLyrics={initialLyricsInput}
          sessionSecret={sessionSecret}
          onSessionSecretChange={setSessionSecret}
          onSaveSuccess={(newData) => setLyricsData(newData)}
        />
      </m.div>
    );
  })
);
