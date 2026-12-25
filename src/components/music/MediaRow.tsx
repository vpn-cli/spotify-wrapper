"use client";

import React, { useState } from 'react';
import { formatTime } from './playback/playbackHelpers';
import { PersonIcon, MusicNoteIcon } from './icons';
import { MorphArtwork } from './motion/MorphArtwork';
import { makeMorphId, morphStore, type MorphKind } from '@/lib/motion/morphStore';
import { MobileListRow } from './MobileListRow';
import { RowPlayMark, useRowPlayState } from './RowPlayMark';
import { useIsBelowBreakpoint } from '@/hooks/useIsBelowBreakpoint';

export interface MediaRowProps {
  /** Main title of the media item (e.g. track name, artist name, playlist name) */
  title: string;
  /** Subtitle or secondary metadata (e.g. artist list, "Artist", playlist owner / track count) */
  subtitle?: React.ReactNode;
  /** URL for the media thumbnail/avatar image */
  imageUrl?: string | null;
  /** Custom image slot element (e.g. PlaylistCover). When given, replaces the built-in image and fallback while keeping size/shape wrappers consistent */
  imageSlot?: React.ReactNode;
  /** Shape of the image: 'circle' for artists, 'rounded' for tracks and playlists. Defaults to 'rounded' */
  imageShape?: 'rounded' | 'circle';
  /** Square size of the image in pixels. Defaults to 48px from the design spec (56px in Playlists tab) */
  imageSize?: number;
  /** Optional 1-based or 0-based rank number displayed on the left */
  rank?: number;
  /** Optional duration display: preformatted string ("3:45") or milliseconds */
  duration?: string | number;
  /** Trailing action buttons (e.g. play, add to queue, add to playlist) */
  actions?: React.ReactNode;
  /** Visibility mode for trailing action buttons. 'hover' hides until row hover; 'always' keeps them visible. Defaults to 'hover' */
  actionsVisibility?: 'hover' | 'always';
  /** Primary click handler for the whole row */
  onClick?: (e?: React.MouseEvent<HTMLButtonElement>) => void;
  /** Optional pointer-down handler (e.g. detail prefetch) */
  onPointerDown?: (e: React.PointerEvent<HTMLButtonElement>) => void;
  /** Optional shared-element morph config for artwork slot only */
  morphKind?: MorphKind;
  morphEntityId?: string;
  morphOrigin?: string;
  morphIndex?: number;
  /** Highlights the row as currently playing/active */
  isActive?: boolean;
  /** A song row's URI: its cover shows a play sign under the pointer, and the small bars while the song plays. */
  trackUri?: string;
  /** Custom fallback element/icon when image is missing or fails to load */
  fallbackIcon?: React.ReactNode;
  /** Additional CSS class names */
  className?: string;
}

