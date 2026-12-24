"use client";

import React, { memo, startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  animate,
  m,
  useDragControls,
  useMotionValue,
  useMotionValueEvent,
  useTransform,
  type PanInfo,
} from 'motion/react';
import { useSleepTimerStore } from '@/store/sleepTimerStore';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useIsMobile } from '@/hooks/useIsMobile';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import {
  useIsNowPlayingHidden,
  useIsNowPlayingInert,
  useOverlayLayer,
} from '@/context/OverlayStackContext';
import { trapTabWithinContainer } from '@/lib/focusTrap';
import { haptic } from '@/lib/haptics';
import {
  exitTween,
  morphCrossfade,
  reducedFade,
  sheetFade,
  spring,
  stagger,
} from '@/lib/motion/presets';
import './rest.css';
import { ProgressBar, ProgressBarHandle } from './ProgressBar';
import { PlaybackControls } from './PlaybackControls';
import { VolumeButton } from './VolumeButton';
import { QueuePanel } from './QueuePanel';
import { NowPlayingLyricLine } from './NowPlayingLyricLine';
import { NextSongTicket } from './NextSongTicket';
import { SnoopyMenu } from './SnoopyMenu';
import { SnoopyRoad } from './SnoopyRoad';
import { ChevronDownIcon, MusicNoteIcon, QuoteIcon } from '../icons';
import { TrackActionsMenu } from '../TrackActionsMenu';
import { LikeButton } from '../LikeButton';
import { SongLikeButton } from '../SongLikeButton';
import { IconSwap } from '../motion/IconSwap';
import { SongSwap } from '../motion/SongSwap';
import { VinylRecord } from './VinylRecord';
import { SoundWaves } from './SoundWaves';
import { FALLBACK_COVER_URL } from '@/lib/spotify/images';


export interface NowPlayingPanelProps {
  progressBarRef?: React.Ref<ProgressBarHandle>;
  showLyrics: boolean;
  onToggleLyrics: () => void;
  /** Only for a view that already knows it. Without it, the star reads the song's own state. */
  isSaved?: boolean;
  toggleSaveTrack: (save: boolean) => Promise<void>;
  getPositionMs: () => number;
  onSeek: (positionMs: number) => void;
  onDragSeek: (newPosMs: number) => void;
  token: string | null;
  togglePlay: () => Promise<void>;
  prevTrack: () => void;
  nextTrack: () => void;
  toggleShuffle: () => Promise<void>;
  toggleRepeat: () => Promise<void>;
  onExpandQueue: (tab: 'queue' | 'recent') => void;
  playQueueItem: (index: number) => Promise<void>;
  playTrack: (uri: string, contextUri?: string, trackObj?: unknown) => Promise<void>;
  playContextTrack: (contextUri: string, trackUri: string) => Promise<void>;
  handleAddToQueue: (trackOrUri: unknown, contextUri?: string) => Promise<void>;
  onAddToPlaylist?: (uri: string) => void;
  onAddMemory?: (entity: any, type: 'track' | 'artist' | 'playlist') => void;
  onOpenArtist?: (artistId: string) => void;
  onOpenAlbum?: (albumId: string) => void;
  isMobileOpen?: boolean;
  onMobileClose?: () => void;
  miniCoverRef?: React.RefObject<HTMLDivElement | null>;
  miniTriggerRef?: React.RefObject<HTMLButtonElement | null>;
  prepareOpenRef?: React.MutableRefObject<(() => void) | null>;
  onSheetSettledOpenChange?: (settledOpen: boolean) => void;
}

const openSleepTimer = () => useSleepTimerStore.getState().openSheet();

/** One element for all renders, so the memo of the progress bar holds. */
const ROAD = <SnoopyRoad />;

/** Dragged down, the sheet moves this much of the finger's distance. */
const SHEET_DRAG_ELASTIC = 0.8;

/** Let go lower than this, the sheet closes. */
function getCloseDistance(): number {
  return (window.innerHeight > 0 ? window.innerHeight : 844) * 0.25;
}

type SheetPhase = 'closed' | 'opening' | 'open' | 'closing';

function getTrackArtUrl(track: any): string {
  return (
    track?.album?.images?.[0]?.url ||
    (typeof track?.album?.images?.[0] === 'string' ? track.album.images[0] : '') ||
    FALLBACK_COVER_URL
  );
}

