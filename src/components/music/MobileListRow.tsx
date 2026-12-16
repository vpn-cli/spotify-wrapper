"use client";

import React, { useCallback, useState } from "react";
import { MusicNoteIcon, PersonIcon } from "./icons";
import { MorphArtwork } from "./motion/MorphArtwork";
import { makeMorphId, morphStore, type MorphKind } from "@/lib/motion/morphStore";
import { registerRowGestures } from "@/lib/motion/useDelegatedRowGestures";

export interface MobileListRowProps {
  title: string;
  subtitle?: React.ReactNode;
  imageUrl?: string | null;
  imageSlot?: React.ReactNode;
  imageShape?: "rounded" | "circle";
  morphKind?: MorphKind;
  morphEntityId?: string;
  morphOrigin?: string;
  morphIndex?: number;
  isActive?: boolean;
  onClick?: (e?: React.MouseEvent<HTMLButtonElement>) => void;
  onPointerDown?: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onMoreClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  moreAriaLabel?: string;
  onAddToQueue?: () => void;
  onAddToPlaylist?: () => void;
  onLongPress?: () => void;
  trailingAction?: React.ReactNode;
  fallbackIcon?: React.ReactNode;
  className?: string;
}

export const MobileListRow = React.memo(function MobileListRow({
  title,
  subtitle,
  imageUrl,
  imageSlot,
  imageShape = "rounded",
  morphKind,
  morphEntityId,
  morphOrigin = "row",
  morphIndex,
  isActive = false,
  onClick,
  onPointerDown,
  onMoreClick,
  moreAriaLabel,
  onAddToQueue,
  onAddToPlaylist,
  onLongPress,
  trailingAction,
  fallbackIcon,
  className = "",
}: MobileListRowProps) {
  const [imgError, setImgError] = useState(false);
  const rowRef = useCallback(
    (el: HTMLDivElement | null) => {
      registerRowGestures(el, el ? { onAddToQueue, onLongPress } : null);
    },
    [onAddToQueue, onLongPress]
  );
  const showFallback = !imageUrl || imgError;
  const isCircle = imageShape === "circle";
  const shapeClass = isCircle ? "rounded-full" : "rounded-[var(--radius-thumb)]";
  const morphId =
    morphKind && morphEntityId
      ? makeMorphId(morphKind, morphEntityId, morphOrigin, morphIndex)
      : undefined;

  const artworkNode = imageSlot ? (
    <div
      className={`w-[52px] h-[52px] ${shapeClass} overflow-hidden shrink-0 flex items-center justify-center`}
      aria-hidden="true"
    >
      {imageSlot}
    </div>
  ) : showFallback ? (
    <div
      className={`w-[52px] h-[52px] ${shapeClass} bg-[var(--color-muted)]/25 text-[var(--color-dark)] flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      {fallbackIcon ?? (isCircle ? <PersonIcon size={22} /> : <MusicNoteIcon size={22} />)}
    </div>
  ) : (
    <img
      src={imageUrl}
      alt=""
      width={52}
      height={52}
      loading="lazy"
      decoding="async"
      onError={() => setImgError(true)}
      className={`w-[52px] h-[52px] ${shapeClass} object-cover shrink-0`}
    />
  );

  const innerContent = (
    <>
      {morphId && morphKind && morphEntityId ? (
        <MorphArtwork
          kind={morphKind}
          entityId={morphEntityId}
          morphId={morphId}
          className={`${shapeClass} shrink-0 overflow-hidden`}
        >
          {artworkNode}
        </MorphArtwork>
      ) : (
        artworkNode
      )}

      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <div
          data-testid="row-title"
          className={`font-pixel text-[length:var(--text-mobile-base)] font-semibold truncate leading-snug ${
            isActive ? "text-[var(--color-vibrant)]" : "text-[var(--color-dark)]"
          }`}
          title={typeof title === "string" ? title : undefined}
        >
          {title}
        </div>
        {subtitle && (
          <div
            data-testid="row-subtitle"
            style={{ fontWeight: 400 }}
            className="font-pixel text-[length:var(--text-mobile-sm)] text-[var(--color-text-muted)] truncate mt-0.5 leading-tight"
            title={typeof subtitle === "string" ? subtitle : undefined}
          >
            {subtitle}
          </div>
        )}
      </div>
    </>
  );

  return (
    <div
      ref={rowRef}
      data-testid="mobile-list-row"
      data-base-ui-swipe-ignore={onAddToQueue ? "" : undefined}
      className={`mw-list-row-cv group relative w-full h-[68px] min-h-[64px] max-h-[72px] overflow-hidden rounded-[var(--radius-thumb)] select-none [-webkit-touch-callout:none] ${className}`}
    >
      {onAddToQueue && (
        <div
          aria-hidden="true"
          className="mw-row-swipe-icon absolute inset-y-0 left-0 flex items-center pl-4 text-[var(--color-vibrant)] pointer-events-none opacity-0 transition-opacity duration-100"
        >
          <svg width={20} height={20} aria-hidden="true">
            <use href="#mw-icon-queue" />
          </svg>
        </div>
      )}
      <div className="mw-row w-full h-full flex items-center gap-1.5 px-0 bg-transparent border-0 text-left shrink-0 transition-transform duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:!transition-none">
      {onClick ? (
        <button
          type="button"
          onPointerDown={(e) => {
            if (morphId && morphKind && morphEntityId) {
              morphStore.setActive(morphId, morphKind, morphEntityId);
            }
            onPointerDown?.(e);
          }}
          onClick={onClick}
          className="mw-row-main flex-1 flex items-center gap-2.5 text-left min-w-0 min-h-[44px] outline-none focus-visible:outline-none after:absolute after:inset-0 after:content-['']"
        >
          <span className="sr-only">Play </span>
          {innerContent}
        </button>
      ) : (
        <div className="flex-1 flex items-center gap-3 text-left min-w-0">
          {innerContent}
        </div>
      )}

      {(onAddToQueue || onAddToPlaylist) ? (
        <div className="relative z-10 shrink-0 flex items-center">
          {onAddToQueue && (
            <button
              type="button"
              onClick={onAddToQueue}
              aria-label="Add to queue"
              title="Add to queue"
              className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-full text-[var(--color-dark)] hover:bg-[var(--color-light)] active:bg-[var(--color-light)] transition-colors"
            >
              <svg width={20} height={20} aria-hidden="true">
                <use href="#mw-icon-queue" />
              </svg>
            </button>
          )}
          {onAddToPlaylist && (
            <button
              type="button"
              onClick={onAddToPlaylist}
              aria-label="Add to playlist"
              title="Add to playlist"
              className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-full text-[var(--color-dark)] hover:bg-[var(--color-light)] active:bg-[var(--color-light)] transition-colors"
            >
              <svg width={20} height={20} aria-hidden="true">
                <use href="#mw-icon-plus" />
              </svg>
            </button>
          )}
        </div>
      ) : onMoreClick ? (
        <button
          type="button"
          onClick={onMoreClick}
          aria-label={moreAriaLabel || `More actions for ${title}`}
          className="relative z-10 w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-full text-[var(--color-dark)] hover:bg-[var(--color-light)] active:bg-[var(--color-light)] transition-colors"
        >
          <span aria-hidden="true" className="text-lg leading-none tracking-widest font-bold">
            ⋯
          </span>
        </button>
      ) : trailingAction ? (
        <div className="relative z-10 shrink-0 flex items-center justify-center">
          {trailingAction}
        </div>
      ) : null}
      </div>
    </div>
  );
});

MobileListRow.displayName = "MobileListRow";
