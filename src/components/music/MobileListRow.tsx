"use client";

import React, { useCallback, useRef, useState } from "react";
import { CheckIcon, MusicNoteIcon, PersonIcon } from "./icons";
import { MorphArtwork } from "./motion/MorphArtwork";
import { makeMorphId, morphStore, type MorphKind } from "@/lib/motion/morphStore";
import { registerRowGestures } from "@/lib/motion/useDelegatedRowGestures";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";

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
  /** A song row's URI: when it is the song playing now, its cover shows a tint with small bars. */
  trackUri?: string;
  onClick?: (e?: React.MouseEvent<HTMLButtonElement>) => void;
  onPointerDown?: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onMoreClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  moreAriaLabel?: string;
  onAddToQueue?: () => void;
  /** Up Next rows: the song is in the queue already, so a Remove (×) icon takes the place of Add to queue. */
  onRemoveFromQueue?: () => void;
  onAddToPlaylist?: () => void;
  onLongPress?: () => void;
  trailingAction?: React.ReactNode;
  fallbackIcon?: React.ReactNode;
  hideCover?: boolean;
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
  trackUri,
  onClick,
  onPointerDown,
  onMoreClick,
  moreAriaLabel,
  onAddToQueue,
  onRemoveFromQueue,
  onAddToPlaylist,
  onLongPress,
  trailingAction,
  fallbackIcon,
  hideCover = false,
  className = "",
}: MobileListRowProps) {
  const [imgError, setImgError] = useState(false);
  // One string per row, so a row re-renders only when its own song starts, stops or pauses.
  const playState = useSpotifyPlayerStore((s): "none" | "playing" | "paused" => {
    const current = s.currentTrack;
    if (!trackUri || !current || (current.uri !== trackUri && current.linked_from?.uri !== trackUri)) return "none";
    return s.isPaused ? "paused" : "playing";
  });
  // Add to queue: a tick shows for 1.2s, then the queue icon comes back ("idle" means it never ran,
  // so a fresh row's icon doesn't animate in). The add itself is optimistic, with an Undo toast.
  const [queueMark, setQueueMark] = useState<"idle" | "tick" | "back">("idle");
  const queueMarkTimer = useRef<number | null>(null);
  const handleAddToQueue = useCallback(() => {
    onAddToQueue?.();
    setQueueMark("tick");
    if (queueMarkTimer.current !== null) window.clearTimeout(queueMarkTimer.current);
    queueMarkTimer.current = window.setTimeout(() => setQueueMark("back"), 1200);
  }, [onAddToQueue]);
  const rowRef = useCallback(
    (el: HTMLDivElement | null) => {
      registerRowGestures(el, el ? { onAddToQueue: onAddToQueue ? handleAddToQueue : undefined, onLongPress } : null);
    },
    [onAddToQueue, handleAddToQueue, onLongPress]
  );
  const showFallback = !imageUrl || imgError;
  const isCircle = imageShape === "circle";
  const shapeClass = isCircle ? "rounded-full" : "rounded-[var(--radius-thumb)]";
  const morphId =
    morphKind && morphEntityId
      ? makeMorphId(morphKind, morphEntityId, morphOrigin, morphIndex)
      : undefined;

  const artworkNode = hideCover ? null : imageSlot ? (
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

  const artwork =
    morphId && morphKind && morphEntityId ? (
      <MorphArtwork
        kind={morphKind}
        entityId={morphEntityId}
        morphId={morphId}
        className={`mw-row-cover ${shapeClass} shrink-0 overflow-hidden`}
      >
        {artworkNode}
      </MorphArtwork>
    ) : (
      artworkNode
    );

  const innerContent = (
    <>
      {artwork && trackUri ? (
        // Song rows keep this wrapper whether or not the song plays, so the cover never remounts.
        <span className={`mw-row-cover relative inline-flex shrink-0 ${shapeClass}`}>
          {artwork}
          {playState !== "none" && (
            <span
              aria-hidden="true"
              data-testid="row-playing"
              data-state={playState}
              className={`mw-row-eq absolute inset-0 ${shapeClass} bg-[var(--color-dark)]/45 flex items-center justify-center gap-[3px]`}
            >
              <span className="mw-row-eq-bar" />
              <span className="mw-row-eq-bar" />
              <span className="mw-row-eq-bar" />
            </span>
          )}
        </span>
      ) : (
        artwork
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
      className={`mw-row group relative w-full h-[var(--mobile-row-height)] overflow-x-clip rounded-[var(--radius-thumb)] select-none [-webkit-touch-callout:none] flex items-center gap-1.5 px-0 bg-transparent !border-0 text-left shrink-0 ${className}`}
    >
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
          aria-current={playState !== "none" ? "true" : undefined}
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

      {(onAddToQueue || onRemoveFromQueue || onAddToPlaylist) ? (
        <>
          {onRemoveFromQueue && (
            <button
              type="button"
              onClick={onRemoveFromQueue}
              aria-label="Remove from queue"
              title="Remove from queue"
              className="relative z-10 w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-full text-[var(--color-dark)] hover:bg-[var(--color-light)] active:bg-[var(--color-light)] transition-colors"
            >
              <svg width={20} height={20} aria-hidden="true">
                <use href="#mw-icon-close" />
              </svg>
            </button>
          )}
          {onAddToQueue && !onRemoveFromQueue && (
            <button
              type="button"
              onClick={handleAddToQueue}
              aria-label="Add to queue"
              title="Add to queue"
              className="relative z-10 w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-full text-[var(--color-dark)] hover:bg-[var(--color-light)] active:bg-[var(--color-light)] transition-colors"
            >
              {queueMark === "tick" ? (
                <span key="tick" data-testid="queue-tick" className="mw-queue-tick inline-flex">
                  <CheckIcon size={20} strokeWidth={3} />
                </span>
              ) : (
                <svg key="queue" width={20} height={20} aria-hidden="true" className={queueMark === "back" ? "mw-queue-icon-back" : undefined}>
                  <use href="#mw-icon-queue" />
                </svg>
              )}
            </button>
          )}
          {onAddToPlaylist && (
            <button
              type="button"
              onClick={onAddToPlaylist}
              aria-label="Add to playlist"
              title="Add to playlist"
              className="relative z-10 w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-full text-[var(--color-dark)] hover:bg-[var(--color-light)] active:bg-[var(--color-light)] transition-colors"
            >
              <svg width={20} height={20} aria-hidden="true">
                <use href="#mw-icon-plus" />
              </svg>
            </button>
          )}
        </>
      ) : onMoreClick ? (
        <button
          type="button"
          onClick={onMoreClick}
          aria-label={moreAriaLabel || `More actions for ${title}`}
          className="relative z-10 w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-full text-[var(--color-dark)] hover:bg-[var(--color-light)] active:bg-[var(--color-light)] transition-colors"
        >
          <svg width={20} height={20} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="12" r="1.75" />
            <circle cx="12" cy="12" r="1.75" />
            <circle cx="19" cy="12" r="1.75" />
          </svg>
        </button>
      ) : trailingAction ? (
        <div className="relative z-10 shrink-0 flex items-center justify-center">
          {trailingAction}
        </div>
      ) : null}
    </div>
  );
});

MobileListRow.displayName = "MobileListRow";