export const MediaRow = React.memo(function MediaRow({
  title,
  subtitle,
  imageUrl,
  imageSlot,
  imageShape = 'rounded',
  imageSize = 48,
  rank,
  duration,
  actions,
  actionsVisibility = 'hover',
  onClick,
  onPointerDown,
  morphKind,
  morphEntityId,
  morphOrigin = 'row',
  morphIndex,
  isActive = false,
  trackUri,
  fallbackIcon,
  className = '',
}: MediaRowProps) {
  const isMobile = useIsBelowBreakpoint('lg');
  const [imgError, setImgError] = useState(false);
  const playState = useRowPlayState(trackUri);

  if (isMobile) {
    return (
      <MobileListRow
        title={title}
        subtitle={subtitle}
        imageUrl={imageUrl}
        imageSlot={imageSlot}
        imageShape={imageShape}
        morphKind={morphKind}
        morphEntityId={morphEntityId}
        morphOrigin={morphOrigin}
        morphIndex={morphIndex}
        isActive={isActive}
        trackUri={trackUri}
        onClick={onClick}
        onPointerDown={onPointerDown}
        trailingAction={actions}
        fallbackIcon={fallbackIcon}
        className={className}
      />
    );
  }
  const showFallback = !imageUrl || imgError;
  const isCircle = imageShape === 'circle';
  const shapeClass = isCircle ? 'rounded-full' : 'rounded-xl';
  const morphId =
    morphKind && morphEntityId
      ? makeMorphId(morphKind, morphEntityId, morphOrigin, morphIndex)
      : undefined;

  const formattedDuration =
    duration !== undefined
      ? typeof duration === 'number'
        ? formatTime(duration)
        : duration
      : undefined;

  // .mw-row-cover: the box that a list with sticker covers draws as a sticker (globals.css).
  const coverClass = morphId || trackUri ? '' : 'mw-row-cover';
  const artworkNode = imageSlot ? (
    <div
      style={{ width: `${imageSize}px`, height: `${imageSize}px` }}
      className={`${coverClass} ${shapeClass} overflow-hidden shadow-2xs shrink-0 border border-[var(--color-muted)]/30 flex items-center justify-center max-sm:!w-10 max-sm:!h-10`}
      aria-hidden="true"
    >
      {imageSlot}
    </div>
  ) : showFallback ? (
    <div
      style={{ width: `${imageSize}px`, height: `${imageSize}px` }}
      className={`${coverClass} ${shapeClass} bg-[var(--color-muted)]/20 border border-[var(--color-muted)]/30 text-[var(--color-dark)] font-bold flex items-center justify-center shadow-2xs shrink-0 text-body max-sm:!w-10 max-sm:!h-10`}
      aria-hidden="true"
    >
      {fallbackIcon ?? (isCircle ? <PersonIcon size={Math.round(imageSize * 0.45)} /> : <MusicNoteIcon size={Math.round(imageSize * 0.45)} />)}
    </div>
  ) : (
    <img
      src={imageUrl}
      alt=""
      width={imageSize}
      height={imageSize}
      loading="lazy"
      decoding="async"
      onError={() => setImgError(true)}
      style={{ width: `${imageSize}px`, height: `${imageSize}px` }}
      className={`${coverClass} ${shapeClass} shadow-2xs object-cover shrink-0 border border-[var(--color-muted)]/30 max-sm:!w-10 max-sm:!h-10`}
    />
  );

  const content = (
    <>
      {/* Optional Rank Number */}
      {rank !== undefined && (
        <span className="mw-row-rank hidden sm:inline-block font-pixel text-caption font-bold text-[var(--color-dark)] w-7 text-center shrink-0 text-[var(--color-text-muted)]">
          {rank}
        </span>
      )}

      {/* Media Image, Image Slot, or Fallback Avatar */}
      {morphId && morphKind && morphEntityId ? (
        <MorphArtwork
          kind={morphKind}
          entityId={morphEntityId}
          morphId={morphId}
          className={`mw-row-cover ${shapeClass} shrink-0 overflow-hidden`}
        >
          {artworkNode}
        </MorphArtwork>
      ) : trackUri ? (
        <span data-current={playState === 'none' ? undefined : ''} className={`mw-row-cover pg-song-cover ${shapeClass}`}>
          {artworkNode}
          <RowPlayMark state={playState} shapeClass={shapeClass} />
        </span>
      ) : (
        artworkNode
      )}

      {/* Title & Subtitle */}
      <div className="flex-1 overflow-hidden min-w-0 flex flex-col justify-center">
        <div
          className={`font-pixel text-body font-bold truncate leading-snug ${
            isActive ? 'text-[var(--color-vibrant)]' : 'text-[var(--color-dark)]'
          }`}
          title={typeof title === 'string' ? title : undefined}
        >
          {title}
        </div>
        {subtitle && (
          <div
            className="font-pixel text-meta font-medium text-[var(--color-text-muted)] truncate mt-0.5 leading-tight"
            title={typeof subtitle === 'string' ? subtitle : undefined}
          >
            {subtitle}
          </div>
        )}
      </div>
    </>
  );

  return (
    <div
      data-cursor="music"
      className={`group relative w-full flex items-center gap-2 sm:gap-3 px-2 sm:p-2 py-2 rounded-xl mw-row text-left shrink-0 select-none ${
        isActive ? 'bg-[var(--color-light)] border-[var(--color-vibrant)]' : ''
      } ${className}`}
    >
      {/* Primary Click Target */}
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
          data-haptic={trackUri ? 'tap' : undefined}
          aria-current={playState !== 'none' ? 'true' : undefined}
          className="mw-row-main flex-1 flex items-center gap-2.5 sm:gap-3 text-left min-w-0 outline-none focus-visible:outline-none after:absolute after:inset-0 after:content-['']"
          aria-label={`Play ${title}${typeof subtitle === 'string' ? ` by ${subtitle}` : ''}`}
        >
          {content}
        </button>
      ) : (
        <div className="flex-1 flex items-center gap-2.5 sm:gap-3 text-left min-w-0">
          {content}
        </div>
      )}

      {/* Trailing Action Buttons */}
      {actions && (
        <div
          className={`relative z-10 flex items-center gap-0.5 sm:gap-1 shrink-0 ${
            actionsVisibility === 'hover' ? 'mw-row-action' : ''
          }`}
        >
          {actions}
        </div>
      )}

      {/* Duration (flush right in consistent column) */}
      {formattedDuration && (
        <span className="mw-row-time hidden sm:block relative z-10 font-pixel text-caption font-bold text-[var(--color-text-muted)] shrink-0 w-14 text-right tabular-nums pointer-events-none">
          {formattedDuration}
        </span>
      )}
    </div>
  );
});

MediaRow.displayName = 'MediaRow';
