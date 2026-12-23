import React, { useRef, useState } from 'react';
import { Memory } from '@/store/useMemoriesStore';
import { StickerIcon } from './StickerIcon';
import { PlayIcon, MusicNoteIcon, EditIcon, TrashIcon } from './icons';
import { MorphArtwork } from './motion/MorphArtwork';
import { peelOff, useReplay } from './pageMotion';
import { rememberPreview } from './detailPreview';
import { makeMorphId, morphStore } from '@/lib/motion/morphStore';
import {
  prefetchArtistDetail,
  prefetchPlaylistDetail,
  useOptionalQueryClient,
} from '@/lib/motion/prefetchDetail';
import {
  MemoryDecor,
  PaperType,
  FastenerType,
} from './memoryDecor';

interface MemoryCardProps {
  memory: Memory;
  entity: any | null;
  isLoading: boolean;
  decor: MemoryDecor;
  morphIndex?: number;
  onPlayTrack: (uri: string) => void;
  onClickArtist: (id: string, sourceElement?: HTMLElement | null) => void;
  onClickPlaylist: (id: string, sourceElement?: HTMLElement | null) => void;
  onEditMemory: (entity: any | null, type: 'track' | 'artist' | 'playlist', memoryId?: string) => void;
  onDeleteMemory: (id: string) => void;
}

function getPaperStyle(paper: PaperType): React.CSSProperties {
  switch (paper) {
    case 'ruled':
      return {
        backgroundImage:
          'repeating-linear-gradient(to bottom, transparent, transparent 23px, var(--color-muted) 23px, var(--color-muted) 24px)',
        opacity: 0.25,
      };
    case 'grid':
      return {
        backgroundImage:
          'linear-gradient(to right, var(--color-muted) 1px, transparent 1px), linear-gradient(to bottom, var(--color-muted) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
        opacity: 0.22,
      };
    case 'dots':
      return {
        backgroundImage: 'radial-gradient(var(--color-muted) 1.5px, transparent 1.5px)',
        backgroundSize: '16px 16px',
        opacity: 0.3,
      };
    case 'plain':
    default:
      return {};
  }
}

function renderFastener(fastener: FastenerType) {
  switch (fastener) {
    case 'straight-tape':
      return (
        <div
          className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-14 h-4 bg-white/80 border border-[var(--color-muted)]/50 shadow-2xs rotate-[-1deg] pointer-events-none rounded-xs z-20"
          aria-hidden="true"
        />
      );
    case 'angled-tape':
      return (
        <div
          className="absolute -top-2 left-3 w-12 h-3.5 bg-white/80 border border-[var(--color-muted)]/50 shadow-2xs -rotate-[24deg] pointer-events-none rounded-xs z-20"
          aria-hidden="true"
        />
      );
    case 'corner-tapes':
      return (
        <>
          <div
            className="absolute -top-1.5 left-1 w-9 h-3 bg-white/80 border border-[var(--color-muted)]/50 shadow-2xs -rotate-[28deg] pointer-events-none rounded-xs z-20"
            aria-hidden="true"
          />
          <div
            className="absolute -top-1.5 right-1 w-9 h-3 bg-white/80 border border-[var(--color-muted)]/50 shadow-2xs rotate-[28deg] pointer-events-none rounded-xs z-20"
            aria-hidden="true"
          />
        </>
      );
    case 'paper-clip':
      return (
        <svg
          width="20"
          height="34"
          viewBox="0 0 20 36"
          fill="none"
          className="absolute -top-3 right-6 z-20 pointer-events-none drop-shadow-2xs text-[var(--color-dark)]"
          aria-hidden="true"
        >
          <path
            d="M6 10V27C6 30.3137 8.68629 33 12 33C15.3137 33 18 30.3137 18 27V6C18 3.23858 15.7614 1 13 1C10.2386 1 8 3.23858 8 6V24C8 25.6569 9.34315 27 11 27C12.6569 27 14 25.6569 14 24V10"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.75"
          />
        </svg>
      );
    case 'push-pin':
      return (
        <svg
          width="18"
          height="24"
          viewBox="0 0 18 24"
          fill="none"
          className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 pointer-events-none drop-shadow-xs"
          aria-hidden="true"
        >
          <circle cx="9" cy="8" r="6" fill="var(--color-vibrant)" />
          <circle cx="7" cy="6" r="2" fill="white" opacity="0.6" />
          <path d="M9 14V22" stroke="var(--color-dark)" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    default:
      return null;
  }
}

/* ── Washi tape fasteners and a readable date ── */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** "2025-10-14" becomes "14 Oct" and "2025". Pure string work: no Date in render. */
function formatKeepsakeDate(isoDay: string): { dayMonth: string; year: string; full: string } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDay);
  if (!match) return null;
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return null;
  const dayMonth = `${Number(match[3])} ${month}`;
  return { dayMonth, year: match[1], full: `${dayMonth} ${match[1]}` };
}

