"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeftIcon, PlayIcon } from './icons';
import { useButtonTapRecovery } from '@/lib/motion/tapRecovery';

/** The slot is in the app shell, over the top of the content column (SpotifyPlayerUI). */
export const DETAIL_STICKY_SLOT_ID = 'mw-detail-sticky-slot';

/** The bar is 52px high and scroll-padding-top is 56px: the same 4px of space in every browser. */
const FOCUS_GAP_PX = 4;

const subscribeToNothing = () => () => {};
const getSlot = () => document.getElementById(DETAIL_STICKY_SLOT_ID);
const getServerSlot = () => null;

export interface DetailStickyBarProps {
  /** The page title. The bar shows after this element leaves the top of the content column. */
  titleRef: React.RefObject<HTMLElement | null>;
  title: string;
  onBack: () => void;
  onPlay?: () => void;
  playDisabled?: boolean;
}

/**
 * PR-29: the compact bar of a detail page on phones: Back, the title on one line, and Play.
 * It lies over the content, so it moves nothing when it shows. An IntersectionObserver on the title
 * decides when it shows: no scroll listener and no layout read in a frame loop.
 * While hidden it is inert and not in the accessibility tree.
 * The names of its buttons differ from the page's own Back and Play, so each name finds one button.
 */
export function DetailStickyBar({ titleRef, title, onBack, onPlay, playDisabled = false }: DetailStickyBarProps) {
  const slot = useSyncExternalStore(subscribeToNothing, getSlot, getServerSlot);
  const [isShown, setIsShown] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const { buttonRef: backButtonRef, handleClick: handleBackClick } = useButtonTapRecovery(() => onBack());

  useEffect(() => {
    const titleEl = titleRef.current;
    if (!titleEl || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        const box = entry.boundingClientRect;
        const rootTop = entry.rootBounds?.top ?? 0;
        // Shown only when the title is above the visible part of the column. A title that has no
        // box (its page is not laid out) does not count.
        setIsShown(!entry.isIntersecting && box.height > 0 && box.bottom <= rootTop + 1);
      },
      { root: titleEl.closest('.mw-content-column'), threshold: 0 },
    );
    observer.observe(titleEl);
    return () => observer.disconnect();
  }, [titleRef]);

  // Chromium keeps a focused row clear of the bar with scroll-padding-top (globals.css). WebKit does
  // not scroll a row that is only partly out of view, so the bar would cover it: move it here.
  // Keyboard focus only: a tap must not move the page under the finger.
  useEffect(() => {
    const column = titleRef.current?.closest<HTMLElement>('.mw-content-column');
    if (!isShown || !column) return;
    const keepClearOfBar = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      const bar = barRef.current;
      if (!bar || !target.matches(':focus-visible')) return;
      const hiddenBy = bar.getBoundingClientRect().bottom + FOCUS_GAP_PX - target.getBoundingClientRect().top;
      if (hiddenBy > 0) column.scrollTop -= hiddenBy;
    };
    column.addEventListener('focusin', keepClearOfBar);
    return () => column.removeEventListener('focusin', keepClearOfBar);
  }, [isShown, titleRef]);

  if (!slot) return null;

  return createPortal(
    <div
      ref={barRef}
      data-testid="detail-sticky-bar"
      data-shown={isShown ? 'true' : 'false'}
      inert={isShown ? undefined : true}
      aria-hidden={isShown ? undefined : true}
      className="mw-detail-sticky-bar absolute inset-x-0 top-0 h-[52px] px-3 flex items-center gap-1 bg-[var(--color-light)] border-b-2 border-[var(--color-muted)]"
    >
      <button
        ref={backButtonRef}
        type="button"
        onClick={handleBackClick}
        aria-label="Back"
        className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 rounded-full text-[var(--color-dark)] flex items-center justify-center scale-100 active:scale-95 transition-transform motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)]"
      >
        <ChevronLeftIcon size={22} />
      </button>
      <div
        data-testid="detail-sticky-title"
        className="min-w-0 flex-1 truncate font-pixel text-[length:var(--text-mobile-base)] font-semibold text-[var(--color-dark)]"
      >
        {title}
      </div>
      {onPlay && (
        <button
          type="button"
          onClick={onPlay}
          disabled={playDisabled}
          aria-label={`Play ${title}`}
          className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 rounded-full flex items-center justify-center scale-100 active:scale-95 transition-transform motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)] disabled:opacity-50"
        >
          <span className="mw-deck-play w-10 h-10 rounded-full bg-[var(--color-vibrant)] text-[var(--on-vibrant)] flex items-center justify-center">
            <PlayIcon size={18} className="ml-0.5" />
          </span>
        </button>
      )}
    </div>,
    slot,
  );
}
