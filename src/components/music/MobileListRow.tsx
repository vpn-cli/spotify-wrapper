"use client";

import React, { useRef, useState } from "react";
import { MusicNoteIcon, PersonIcon, PlusIcon, QueueIcon } from "./icons";
import { MorphArtwork } from "./motion/MorphArtwork";
import { makeMorphId, morphStore, type MorphKind } from "@/lib/motion/morphStore";
import { haptic } from "@/lib/haptics";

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
  const [swipeX, setSwipeX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const swipeStateRef = useRef<{
    startX: number;
    startY: number;
    rowWidth: number;
    locked: 'none' | 'horizontal' | 'vertical';
    thresholdHit: boolean;
  } | null>(null);

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  };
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
      data-testid="mobile-list-row"
      data-base-ui-swipe-ignore={onAddToQueue ? "" : undefined}
      onContextMenu={(e) => {
        if (onLongPress) e.preventDefault();
      }}
      onTouchStart={(e) => {
        if (!onAddToQueue || e.touches.length !== 1) return;
        const touch = e.touches[0];
        const vw = typeof window !== "undefined" ? window.innerWidth : 390;
        if (touch.clientX < 24 || touch.clientX > vw - 24) return;
        swipeStateRef.current = {
          startX: touch.clientX,
          startY: touch.clientY,
          rowWidth: e.currentTarget.getBoundingClientRect().width || 360,
          locked: "none",
          thresholdHit: false,
        };
      }}
      onTouchMove={(e) => {
        const st = swipeStateRef.current;
        if (!st || e.touches.length !== 1) return;
        const touch = e.touches[0];
        const dx = touch.clientX - st.startX;
        const dy = touch.clientY - st.startY;
        if (st.locked === "none") {
          if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
            st.locked = "vertical";
            return;
          }
          if (dx > 10 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            st.locked = "horizontal";
            clearLongPress();
            setIsSwiping(true);
          } else if (dx < -10 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            st.locked = "vertical";
            return;
          } else {
            return;
          }
        }
        if (st.locked === "horizontal") {
          const clamped = Math.max(0, Math.min(dx, st.rowWidth * 0.55));
          const threshold = Math.max(84, st.rowWidth / 3);
          if (!st.thresholdHit && clamped >= threshold) {
            st.thresholdHit = true;
            haptic();
          }
          setSwipeX(clamped);
        }
      }}
      onTouchEnd={() => {
        const st = swipeStateRef.current;
        swipeStateRef.current = null;
        if (st?.locked === "horizontal" && st.thresholdHit) {
          onAddToQueue?.();
        }
        setIsSwiping(false);
        setSwipeX(0);
      }}
      onTouchCancel={() => {
        swipeStateRef.current = null;
        setIsSwiping(false);
        setSwipeX(0);
      }}
      className={`group relative w-full h-[68px] min-h-[64px] max-h-[72px] overflow-hidden rounded-[var(--radius-thumb)] select-none [-webkit-touch-callout:none] ${className}`}
    >
      {swipeX > 8 && (
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-0 flex items-center pl-4 text-[var(--color-vibrant)] pointer-events-none"
        >
          <QueueIcon size={20} />
        </div>
      )}
      <div
        style={{
          transform: swipeX > 0 ? `translate3d(${swipeX}px, 0, 0)` : undefined,
          transition: isSwiping ? "none" : "transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1)",
        }}
        className="w-full h-full flex items-center gap-1.5 px-0 bg-transparent border-0 mw-row text-left shrink-0 motion-reduce:!transition-none"
      >
      {onClick ? (
        <button
          type="button"
          onPointerDown={(e) => {
            if (morphId && morphKind && morphEntityId) {
              morphStore.setActive(morphId, morphKind, morphEntityId);
            }
            onPointerDown?.(e);
            if (onLongPress) {
              longPressTriggeredRef.current = false;
              longPressOriginRef.current = { x: e.clientX, y: e.clientY };
              longPressTimerRef.current = setTimeout(() => {
                longPressTimerRef.current = null;
                longPressTriggeredRef.current = true;
                haptic();
                onLongPress();
              }, 500);
            }
          }}
          onPointerMove={(e) => {
            if (longPressOriginRef.current && longPressTimerRef.current) {
              const dx = e.clientX - longPressOriginRef.current.x;
              const dy = e.clientY - longPressOriginRef.current.y;
              if (Math.hypot(dx, dy) > 8) {
                clearLongPress();
              }
            }
          }}
          onPointerUp={clearLongPress}
          onPointerCancel={clearLongPress}
          onKeyDown={(e) => {
            if (onLongPress && (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10"))) {
              e.preventDefault();
              onLongPress();
            }
          }}
          onClick={(e) => {
            if (longPressTriggeredRef.current) {
              longPressTriggeredRef.current = false;
              e.preventDefault();
              return;
            }
            onClick(e);
          }}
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
              <QueueIcon size={20} />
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
              <PlusIcon size={20} />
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