function renderCardFastener(fastener: FastenerType) {
  switch (fastener) {
    case 'straight-tape':
      return (
        <div
          className="mw-washi absolute -top-2.5 left-1/2 -translate-x-1/2 w-16 h-[18px] -rotate-1 pointer-events-none rounded-[2px] z-20"
          aria-hidden="true"
        />
      );
    case 'angled-tape':
      return (
        <div
          className="mw-washi absolute -top-2 left-2 w-14 h-4 -rotate-[24deg] pointer-events-none rounded-[2px] z-20"
          aria-hidden="true"
        />
      );
    case 'corner-tapes':
      return (
        <>
          <div
            className="mw-washi absolute -top-1.5 left-0.5 w-11 h-3.5 -rotate-[28deg] pointer-events-none rounded-[2px] z-20"
            aria-hidden="true"
          />
          <div
            className="mw-washi absolute -top-1.5 right-0.5 w-11 h-3.5 rotate-[28deg] pointer-events-none rounded-[2px] z-20"
            aria-hidden="true"
          />
        </>
      );
    case 'paper-clip':
      // The clip sits on the left and higher, clear of the tag and the two icon buttons.
      return (
        <svg
          width="20"
          height="34"
          viewBox="0 0 20 36"
          fill="none"
          className="absolute -top-5 left-6 z-20 pointer-events-none drop-shadow-2xs text-[var(--color-dark)]"
          aria-hidden="true"
        >
          <path
            d="M6 10V27C6 30.3137 8.68629 33 12 33C15.3137 33 18 30.3137 18 27V6C18 3.23858 15.7614 1 13 1C10.2386 1 8 3.23858 8 6V24C8 25.6569 9.34315 27 11 27C12.6569 27 14 25.6569 14 24V10"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.75"
          />
        </svg>
      );
    default:
      return renderFastener(fastener);
  }
}