export const NowPlayingPanel = memo(function NowPlayingPanel({
  progressBarRef,
  showLyrics,
  onToggleLyrics,
  isSaved,
  toggleSaveTrack,
  getPositionMs,
  onSeek,
  onDragSeek,
  token,
  togglePlay,
  prevTrack,
  nextTrack,
  toggleShuffle,
  toggleRepeat,
  onExpandQueue,
  playQueueItem,
  playTrack,
  playContextTrack,
  handleAddToQueue,
  onAddToPlaylist,
  onAddMemory,
  onOpenArtist,
  onOpenAlbum,
  isMobileOpen = false,
  onMobileClose,
  miniCoverRef,
  miniTriggerRef,
  prepareOpenRef,
  onSheetSettledOpenChange,
}: NowPlayingPanelProps) {
  const currentTrack = useSpotifyPlayerStore((s) => s.currentTrack);
  const isPaused = useSpotifyPlayerStore((s) => s.isPaused);
  const accountTier = useSpotifyPlayerStore((s) => s.accountTier);
  const isFree = accountTier === 'free';
  const [likeTrigger, setLikeTrigger] = useState(0);

  const isMobile = useIsMobile();
  const prefersReducedMotion = usePrefersReducedMotion();

  const [sheetPhase, setSheetPhase] = useState<SheetPhase>(isMobileOpen ? 'open' : 'closed');
  const [isSettledInert, setIsSettledInert] = useState<boolean>(isMobile && isMobileOpen);
  const sheetPhaseRef = useRef<SheetPhase>(sheetPhase);
  sheetPhaseRef.current = sheetPhase;

  const onMobileCloseRef = useRef(onMobileClose);
  onMobileCloseRef.current = onMobileClose;

  const isNowPlayingInert = useIsNowPlayingInert();
  const isNowPlayingHidden = useIsNowPlayingHidden();

  const { isTopLayer } = useOverlayLayer('now-playing', isMobile && isMobileOpen, {
    lockBackground: isMobile && (sheetPhase === 'open' || isSettledInert),
    inertContent: isMobile && isSettledInert,
    inertChrome: isMobile && isSettledInert,
    hideChrome: isMobile && isSettledInert,
    useCloseWatcher: isMobile && isMobileOpen,
    onClose: () => onMobileCloseRef.current?.(),
  });

  useEffect(() => {
    if (!isMobile || !isMobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopLayer()) {
        e.preventDefault();
        onMobileClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobile, isMobileOpen, isTopLayer, onMobileClose]);

  const panelRef = useRef<HTMLDivElement>(null);
  const recordTargetRef = useRef<HTMLDivElement>(null);
  const clonePortalRef = useRef<HTMLDivElement>(null);
  const preMeasuredRectsRef = useRef<{
    miniRect: DOMRect | null;
    recordRect: DOMRect | null;
  } | null>(null);
  const morphGenRef = useRef(0);
  const isCloneActiveRef = useRef(false);
  const cloneSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const activeAnimsRef = useRef<Array<{ stop: () => void }>>([]);
  const prevMobileOpenRef = useRef(isMobileOpen);
  const prevIsMobileRef = useRef(isMobile);

  const dragControls = useDragControls();
  const sheetY = useMotionValue(0);
  const isFingerDownRef = useRef(false);
  const isPastCloseRef = useRef(false);
  useMotionValueEvent(sheetY, 'change', (latest) => {
    if (latest < 0) {
      sheetY.set(0);
    }
    if (!isFingerDownRef.current) return;
    // The finger feels the point from where the sheet closes when it lets go.
    const willClose = latest > getCloseDistance();
    if (willClose && !isPastCloseRef.current) haptic('grip');
    isPastCloseRef.current = willClose;
  });
  const openProgress = useMotionValue(isMobileOpen ? 1 : 0);
  const dragFade = useTransform(sheetY, (latestY) => {
    const vh = typeof window !== 'undefined' && window.innerHeight > 0 ? window.innerHeight : 844;
    return Math.max(0.15, 1 - Math.max(0, latestY) / (vh * 0.65));
  });
  const sheetOpacity = useTransform([openProgress, dragFade], (vals: number[]) => vals[0] * vals[1]);

  const stopActiveAnims = useCallback(() => {
    for (const ctrl of activeAnimsRef.current) {
      ctrl.stop();
    }
    activeAnimsRef.current = [];
  }, []);

  const cloneX = useMotionValue(0);
  const cloneY = useMotionValue(0);
  const cloneScale = useMotionValue(1);
  const cloneOpacity = useMotionValue(0);

  const setMiniCoverHidden = useCallback(
    (hidden: boolean) => {
      if (miniCoverRef?.current) {
        miniCoverRef.current.style.opacity = hidden ? '0' : '';
      }
    },
    [miniCoverRef]
  );

  const setRecordHidden = useCallback((hidden: boolean, crossfade = false) => {
    const el = recordTargetRef.current;
    if (!el) return;
    if (hidden) {
      el.style.transition = 'none';
      el.style.opacity = '0';
    } else {
      el.style.transition = crossfade ? 'opacity 100ms ease-out' : 'none';
      el.style.opacity = '';
    }
  }, []);

  const showCloneBox = useCallback((width: number, height: number) => {
    const el = clonePortalRef.current;
    if (!el) return;
    el.style.width = `${width}px`;
    el.style.height = `${height}px`;
    el.style.visibility = 'visible';
  }, []);

  const hideCloneBox = useCallback(() => {
    const el = clonePortalRef.current;
    if (!el) return;
    el.style.visibility = 'hidden';
  }, []);

  const cleanupMorphState = useCallback(() => {
    stopActiveAnims();
    isCloneActiveRef.current = false;
    cloneOpacity.set(0);
    hideCloneBox();
    setRecordHidden(false, false);
    setMiniCoverHidden(false);
  }, [stopActiveAnims, cloneOpacity, hideCloneBox, setRecordHidden, setMiniCoverHidden]);

  useEffect(() => {
    if (!prepareOpenRef) return;
    prepareOpenRef.current = () => {
      preMeasuredRectsRef.current = {
        miniRect: miniCoverRef?.current?.getBoundingClientRect() ?? null,
        recordRect: recordTargetRef.current?.getBoundingClientRect() ?? null,
      };
    };
    return () => {
      prepareOpenRef.current = null;
    };
  }, [prepareOpenRef, miniCoverRef]);

  useEffect(() => {
    onSheetSettledOpenChange?.(isMobile && sheetPhase === 'open');
  }, [isMobile, sheetPhase, onSheetSettledOpenChange]);

  const prevFocusPhaseRef = useRef<SheetPhase>(sheetPhase);
  const hadOpenCycleRef = useRef<boolean>(isMobile && isMobileOpen);

  useEffect(() => {
    if (isMobile && (isMobileOpen || sheetPhase !== 'closed')) {
      hadOpenCycleRef.current = true;
    }
  }, [isMobile, isMobileOpen, sheetPhase]);

  useEffect(() => {
    const prevPhase = prevFocusPhaseRef.current;
    prevFocusPhaseRef.current = sheetPhase;

    if (!isMobile) {
      hadOpenCycleRef.current = false;
      return;
    }

    if (sheetPhase === 'open' && prevPhase !== 'open') {
      if (isTopLayer() && !isNowPlayingInert && panelRef.current && !panelRef.current.contains(document.activeElement)) {
        panelRef.current.focus({ preventScroll: true });
      }
      return;
    }

    if (sheetPhase === 'closed' && !isMobileOpen && hadOpenCycleRef.current) {
      hadOpenCycleRef.current = false;
      const target = miniTriggerRef?.current;
      if (!target || !target.isConnected) return;

      const active = document.activeElement;
      const shouldRestore =
        !active ||
        active === document.body ||
        Boolean(panelRef.current?.contains(active));
      if (!shouldRestore) return;

      const tryFocus = () => {
        if (!target.isConnected || target.closest('[inert]')) return false;
        if (document.querySelector('[data-base-ui-portal]')) return false;
        target.focus({ preventScroll: true });
        return true;
      };

      if (!tryFocus()) {
        const raf = requestAnimationFrame(() => {
          tryFocus();
        });
        return () => cancelAnimationFrame(raf);
      }
    }
  }, [isMobile, isMobileOpen, sheetPhase, isTopLayer, isNowPlayingInert, miniTriggerRef]);

  useEffect(() => {
    return () => {
      morphGenRef.current += 1;
      stopActiveAnims();
      setMiniCoverHidden(false);
      onSheetSettledOpenChange?.(false);
    };
  }, [stopActiveAnims, setMiniCoverHidden, onSheetSettledOpenChange]);

  useLayoutEffect(() => {
    const wasMobile = prevIsMobileRef.current;
    prevIsMobileRef.current = isMobile;

    if (!isMobile) {
      morphGenRef.current += 1;
      cleanupMorphState();
      sheetY.set(0);
      openProgress.set(isMobileOpen ? 1 : 0);
      setSheetPhase(isMobileOpen ? 'open' : 'closed');
      setIsSettledInert(false);
      prevMobileOpenRef.current = isMobileOpen;
      return;
    }

    // Crossing from desktop -> mobile while already open/closed
    if (!wasMobile && isMobile) {
      cleanupMorphState();
      sheetY.set(0);
      openProgress.set(isMobileOpen ? 1 : 0);
      setSheetPhase(isMobileOpen ? 'open' : 'closed');
      setIsSettledInert(isMobileOpen);
      prevMobileOpenRef.current = isMobileOpen;
      return;
    }

    const wasOpen = prevMobileOpenRef.current;
    if (wasOpen === isMobileOpen) return;
    prevMobileOpenRef.current = isMobileOpen;

    const gen = ++morphGenRef.current;
    stopActiveAnims();

    if (isMobileOpen) {
      if (sheetPhaseRef.current === 'closing') {
        setSheetPhase('opening');
      }
      const surfaceAnim = animate(
        openProgress,
        1,
        prefersReducedMotion ? reducedFade : sheetFade
      );
      const yAnim = animate(
        sheetY,
        0,
        prefersReducedMotion ? reducedFade : spring.sheet
      );
      activeAnimsRef.current.push(surfaceAnim, yAnim);

      const cachedRects = preMeasuredRectsRef.current;
      preMeasuredRectsRef.current = null;
      const miniRect = cachedRects?.miniRect ?? miniCoverRef?.current?.getBoundingClientRect();
      const recordRect = cachedRects?.recordRect ?? recordTargetRef.current?.getBoundingClientRect();
      const canMorph =
        !prefersReducedMotion &&
        Boolean(currentTrack) &&
        Boolean(clonePortalRef.current) &&
        Boolean(miniRect && miniRect.width > 0 && miniRect.height > 0) &&
        Boolean(recordRect && recordRect.width > 0 && recordRect.height > 0);

      if (!canMorph || !miniRect || !recordRect) {
        isCloneActiveRef.current = false;
        cloneOpacity.set(0);
        hideCloneBox();
        setRecordHidden(false, false);
        setMiniCoverHidden(false);

        const waitMs = prefersReducedMotion ? 150 : 420;
        const t = window.setTimeout(() => {
          if (morphGenRef.current !== gen) return;
          setSheetPhase('open');
          setIsSettledInert(true);
        }, waitMs);
        activeAnimsRef.current.push({ stop: () => window.clearTimeout(t) });
        return;
      }

      const baseW = isCloneActiveRef.current && cloneSizeRef.current.width > 0
        ? cloneSizeRef.current.width
        : recordRect.width;
      const baseH = isCloneActiveRef.current && cloneSizeRef.current.height > 0
        ? cloneSizeRef.current.height
        : recordRect.height;
      cloneSizeRef.current = { width: baseW, height: baseH };

      // Target record rect assuming sheet settles at y = 0
      const currentSheetOffsetY = sheetY.get();
      const settledRecordTop = recordRect.top - currentSheetOffsetY;
      const targetX = recordRect.left + recordRect.width / 2 - baseW / 2;
      const targetY = settledRecordTop + recordRect.height / 2 - baseH / 2;
      const targetScale = recordRect.width / baseW;

      if (!isCloneActiveRef.current) {
        const startX = miniRect.left + miniRect.width / 2 - baseW / 2;
        const startY = miniRect.top + miniRect.height / 2 - baseH / 2;
        const startScale = miniRect.width / baseW;
        // jump(), not set(): set() makes Motion read the move from the old place as a speed, so the
        // spring started at up to 15,000 px/s away from the record on the first open.
        cloneX.jump(startX);
        cloneY.jump(startY);
        cloneScale.jump(startScale);
        cloneOpacity.set(1);
      } else {
        const opAnim = animate(cloneOpacity, 1, morphCrossfade);
        activeAnimsRef.current.push(opAnim);
      }

      isCloneActiveRef.current = true;
      showCloneBox(baseW, baseH);
      setMiniCoverHidden(true);
      setRecordHidden(true, false);

      const ax = animate(cloneX, targetX, spring.sheet);
      const ay = animate(cloneY, targetY, spring.sheet);
      const as = animate(cloneScale, targetScale, spring.sheet);
      activeAnimsRef.current.push(ax, ay, as);

      Promise.all([ax.finished, ay.finished, as.finished]).then(() => {
        if (morphGenRef.current !== gen) return;
        setRecordHidden(false, true);
        const fadeOut = animate(cloneOpacity, 0, morphCrossfade);
        activeAnimsRef.current.push(fadeOut);
        fadeOut.finished.then(() => {
          if (morphGenRef.current !== gen) return;
          isCloneActiveRef.current = false;
          hideCloneBox();
          setMiniCoverHidden(false);
          setSheetPhase('open');
          setIsSettledInert(true);
        });
      });
      return;
    }

    // Closing (Minimize or drag-dismiss)
    setSheetPhase('closing');
    sheetY.stop();

    const surfaceClose = animate(
      openProgress,
      0,
      prefersReducedMotion ? reducedFade : exitTween
    );
    activeAnimsRef.current.push(surfaceClose);

    const miniRect = miniCoverRef?.current?.getBoundingClientRect();
    const recordRect = recordTargetRef.current?.getBoundingClientRect();
    const canMorph =
      !prefersReducedMotion &&
      Boolean(currentTrack) &&
      Boolean(clonePortalRef.current) &&
      Boolean(miniRect && miniRect.width > 0 && miniRect.height > 0) &&
      Boolean(recordRect && recordRect.width > 0 && recordRect.height > 0);

    if (!canMorph || !miniRect || !recordRect) {
      isCloneActiveRef.current = false;
      cloneOpacity.set(0);
      hideCloneBox();
      setRecordHidden(false, false);
      setMiniCoverHidden(false);

      surfaceClose.finished.then(() => {
        if (morphGenRef.current !== gen) return;
        sheetY.set(0);
        if (panelRef.current) panelRef.current.scrollTop = 0;
        setSheetPhase('closed');
        setIsSettledInert(false);
      });
      return;
    }

    const baseW = isCloneActiveRef.current && cloneSizeRef.current.width > 0
      ? cloneSizeRef.current.width
      : recordRect.width;
    const baseH = isCloneActiveRef.current && cloneSizeRef.current.height > 0
      ? cloneSizeRef.current.height
      : recordRect.height;
    cloneSizeRef.current = { width: baseW, height: baseH };

    if (!isCloneActiveRef.current) {
      const startX = recordRect.left + recordRect.width / 2 - baseW / 2;
      const startY = recordRect.top + recordRect.height / 2 - baseH / 2;
      const startScale = recordRect.width / baseW;
      // jump(), as in the open: after a drag down, set() gave the close a false speed down the screen.
      cloneX.jump(startX);
      cloneY.jump(startY);
      cloneScale.jump(startScale);
      cloneOpacity.set(1);
    } else {
      const opAnim = animate(cloneOpacity, 1, morphCrossfade);
      activeAnimsRef.current.push(opAnim);
    }

    const targetX = miniRect.left + miniRect.width / 2 - baseW / 2;
    const targetY = miniRect.top + miniRect.height / 2 - baseH / 2;
    const targetScale = miniRect.width / baseW;

    isCloneActiveRef.current = true;
    showCloneBox(baseW, baseH);
    setRecordHidden(true, false);
    setMiniCoverHidden(true);

    const ax = animate(cloneX, targetX, spring.sheet);
    const ay = animate(cloneY, targetY, spring.sheet);
    const as = animate(cloneScale, targetScale, spring.sheet);
    activeAnimsRef.current.push(ax, ay, as);

    Promise.all([ax.finished, ay.finished, as.finished]).then(() => {
      if (morphGenRef.current !== gen) return;
      setMiniCoverHidden(false);
      const fadeOut = animate(cloneOpacity, 0, morphCrossfade);
      activeAnimsRef.current.push(fadeOut);
      fadeOut.finished.then(() => {
        if (morphGenRef.current !== gen) return;
        isCloneActiveRef.current = false;
        hideCloneBox();
        setRecordHidden(false, false);
        sheetY.set(0);
        if (panelRef.current) panelRef.current.scrollTop = 0;
        setSheetPhase('closed');
        setIsSettledInert(false);
      });
    });
  }, [
    isMobile,
    isMobileOpen,
    prefersReducedMotion,
    currentTrack,
    miniCoverRef,
    openProgress,
    sheetY,
    cloneX,
    cloneY,
    cloneScale,
    cloneOpacity,
    stopActiveAnims,
    cleanupMorphState,
    showCloneBox,
    hideCloneBox,
    setMiniCoverHidden,
    setRecordHidden,
  ]);

  const handleToggleLike = useCallback(
    (save: boolean) => {
      // The record joins in at once, but after the star: a transition never holds up the tap.
      if (save) startTransition(() => setLikeTrigger((n) => n + 1));
      return toggleSaveTrack(save);
    },
    [toggleSaveTrack]
  );

  // The lyric line opens Lyrics; it never closes it.
  const openLyrics = useCallback(() => {
    if (!showLyrics) onToggleLyrics();
  }, [showLyrics, onToggleLyrics]);

  const handleDragPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isMobile || !isMobileOpen) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, input, [role="slider"], [role="menu"]')) {
        return;
      }
      // Motion blocks text selection and native drag-and-drop only for its own drag listener,
      // and this sheet uses dragListener={false}. With a mouse, a press on selected text would
      // start a native drag: the browser then sends drag events, not pointer events, so the
      // drag never ends and the sheet stays stuck part-way down (PR-37).
      e.preventDefault();
      dragControls.start(e);
    },
    [isMobile, isMobileOpen, dragControls]
  );

  const handleDragEnd = useCallback(
    (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      if (!isMobile || !isMobileOpen) return;
      isFingerDownRef.current = false;
      // Motion starts the spring back to the top as soon as the finger lifts, and calls this one frame
      // later. sheetY can then be nearer the top than where the finger left the sheet, so the finger's
      // own distance counts too (PR-37).
      const releasedY = Math.max(sheetY.get(), info.offset.y * SHEET_DRAG_ELASTIC);
      const shouldDismiss = releasedY > getCloseDistance() || info.velocity.y > 500;

      if (shouldDismiss) {
        // A quick flick closes the sheet before it passes the point.
        if (!isPastCloseRef.current) haptic('grip');
        sheetY.stop();
        requestAnimationFrame(() => sheetY.stop());
        onMobileClose?.();
      } else {
        requestAnimationFrame(() => {
          animate(sheetY, 0, prefersReducedMotion ? reducedFade : spring.sheet);
        });
      }
    },
    [isMobile, isMobileOpen, sheetY, onMobileClose, prefersReducedMotion]
  );

  const displayPhase: SheetPhase =
    isMobileOpen && sheetPhase === 'closed' ? 'opening' : sheetPhase;
  const isClosedMobile = isMobile && displayPhase === 'closed';
  const isPanelInactive = isMobile && displayPhase !== 'open';
  // Lyrics has come in over the whole panel. This ends when Lyrics starts to go.
  const isCovered = isMobile && isNowPlayingInert;
  const isInteractiveSheet = !isMobile || (isMobileOpen && displayPhase !== 'closing');
  const isPanelInert = isClosedMobile || (isMobile && isNowPlayingInert);
  const isPanelAriaHidden = isClosedMobile || (isMobile && isNowPlayingHidden);

  const handlePanelKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!isMobile || isClosedMobile || isNowPlayingInert || !isTopLayer()) return;
      trapTabWithinContainer(panelRef.current, e);
    },
    [isMobile, isClosedMobile, isNowPlayingInert, isTopLayer]
  );

  const sectionMotion = (index: number) => {
    if (!isMobile || prefersReducedMotion) {
      return {
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0 },
      };
    }
    if (displayPhase === 'closed') {
      return {
        animate: { opacity: 0, y: 12 },
        transition: { duration: 0 },
      };
    }
    if (isMobileOpen) {
      return {
        animate: { opacity: 1, y: 0 },
        transition: {
          ...spring.sheet,
          delay: stagger.sheetInitialDelay + index * stagger.each,
        },
      };
    }
    return {
      animate: { opacity: 0, y: 12 },
      transition: exitTween,
    };
  };

  return (
    <>
      <m.div
        ref={panelRef}
        data-sheet-state={isMobile ? displayPhase : 'desktop'}
        inert={isPanelInert ? true : undefined}
        aria-hidden={isPanelAriaHidden ? true : undefined}
        role={isMobile && !isClosedMobile ? 'dialog' : undefined}
        aria-modal={isMobile && !isClosedMobile ? true : undefined}
        aria-label={isMobile && !isClosedMobile ? 'Now Playing' : undefined}
        tabIndex={isMobile && !isClosedMobile ? -1 : undefined}
        onKeyDown={handlePanelKeyDown}
        drag={isMobile && isMobileOpen && displayPhase !== 'closing' ? 'y' : false}
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: SHEET_DRAG_ELASTIC }}
        dragMomentum={false}
        dragTransition={
          prefersReducedMotion
            ? { bounceStiffness: 1200, bounceDamping: 90 }
            : { bounceStiffness: 350, bounceDamping: 32 }
        }
        onDragStart={() => {
          isFingerDownRef.current = true;
          isPastCloseRef.current = false;
        }}
        onDragEnd={handleDragEnd}
        style={isMobile ? { y: sheetY, opacity: sheetOpacity } : undefined}
        className={`mw-now-playing-panel outline-none shrink-0 bg-[var(--color-light)] flex-col fixed inset-0 z-(--z-player-sheet) flex w-full overflow-y-auto overscroll-contain custom-scrollbar pt-[env(safe-area-inset-top)] pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:static lg:z-auto lg:flex lg:visible lg:opacity-100 lg:pointer-events-auto lg:w-[400px] xl:w-[420px] 2xl:w-[440px] lg:border-l-2 lg:border-[var(--color-muted)] lg:overflow-visible lg:pt-0 lg:pb-0 ${
          !isInteractiveSheet ? 'pointer-events-none' : ''
        } ${
          !isMobileOpen && displayPhase === 'closed'
            ? 'invisible opacity-0 pointer-events-none'
            : 'visible'
        }`}
      >
        <div className="mw-np-column flex flex-col pt-1.5 px-3.5 pb-1 sm:p-5 relative shrink-0">
          {/* Grab Handle + Header (Section 0) */}
          <m.div
            initial={false}
            animate={sectionMotion(0).animate}
            transition={sectionMotion(0).transition}
            onPointerDown={handleDragPointerDown}
            className="touch-none select-none lg:touch-auto"
          >
            <div className="lg:hidden flex justify-center pb-1.5" aria-hidden="true">
              <div className="w-10 h-1 rounded-full bg-[var(--color-muted)]" />
            </div>
            <div data-testid="np-top-bar" className="flex items-center justify-between mb-2 lg:mb-3 gap-1.5 sm:gap-2">
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
                {onMobileClose && (
                  <button
                    type="button"
                    onClick={() => {
                      haptic('tap');
                      onMobileClose();
                    }}
                    className="lg:hidden mw-btn w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-white border border-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)] shadow-2xs shrink-0"
                    aria-label="Minimize Now Playing"
                    title="Minimize Now Playing"
                  >
                    <ChevronDownIcon size={18} />
                  </button>
                )}
                <span className="font-pixel text-[var(--color-dark)] text-meta sm:text-body font-bold truncate">Now Playing</span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {!isFree && <VolumeButton />}
                {/* Desktop only: on phones Lyrics is in the bottom row, in reach of the thumb (PR-11). */}
                {currentTrack && !isMobile && (
                  <button
                    onClick={onToggleLyrics}
                    className={`font-pixel text-caption sm:text-meta min-h-[38px] sm:min-h-[32px] min-w-[38px] sm:min-w-[32px] px-2.5 sm:px-3.5 py-1 rounded-full flex items-center justify-center gap-1 transition-all duration-150 ease-in-out shadow-xs font-bold active:scale-95 border ${
                      showLyrics
                        ? 'bg-[var(--color-vibrant)] text-[var(--on-vibrant)] border-[var(--color-vibrant)]'
                        : 'text-[var(--color-dark)] hover:text-[var(--on-vibrant)] bg-white hover:bg-[var(--color-vibrant)] border-[var(--color-muted)]'
                    }`}
                    title="Toggle Lyrics"
                    aria-label="Toggle Lyrics"
                  >
                    <IconSwap isSecond={showLyrics} first={<QuoteIcon size={12} />} second={<ChevronDownIcon size={12} />} /> Lyrics
                  </button>
                )}
                <button
                  onClick={() => onExpandQueue('queue')}
                  className="font-pixel text-caption sm:text-meta min-h-[44px] lg:min-h-[32px] min-w-[44px] lg:min-w-[32px] px-3 sm:px-3.5 py-1 rounded-full flex items-center justify-center gap-1.5 transition-all duration-150 ease-in-out shadow-xs font-bold active:scale-95 border border-[var(--color-muted)] bg-white hover:bg-[var(--color-vibrant)] text-[var(--color-dark)] hover:text-[var(--on-vibrant)]"
                  title="Open Queue"
                  aria-label="Open Queue"
                >
                  <MusicNoteIcon size={12} />
                  <span>Queue</span>
                </button>
              </div>
            </div>
          </m.div>

          {currentTrack ? (
            <div className="mw-np-track flex flex-col">
              {/* Art, Vinyl & Frequencies (morph target stays stationary) */}
              <div className="mw-np-stage relative w-full aspect-square rounded-3xl">
                {/* The box is a paper sticker taped to the page, like the strip of controls. Decoration only. */}
                <span aria-hidden="true" className="mw-deck-tape mw-np-stage-tape absolute rounded-[2px]" />
                <div className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-[19px]">
                {/* Sound Waves behind record */}
                <SoundWaves
                  currentTrack={currentTrack}
                  isPaused={isPaused}
                  likeTrigger={likeTrigger}
                  isPanelInactive={isPanelInactive}
                  isCovered={isCovered}
                />
                {/* Record: always square, also when the box is lower than it is wide (short phones) */}
                <div className="mw-np-turntable">
                  <VinylRecord
                    currentTrack={currentTrack}
                    isPaused={isPaused}
                    onAddMemory={onAddMemory}
                    likeTrigger={likeTrigger}
                    isPanelInactive={isPanelInactive}
                    isCovered={isCovered}
                    morphTargetRef={recordTargetRef}
                  />
                </div>
                </div>
              </div>

              {/* Current lyric line (PR-30) and Track Info (Section 1) */}
              <div className="mw-np-words">
                <m.div
                  initial={false}
                  animate={sectionMotion(1).animate}
                  transition={sectionMotion(1).transition}
                >
                  <NowPlayingLyricLine
                    trackId={currentTrack.id}
                    trackName={currentTrack.name}
                    artistName={currentTrack.artists?.[0]?.name}
                    durationMs={currentTrack.duration_ms}
                    getPositionMs={getPositionMs}
                    isPaused={isPaused}
                    isActive={!isPanelInactive && !isPanelAriaHidden}
                    reducedMotion={prefersReducedMotion}
                    onOpenLyrics={openLyrics}
                  />
                </m.div>
                <m.div
                  initial={false}
                  animate={sectionMotion(1).animate}
                  transition={sectionMotion(1).transition}
                  className="mw-np-song flex items-start justify-between mb-2"
                >
                  <SongSwap songKey={currentTrack.id} className="overflow-hidden flex-1 min-w-0">
                    <h3
                      className="font-pixel text-title font-bold text-[var(--color-dark)] line-clamp-2"
                      title={currentTrack.name}
                    >
                      {currentTrack.name}
                    </h3>
                    <p
                      className="font-pixel text-body text-[var(--color-dark)] font-medium truncate"
                      title={
                        currentTrack.artists
                          ? currentTrack.artists.map((a: { name: string }) => a.name).join(', ')
                          : 'Unknown Artist'
                      }
                    >
                      {currentTrack.artists
                        ? currentTrack.artists.map((a: { name: string }) => a.name).join(', ')
                        : 'Unknown Artist'}
                    </p>
                  </SongSwap>
                  <div className="flex gap-1.5 sm:gap-2 shrink-0 ml-2 items-center">
                    <SongLikeButton
                      trackId={currentTrack.id}
                      isSaved={isSaved}
                      onToggle={handleToggleLike}
                      disableSnoopyPop
                      className="w-11 h-11 min-w-[44px] min-h-[44px] lg:w-8 lg:h-8 lg:min-w-[32px] lg:min-h-[32px]"
                    />

                    <TrackActionsMenu
                      track={currentTrack}
                      onAddToQueue={handleAddToQueue}
                      onAddToPlaylist={onAddToPlaylist}
                      onAddMemory={onAddMemory}
                      onOpenArtist={onOpenArtist}
                      onOpenAlbum={onOpenAlbum}
                      onOpenSleepTimer={openSleepTimer}
                      buttonClassName="w-11 h-11 min-w-[44px] min-h-[44px] lg:w-8 lg:h-8 lg:min-w-[32px] lg:min-h-[32px] flex items-center justify-center text-title text-[var(--color-dark)] hover:text-[var(--color-vibrant)] pb-1 font-bold transition-transform hover:scale-110 active:scale-95"
                    />
                  </div>
                </m.div>
              </div>

              {/* Progress Bar (Section 2) */}
              {!isFree && (
                <m.div
                  initial={false}
                  animate={sectionMotion(2).animate}
                  transition={sectionMotion(2).transition}
                >
                  <ProgressBar
                    ref={progressBarRef}
                    getPositionMs={getPositionMs}
                    onSeek={onSeek}
                    onDragSeek={onDragSeek}
                    isActive={!isPanelInactive && !isCovered}
                    scenery={ROAD}
                  />
                </m.div>
              )}

              {/* Controls (Section 3) */}
              <m.div
                initial={false}
                animate={sectionMotion(3).animate}
                transition={sectionMotion(3).transition}
              >
                <PlaybackControls
                  token={token}
                  togglePlay={togglePlay}
                  prevTrack={prevTrack}
                  nextTrack={nextTrack}
                  toggleShuffle={toggleShuffle}
                  toggleRepeat={toggleRepeat}
                  isPanelInactive={isPanelInactive}
                />
              </m.div>

              {/* Bottom row, phones only (Section 4): Lyrics on the left, the next song, Snoopy's menu on the right (PR-11) */}
              {isMobile && (
                <m.div
                  initial={false}
                  animate={sectionMotion(4).animate}
                  transition={sectionMotion(4).transition}
                  data-testid="np-bottom-row"
                  className="mw-np-bottom-row flex items-center justify-between gap-2.5 mt-2.5"
                >
                  <button
                    type="button"
                    onClick={onToggleLyrics}
                    aria-label="Toggle Lyrics"
                    title="Lyrics"
                    className="mw-np-tile mw-np-lyrics-tile mw-deck mw-btn shrink-0 flex-col justify-center font-pixel text-caption font-bold text-[var(--color-dark)]"
                  >
                    <QuoteIcon size={16} className="text-[var(--color-vibrant)]" /> Lyrics
                  </button>
                  {/* Without Premium there is no next button either: Spotify plays the song in its own app. */}
                  {!isFree && (
                    <NextSongTicket onPlayNext={nextTrack} isActive={!isPanelInactive && !isPanelAriaHidden} />
                  )}
                  <SnoopyMenu
                    onChoose={onExpandQueue}
                    reducedMotion={prefersReducedMotion}
                    disabled={isPanelInactive || isPanelAriaHidden}
                  />
                </m.div>
              )}
            </div>
          ) : (
            <div className="flex flex-col mb-4">
              <div className="relative w-full max-w-[280px] sm:max-w-[320px] lg:max-w-none mx-auto aspect-square mb-4 flex items-center justify-center">
                <div
                  className="absolute right-4 top-1/2 -translate-y-1/2 w-4/5 h-4/5 bg-[#1F2937] rounded-full border-[6px] border-[#374151] flex items-center justify-center shadow-lg"
                  style={{ right: '-10%' }}
                >
                  <div className="w-1/3 h-1/3 bg-[var(--color-light)] rounded-full border-2 border-[#111827] flex items-center justify-center">
                    <div className="w-3 h-3 bg-white rounded-full"></div>
                  </div>
                </div>
                <div className="w-4/5 h-4/5 bg-[var(--color-light)] rounded-2xl shadow-[0_8px_24px_var(--color-muted)] relative z-10 border-2 border-[var(--color-muted)] flex items-center justify-center">
                  <MusicNoteIcon size={44} className="text-[var(--color-vibrant)]" />
                </div>
              </div>
              <m.div
                initial={false}
                animate={sectionMotion(1).animate}
                transition={sectionMotion(1).transition}
                className="flex items-start justify-between mb-2"
              >
                <div className="flex flex-col flex-1">
                  <h3 className="font-pixel text-title font-bold text-[var(--color-dark)]">No track loaded</h3>
                  <p className="font-pixel text-caption text-[var(--color-dark)] font-medium">
                    Select a playlist to begin playback
                  </p>
                </div>
                <div className="flex gap-2 shrink-0 ml-2">
                  <LikeButton
                    isSaved={false}
                    disabled
                    disableSnoopyPop
                    className="w-8 h-8 min-w-[32px] min-h-[32px]"
                  />

                  <button
                    disabled
                    className="w-8 h-8 min-w-[32px] min-h-[32px] flex items-center justify-center text-title text-[var(--color-dark)] pb-1 font-bold opacity-40 cursor-not-allowed"
                    aria-label="Track options"
                    title="No track loaded"
                  >
                    ...
                  </button>
                </div>
              </m.div>
              {!isFree && (
                <m.div
                  initial={false}
                  animate={sectionMotion(2).animate}
                  transition={sectionMotion(2).transition}
                  className="w-full flex flex-col gap-1 mt-2"
                >
                  <div className="w-full h-2.5 bg-[var(--color-muted)] rounded-full"></div>
                  <div className="flex justify-between w-full">
                    <span className="font-pixel text-caption text-[var(--color-dark)] font-bold tabular-nums">0:00</span>
                    <span className="font-pixel text-caption text-[var(--color-dark)] font-bold tabular-nums">0:00</span>
                  </div>
                </m.div>
              )}
              <m.div
                initial={false}
                animate={sectionMotion(3).animate}
                transition={sectionMotion(3).transition}
                className="flex items-center justify-between mt-4 px-2"
              >
                <button className="w-8 h-8 min-w-[32px] min-h-[32px] flex items-center justify-center text-[var(--color-dark)]" aria-label="Shuffle disabled">
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z" />
                  </svg>
                </button>
                <button className="w-8 h-8 min-w-[32px] min-h-[32px] flex items-center justify-center text-[var(--color-dark)]" aria-label="Previous disabled">
                  <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                    <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
                  </svg>
                </button>
                <button
                  className="w-12 h-12 min-w-[48px] min-h-[48px] bg-[var(--color-light)] rounded-full flex items-center justify-center text-white/80"
                  aria-label="Play disabled"
                >
                  <svg className="w-6 h-6 fill-current ml-1" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </button>
                <button className="w-8 h-8 min-w-[32px] min-h-[32px] flex items-center justify-center text-[var(--color-dark)]" aria-label="Next disabled">
                  <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                    <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
                  </svg>
                </button>
                <button className="w-8 h-8 min-w-[32px] min-h-[32px] flex items-center justify-center text-[var(--color-dark)]" aria-label="Repeat disabled">
                  <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                    <path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z" />
                  </svg>
                </button>
              </m.div>
            </div>
          )}
        </div>

        {/* Queue Panel: the desktop side panel only. On phones the Queue opens from the top bar and from Snoopy's menu (PR-11). */}
        {!isMobile && (
          <div className="flex flex-col flex-1 min-h-0">
            <QueuePanel
              onExpand={onExpandQueue}
              playQueueItem={playQueueItem}
              playTrack={playTrack}
              playContextTrack={playContextTrack}
              handleAddToQueue={handleAddToQueue}
              token={token}
            />
          </div>
        )}
      </m.div>

      {isMobile &&
        currentTrack &&
        typeof document !== 'undefined' &&
        createPortal(
          <m.div
            ref={clonePortalRef}
            data-testid="cover-morph-clone"
            aria-hidden="true"
            className="fixed top-0 left-0 pointer-events-none z-[calc(var(--z-player-sheet)+1)] overflow-hidden shadow-[0_8px_24px_rgba(255,105,180,0.4)] border-2 border-white"
            style={{
              visibility: 'hidden',
              borderRadius: '27%',
              x: cloneX,
              y: cloneY,
              scale: cloneScale,
              opacity: cloneOpacity,
              transformOrigin: 'center center',
              willChange: 'transform, opacity',
            }}
          >
            <img
              src={getTrackArtUrl(currentTrack)}
              alt=""
              className="w-full h-full object-cover"
            />
          </m.div>,
          document.body
        )}
    </>
  );
});

NowPlayingPanel.displayName = 'NowPlayingPanel';
