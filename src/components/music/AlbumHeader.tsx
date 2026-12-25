import React from 'react';
import { ChevronLeftIcon, MusicNoteIcon } from './icons';
import { MorphArtwork } from './motion/MorphArtwork';
import { useButtonTapRecovery } from '@/lib/motion/tapRecovery';
import { useIsBelowBreakpoint } from '@/hooks/useIsBelowBreakpoint';
import { formatCount } from '@/lib/plural';
import { MobileDetailHeader } from './MobileDetailHeader';
import { arriveLines, useArrival } from './pageMotion';

interface AlbumHeaderProps {
  album: any;
  onBack: () => void;
  onPlay?: () => void;
  onShuffle?: () => void;
  onToggleSave?: () => void;
  isSaved?: boolean;
  actionsDisabled?: boolean;
}

export function AlbumHeader({
  album,
  onBack,
  onPlay,
  onShuffle,
  onToggleSave,
  isSaved = false,
  actionsDisabled = false,
}: AlbumHeaderProps) {
  const { buttonRef: backButtonRef, handleClick: handleBackClick } = useButtonTapRecovery(() => onBack());
  const isMobile = useIsBelowBreakpoint('lg');
  const isArriving = useArrival(true, album?.id);
  if (!album) return null;

  const releaseYear = album.release_date ? album.release_date.substring(0, 4) : '';
  const artistName = album.artists?.map((a: any) => a.name).join(', ') || '';
  // Mobile meta (PR-26): the artist, then "year, songs". The page already says it is an album, so no type word.
  const metaParts = [
    releaseYear || null,
    formatCount(album.total_tracks || 0, 'song'),
  ].filter(Boolean);

  if (isMobile) {
    return (
      <MobileDetailHeader
        backLabel="Back"
        backAriaLabel="Go back"
        onBack={onBack}
        morphKind="album"
        morphEntityId={album.id}
        coverUrl={album.images?.[0]?.url}
        title={album.name}
        subtitle={artistName}
        metaLine={metaParts.join(', ')}
        onPlay={onPlay}
        playDisabled={actionsDisabled}
        playAriaLabel="Play album"
        onShuffle={onShuffle}
        shuffleDisabled={actionsDisabled}
        isSaved={isSaved}
        onToggleSave={onToggleSave}
      />
    );
  }
  
  return (
    <div className="mw-panel lg:max-xl:p-3 mx-4 mt-4 flex items-center gap-4 lg:max-xl:gap-3 shrink-0">
      <button 
        ref={backButtonRef}
        onClick={handleBackClick} 
        className="pg-back w-11 h-11 min-w-[44px] min-h-[44px] lg:w-10 lg:h-10 lg:min-w-[40px] lg:min-h-[40px] text-[var(--color-dark)] mw-paper-btn transition-[color,background-color,border-color,scale] cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)] rounded-full flex items-center justify-center shrink-0"
        aria-label="Go back"
      >
        <ChevronLeftIcon size={20} />
      </button>
      <MorphArtwork
        kind="album"
        entityId={album.id}
        isTarget
        className="w-16 h-16 sm:w-20 sm:h-20 lg:max-xl:w-16 lg:max-xl:h-16 mw-photo-print rounded-xl overflow-hidden shrink-0"
      >
        {album.images && album.images[0] ? (
          <img src={album.images[0].url} alt="" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)]">
            <MusicNoteIcon size={32} />
          </div>
        )}
      </MorphArtwork>
      <div {...arriveLines(isArriving)} className="pg-lines flex-1 min-w-0 overflow-hidden flex flex-col justify-center">
        <h2 className="font-pixel text-title sm:text-heading lg:max-xl:text-title font-bold text-[var(--color-dark)] truncate" title={album.name}>{album.name}</h2>
        <div className="font-pixel text-caption sm:text-body text-[var(--color-dark)] font-medium mt-1 truncate" title={artistName}>
          {artistName}
        </div>
        <div className="font-pixel text-caption text-[var(--color-dark)] mt-2 font-bold tracking-wide">
          {album.album_type && `${album.album_type} • `}
          {releaseYear && `${releaseYear} • `}
          {formatCount(album.total_tracks || 0, 'track')}
        </div>
      </div>
    </div>
  );
}
