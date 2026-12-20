import React from 'react';
import { ChevronLeftIcon, PersonIcon } from './icons';
import { MorphArtwork } from './motion/MorphArtwork';
import { useButtonTapRecovery } from '@/lib/motion/tapRecovery';
import { useIsBelowBreakpoint } from '@/hooks/useIsBelowBreakpoint';
import { MobileDetailHeader } from './MobileDetailHeader';

interface ArtistHeaderProps {
  artist: any;
  onBack: () => void;
  onPlay?: () => void;
  onShuffle?: () => void;
  playDisabled?: boolean;
}

export function ArtistHeader({
  artist,
  onBack,
  onPlay,
  onShuffle,
  playDisabled = false,
}: ArtistHeaderProps) {
  const { buttonRef: backButtonRef, handleClick: handleBackClick } = useButtonTapRecovery(() => onBack());
  const isMobile = useIsBelowBreakpoint('lg');
  if (!artist) return null;

  if (isMobile) {
    const followers = artist.followers?.total ? `${artist.followers.total.toLocaleString()} followers` : null;
    const genres = artist.genres?.slice(0, 2).join(', ') || null;
    // The round photo and the page say it is an artist, so no type word.
    const metaParts = [followers, genres].filter(Boolean);
    return (
      <MobileDetailHeader
        backLabel="Back"
        backAriaLabel="Go back"
        onBack={onBack}
        morphKind="artist"
        morphEntityId={artist.id}
        coverUrl={artist.images?.[0]?.url}
        isRoundCover
        title={artist.name}
        metaLine={metaParts.join(', ')}
        onPlay={onPlay}
        playDisabled={playDisabled}
        playAriaLabel="Play artist"
        onShuffle={onShuffle}
        shuffleDisabled={playDisabled}
      />
    );
  }
  
  return (
    <div className="flex items-center gap-3 sm:gap-4 p-3.5 sm:p-4 border-b-2 border-[var(--color-light)] shrink-0">
      <button 
        ref={backButtonRef}
        onClick={handleBackClick} 
        className="w-11 h-11 min-w-[44px] min-h-[44px] lg:w-10 lg:h-10 lg:min-w-[40px] lg:min-h-[40px] text-[var(--color-dark)] hover:text-[var(--color-dark)] transition-[color,background-color,border-color,scale] cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)] rounded-full flex items-center justify-center shrink-0"
        aria-label="Go back"
      >
        <ChevronLeftIcon size={20} />
      </button>
      <MorphArtwork
        kind="artist"
        entityId={artist.id}
        isTarget
        className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden shadow-md shrink-0 border-2 border-[var(--color-muted)]"
      >
        {artist.images && artist.images[0] ? (
          <img src={artist.images[0].url} alt="" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)]">
            <PersonIcon size={32} />
          </div>
        )}
      </MorphArtwork>
      <div className="flex-1 min-w-0 overflow-hidden flex flex-col justify-center">
        <h2 className="font-pixel text-title sm:text-heading font-bold text-[var(--color-dark)] truncate" title={artist.name}>{artist.name}</h2>
        {artist.followers?.total ? (
          <div className="font-pixel text-caption sm:text-body text-[var(--color-dark)] font-medium mt-1 truncate">
            {artist.followers.total.toLocaleString()} followers
          </div>
        ) : null}
        <div className="font-pixel text-caption text-[var(--color-dark)] mt-2 font-bold tracking-wide">
          {artist.genres?.slice(0, 3).join(', ')}
        </div>
      </div>
    </div>
  );
}
