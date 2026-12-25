"use client";

import React, { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeftIcon, MusicNoteIcon, PersonIcon, PlayIcon, ShuffleIcon, StarIcon } from './icons';
import { MorphArtwork } from './motion/MorphArtwork';
import { CushionCover } from './CushionShape';
import { DetailStickyBar } from './DetailStickyBar';
import { useButtonTapRecovery } from '@/lib/motion/tapRecovery';
import type { MorphKind } from '@/lib/motion/morphStore';
import { useReplay } from './pageMotion';

export interface MobileDetailHeaderProps {
  backLabel: string;
  backAriaLabel?: string;
  onBack: () => void;
  morphKind: MorphKind;
  morphEntityId: string;
  coverUrl?: string | null;
  coverSlot?: React.ReactNode;
  /** The whole cover, with its own frame and its own morph target. It replaces the cushion. */
  framedCover?: React.ReactNode;
  isRoundCover?: boolean;
  title: string;
  subtitle?: string;
  metaLine?: string;
  description?: string;
  onPlay?: () => void;
  playDisabled?: boolean;
  playAriaLabel?: string;
  onShuffle?: () => void;
  shuffleDisabled?: boolean;
  isSaved?: boolean;
  onToggleSave?: () => void;
  onMore?: () => void;
  moreAriaLabel?: string;
  onMorePointerDown?: () => void;
}

/** PR-28: a round palette surface of 40px inside a 44px touch area. The icon takes the button's color. */
const FLOATING_BUTTON_CLASS =
  'absolute top-0 w-11 h-11 min-w-[44px] min-h-[44px] rounded-full text-[var(--color-dark)] cursor-pointer flex items-center justify-center scale-100 active:scale-95 transition-transform motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)]';
const FLOATING_SURFACE_CLASS =
  'mw-paper-btn w-10 h-10 rounded-full flex items-center justify-center';