export function MemoryCard({
  memory,
  entity,
  isLoading,
  decor,
  morphIndex,
  onPlayTrack,
  onClickArtist,
  onClickPlaylist,
  onEditMemory,
  onDeleteMemory,
}: MemoryCardProps) {
  const queryClient = useOptionalQueryClient();
  const isFailed = !isLoading && !entity;
  const cardRef = useRef<HTMLDivElement>(null);
  // A saved change shows on the card that it changed.
  const editRun = useReplay([memory.note, memory.category, memory.dateLabel].join('\n'));
  const [hadToWait] = useState(!entity);

  const coverImage =
    entity?.album?.images?.[0]?.url ||
    entity?.images?.[0]?.url ||
    (typeof entity?.album?.images?.[0] === 'string' ? entity.album.images[0] : null) ||
    (typeof entity?.images?.[0] === 'string' ? entity.images[0] : null) ||
    null;

  const artistOrSubtitle =
    entity?.artists?.map((a: any) => a.name).join(', ') ||
    (memory.entityType === 'artist' ? 'Artist' : memory.entityType === 'playlist' ? 'Playlist' : '');

  // No Date constructor in render: format pure string
  const displayDate = memory.createdAt ? memory.createdAt.split('T')[0] : '';

  // The card is a scrapbook page with the cover as a polaroid.
  const when = formatKeepsakeDate(displayDate);
  const canMorph =
    Boolean(entity?.id) && (memory.entityType === 'artist' || memory.entityType === 'playlist');
  const morphKind = memory.entityType === 'artist' ? 'artist' : 'playlist';
  const morphId = canMorph ? makeMorphId(morphKind, entity.id, 'memories', morphIndex) : undefined;
  const openEntity = (element: HTMLElement) => {
    if (!entity) return;
    if (memory.entityType === 'track') onPlayTrack(entity.uri);
    else if (memory.entityType === 'artist') {
      rememberPreview('artist', entity);
      onClickArtist(entity.id, element);
    }
    else if (memory.entityType === 'playlist') onClickPlaylist(entity.id, element);
  };
  const artwork = coverImage ? (
    <img src={coverImage} alt="" className="w-full h-full object-cover" />
  ) : (
    <div className="w-full h-full flex items-center justify-center text-[var(--color-dark)]">
      <MusicNoteIcon size={28} />
    </div>
  );
  const iconButton =
    'pg-icon-btn w-11 h-11 flex items-center justify-center rounded-full text-[var(--color-text-muted)] active:bg-[var(--color-light)] transition-colors';

  return (
    <div
      ref={cardRef}
      className={`mw-card mw-memory-card relative bg-[var(--color-surface)] rounded-2xl px-4 pt-2 pb-4 flex flex-col select-none group ${editRun && `pg-pop-soft pg-pop-${editRun}`}`}
      style={{ '--memory-tilt': `${decor.tilt}deg` } as React.CSSProperties}
    >
      <div
        className="absolute inset-0 rounded-2xl pointer-events-none z-0 overflow-hidden"
        style={getPaperStyle(decor.paper)}
        aria-hidden="true"
      />
      {renderCardFastener(decor.fastener)}

      {/* Tag and month on the left; two quiet icon buttons on the right */}
      <div className="flex items-center justify-between gap-2 relative z-10">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          {memory.category && (
            <span className="mw-memory-tag inline-block lowercase bg-[var(--color-light)] text-[var(--color-dark)] font-pixel text-[length:var(--text-mobile-sm)] font-medium px-2.5 py-0.5 rounded-full">
              {memory.category}
            </span>
          )}
          {memory.dateLabel && (
            <span className="mw-memory-when inline-block lowercase text-[var(--color-text-muted)] font-pixel text-[length:var(--text-mobile-sm)] font-normal">
              {memory.dateLabel}
            </span>
          )}
        </div>
        <div className="flex items-center shrink-0 -mr-2.5">
          <button
            type="button"
            aria-label="Edit memory"
            onClick={() => onEditMemory(entity || null, memory.entityType, memory.id)}
            className={iconButton}
          >
            <EditIcon size={18} />
          </button>
          <button
            type="button"
            aria-label="Delete memory"
            data-haptic="warning"
            onClick={() => {
              peelOff(cardRef.current);
              onDeleteMemory(memory.id);
            }}
            className={iconButton}
          >
            <TrashIcon size={18} />
          </button>
        </div>
      </div>

      {/* The note, at full width */}
      <div className="relative z-10 mb-3.5">
        <blockquote
          className={`font-pixel text-title font-bold text-[var(--color-dark)] leading-snug select-text ${
            decor.noteAccent === 'highlighter'
              ? 'inline bg-gradient-to-r from-[var(--color-vibrant)]/15 to-[var(--color-vibrant)]/5 px-1 rounded-xs box-decoration-clone'
              : ''
          }`}
        >
          &ldquo;{memory.note}&rdquo;
        </blockquote>
        {decor.noteAccent === 'underline' && (
          <svg
            viewBox="0 0 160 8"
            fill="none"
            className="w-36 h-2 mt-1 text-[var(--color-vibrant)] opacity-60"
            aria-hidden="true"
          >
            <path
              d="M1 5.5C28 2 64 6.5 98 4C126 2 145 5 159 3.5"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
        )}
      </div>

      {/* The keepsake: a polaroid of the cover, with the sticker and the date beside it */}
      <div className="flex items-stretch justify-between gap-3 relative z-10">
        <div className="shrink-0" style={{ rotate: `${decor.polaroidTilt}deg` }}>
          {isFailed ? (
            <div className="w-[168px] p-3 text-center text-[var(--color-dark)] font-pixel text-[length:var(--text-mobile-sm)] font-medium border border-[var(--color-muted)] rounded-md bg-white">
              Can&rsquo;t load this from Spotify
            </div>
          ) : entity ? (
            <div
              role="button"
              tabIndex={0}
              data-haptic={memory.entityType === 'track' ? 'tap' : undefined}
              aria-label={`Play ${entity.name || 'item'}`}
              onPointerDown={() => {
                if (!canMorph || !morphId) return;
                morphStore.setActive(morphId, morphKind, entity.id);
                if (morphKind === 'artist') prefetchArtistDetail(queryClient, entity.id, coverImage);
                else prefetchPlaylistDetail(queryClient, entity.id, coverImage);
              }}
              onClick={(e) => openEntity(e.currentTarget)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openEntity(e.currentTarget);
                }
              }}
              className={`${hadToWait ? 'pg-develop ' : ''}w-[168px] bg-white border border-[var(--color-muted)] rounded-md shadow-xs p-2 pb-1.5 cursor-pointer active:scale-[0.98] transition-transform focus-visible:outline-2 focus-visible:outline-[var(--color-dark)] focus-visible:outline-offset-2`}
            >
              <div className="relative w-full aspect-square overflow-hidden rounded-[3px] bg-[var(--color-muted)]/20">
                {canMorph && morphId ? (
                  <MorphArtwork kind={morphKind} entityId={entity.id} morphId={morphId} className="w-full h-full">
                    {artwork}
                  </MorphArtwork>
                ) : (
                  artwork
                )}
                {memory.entityType === 'track' && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1.5 right-1.5 w-8 h-8 rounded-full bg-[var(--color-vibrant)] text-[var(--on-vibrant)] shadow-sm flex items-center justify-center"
                  >
                    <PlayIcon size={13} className="ml-0.5" />
                  </span>
                )}
              </div>
              <div className="pt-1.5 px-0.5">
                <div className="font-pixel text-[length:var(--text-mobile-sm)] font-semibold text-[var(--color-dark)] truncate leading-snug">
                  {entity.name}
                </div>
                {artistOrSubtitle && (
                  <div className="font-pixel text-[length:var(--text-mobile-xs)] font-normal text-[var(--color-text-muted)] truncate">
                    {artistOrSubtitle}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="w-[168px] h-[212px] animate-pulse bg-[var(--color-light)] rounded-md border border-[var(--color-muted)]/30" />
          )}
        </div>

        <div className="flex flex-col items-end justify-between min-w-0 py-1">
          {/* The Snoopy sticker: same art, size, shadow and lean as today */}
          <div
            className="pointer-events-none drop-shadow-[0_3px_6px_rgba(0,0,0,0.18)] mr-1"
            style={{ transform: `rotate(${decor.tilt > 0 ? -6 : 6}deg)` }}
          >
            <div className="mw-sticker-bob inline-block">
              <StickerIcon name={decor.sticker} size={42} />
            </div>
          </div>

          {when && decor.dateStamp === 'dashed-rectangle' && (
            <div
              className="text-[var(--color-dark)] font-pixel text-[length:var(--text-mobile-sm)] font-medium px-2 py-0.5 border border-dashed border-[var(--color-text-muted)] rounded bg-white/70 whitespace-nowrap"
              style={{ transform: `rotate(${decor.dateStampTilt}deg)` }}
            >
              {when.full}
            </div>
          )}
          {when && decor.dateStamp === 'round-postmark' && (
            <div
              className="text-[var(--color-dark)] font-pixel w-[60px] h-[60px] rounded-full border border-dashed border-[var(--color-text-muted)] flex flex-col items-center justify-center text-center bg-white/70 leading-tight"
              style={{ transform: `rotate(${decor.dateStampTilt}deg)` }}
            >
              <span className="text-[length:var(--text-mobile-sm)] font-semibold">{when.dayMonth}</span>
              <span className="text-[length:var(--text-mobile-xs)] font-normal text-[var(--color-text-muted)]">{when.year}</span>
            </div>
          )}
          {when && decor.dateStamp === 'ticket-stub' && (
            <div
              className="text-[var(--color-dark)] font-pixel text-[length:var(--text-mobile-sm)] font-medium px-2.5 py-0.5 border-y border-dashed border-[var(--color-text-muted)] bg-white/80 whitespace-nowrap"
              style={{ transform: `rotate(${decor.dateStampTilt}deg)` }}
            >
              {when.full}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