export function MobileDetailHeader({
  backLabel,
  backAriaLabel,
  onBack,
  morphKind,
  morphEntityId,
  coverUrl,
  coverSlot,
  framedCover,
  isRoundCover = false,
  title,
  subtitle,
  metaLine,
  description,
  onPlay,
  playDisabled = false,
  playAriaLabel = 'Play',
  onShuffle,
  shuffleDisabled = false,
  isSaved = false,
  onToggleSave,
  onMore,
  moreAriaLabel = 'More options',
  onMorePointerDown,
}: MobileDetailHeaderProps) {
  const { buttonRef: backButtonRef, handleClick: handleBackClick } = useButtonTapRecovery(() => onBack());
  const [presses, setPresses] = useState(0);
  const starRun = useReplay(presses);
  const [descExpanded, setDescExpanded] = useState(false);
  const [descOverflows, setDescOverflows] = useState(false);
  const descRef = useRef<HTMLParagraphElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  // "more" shows only when the 2-line clamp actually hides text.
  useLayoutEffect(() => {
    const el = descRef.current;
    if (!el || descExpanded) return;
    setDescOverflows(el.scrollHeight > el.clientHeight + 1);
  }, [description, descExpanded]);

  const coverShapeClass = isRoundCover ? 'rounded-full' : 'rounded-[var(--radius-card)]';
  const coverContent = coverSlot ? (
    coverSlot
  ) : coverUrl ? (
    // width/height: the intrinsic size, so the layout does not move while it loads.
    <img src={coverUrl} alt={title} width={160} height={160} className="w-full h-full object-cover" />
  ) : (
    <div className="w-full h-full bg-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)]">
      {isRoundCover ? <PersonIcon size={48} /> : <MusicNoteIcon size={48} />}
    </div>
  );

  return (
    <div data-testid="detail-header" className="relative flex flex-col shrink-0 px-0 pb-[var(--mobile-detail-actions-gap)]">
      {/* PR-28: Back floats at the top-left, beside the cover. There is no "Back to ..." row; the
          button keeps that name for screen readers. */}
      <button
        ref={backButtonRef}
        type="button"
        data-testid="detail-back"
        onClick={handleBackClick}
        className={`${FLOATING_BUTTON_CLASS} left-0`}
        aria-label={backAriaLabel ?? backLabel}
      >
        <span className={FLOATING_SURFACE_CLASS}>
          <ChevronLeftIcon size={20} />
        </span>
      </button>

      {/* Centered cover (--mobile-detail-cover: ~42% of the width, at most 160px, smaller on short screens). Artists stay round; everything else gets the PR-24 cushion,
          with its shadow as a drop-shadow on this wrapper so it follows the shape. */}
      <div className="flex flex-col items-center">
        <div
          data-testid="detail-cover"
          className={
            isRoundCover
              ? `w-[var(--mobile-detail-cover)] aspect-square ${coverShapeClass} overflow-hidden shadow-lg shrink-0 border border-[var(--color-muted)]`
              : `w-[var(--mobile-detail-cover)] aspect-square min-h-0 shrink-0 ${framedCover ? '' : 'mw-cushion-shadow'}`
          }
        >
          {framedCover ?? <MorphArtwork
            kind={morphKind}
            entityId={morphEntityId}
            isTarget
            className={isRoundCover ? `w-full h-full ${coverShapeClass} overflow-hidden` : 'w-full h-full'}
          >
            {isRoundCover ? (
              coverContent
            ) : (
              <CushionCover>{coverContent}</CushionCover>
            )}
          </MorphArtwork>}
        </div>

        {/* Title (22px bold, up to 2 lines) */}
        <h1
          ref={titleRef}
          className="mt-3 w-full text-center font-pixel text-[length:var(--text-mobile-xl)] font-bold text-[var(--color-dark)] line-clamp-2 text-balance leading-[1.2]"
          title={title}
        >
          {title}
        </h1>

        {/* Meta line (PR-26), 14px, no dots: the owner or artist (500, primary color), a 12px space,
            then the numbers (400, secondary color, commas between them). */}
        {(subtitle || metaLine) && (
          <div data-testid="detail-meta" className="mt-1 w-full text-center font-pixel text-[length:var(--text-mobile-sm)] font-normal leading-snug text-[var(--color-text-muted)] truncate">
            {subtitle && (
              <span data-testid="detail-meta-name" className="font-medium text-[var(--color-dark)]">
                {subtitle}
              </span>
            )}
            {subtitle && metaLine && <span className="sr-only">, </span>}
            {metaLine && (
              <span data-testid="detail-meta-numbers" className={`font-normal${subtitle ? ' ml-3' : ''}`}>
                {metaLine}
              </span>
            )}
          </div>
        )}

        {/* Description (14px, 400, at most 2 lines with "more") */}
        {description && (
          <div data-testid="detail-description" className="mt-1 w-full text-center">
            <p
              ref={descRef}
              className={`font-pixel text-[length:var(--text-mobile-sm)] font-normal text-[var(--color-text-muted)] leading-snug ${
                descExpanded ? '' : 'line-clamp-2'
              }`}
            >
              {description}
            </p>
            {(descOverflows || descExpanded) && (
              <button
                type="button"
                onClick={() => setDescExpanded((v) => !v)}
                aria-expanded={descExpanded}
                className="font-pixel text-[length:var(--text-mobile-sm)] font-semibold text-[var(--color-vibrant)] relative min-h-[44px] -my-2.5 mx-auto px-2 flex items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)]"
              >
                {descExpanded ? 'less' : 'more'}
              </button>
            )}
          </div>
        )}

        {/* Action row: secondary actions left, Shuffle + Play right */}
        <div className="w-full flex items-center justify-between gap-3 mt-3">
          <div className="flex items-center gap-2">
            {onToggleSave && (
              <button
                type="button"
                data-haptic={isSaved ? 'select' : 'success'}
                onClick={() => {
                  setPresses((n) => n + 1);
                  onToggleSave();
                }}
                aria-label={isSaved ? 'Remove from library' : 'Save to library'}
                aria-pressed={!!isSaved}
                className={`w-11 h-11 min-w-[44px] min-h-[44px] mw-paper-btn rounded-full flex items-center justify-center scale-100 active:scale-95 transition-transform motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)] focus-visible:ring-offset-2 ${
                  isSaved ? 'text-[var(--color-vibrant)]' : 'text-[var(--color-dark)]'
                }`}
              >
                <span className={`inline-flex ${starRun && `pg-pop-${starRun}`}`}>
                  <StarIcon size={20} filled={!!isSaved} />
                </span>
              </button>
            )}
            {/* PR-28: More floats at the top-right of the header (the header is its positioned
                parent). It keeps its place in the tab order, before Shuffle and Play. */}
            {onMore && (
              <button
                type="button"
                data-testid="detail-more"
                onPointerDown={onMorePointerDown}
                onClick={onMore}
                aria-label={moreAriaLabel}
                className={`${FLOATING_BUTTON_CLASS} right-0`}
              >
                <span className={FLOATING_SURFACE_CLASS}>
                  <svg width={20} height={20} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <circle cx="12" cy="5" r="1.75" />
                    <circle cx="12" cy="12" r="1.75" />
                    <circle cx="12" cy="19" r="1.75" />
                  </svg>
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onShuffle && (
              <button
                type="button"
                data-haptic="tap"
                onClick={onShuffle}
                disabled={shuffleDisabled}
                aria-label="Shuffle"
                className="w-14 h-14 min-w-[56px] min-h-[56px] mw-paper-btn rounded-full text-[var(--color-dark)] flex items-center justify-center scale-100 active:scale-95 transition-transform motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)] focus-visible:ring-offset-2 disabled:opacity-50"
              >
                <ShuffleIcon size={22} />
              </button>
            )}
            {onPlay && (
              <button
                type="button"
                data-haptic="tap"
                onClick={onPlay}
                disabled={playDisabled}
                aria-label={playAriaLabel}
                className="w-14 h-14 min-w-[56px] min-h-[56px] mw-deck-play rounded-full bg-[var(--color-vibrant)] text-[var(--on-vibrant)] flex items-center justify-center scale-100 active:scale-95 transition-transform motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)] focus-visible:ring-offset-2 disabled:opacity-50"
              >
                <PlayIcon size={22} className="ml-0.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      <DetailStickyBar titleRef={titleRef} title={title} onBack={onBack} onPlay={onPlay} playDisabled={playDisabled} />
    </div>
  );
}
