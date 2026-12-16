import React from 'react';
import { ChevronLeftIcon, MusicNoteIcon } from './icons';
import { MorphArtwork } from './motion/MorphArtwork';
import { useButtonTapRecovery } from '@/lib/motion/tapRecovery';

interface AlbumHeaderProps {
  album: any;
  onBack: () => void;
}

export function AlbumHeader({ album, onBack }: AlbumHeaderProps) {
  const { buttonRef: backButtonRef, handleClick: handleBackClick } = useButtonTapRecovery(() => onBack());
  if (!album) return null;
  
  const releaseYear = album.release_date ? album.release_date.substring(0, 4) : '';
  const artistName = album.artists?.map((a: any) => a.name).join(', ') || '';
  
  return (
    <div className="mw-panel flex items-center gap-3 sm:gap-4 shrink-0 p-3.5 sm:p-5">
      <button 
        ref={backButtonRef}
        onClick={handleBackClick} 
        className="w-10 h-10 min-w-[40px] min-h-[40px] text-[var(--color-dark)] hover:text-[var(--color-dark)] transition-colors cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)] rounded-full flex items-center justify-center shrink-0"
        aria-label="Go back"
      >
        <ChevronLeftIcon size={20} />
      </button>
      <MorphArtwork
        kind="album"
        entityId={album.id}
        isTarget
        className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden shadow-md shrink-0 border border-[var(--color-muted)]"
      >
        {album.images && album.images[0] ? (
          <img src={album.images[0].url} alt="" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)]">
            <MusicNoteIcon size={32} />
          </div>
        )}
      </MorphArtwork>
      <div className="flex-1 min-w-0 overflow-hidden flex flex-col justify-center">
        <h2 className="font-pixel text-title sm:text-heading font-bold text-[var(--color-dark)] truncate" title={album.name}>{album.name}</h2>
        <div className="font-pixel text-caption sm:text-body text-[var(--color-dark)] font-medium mt-1 truncate" title={artistName}>
          {artistName}
        </div>
        <div className="font-pixel text-caption text-[var(--color-dark)] mt-2 font-bold tracking-wide">
          {album.album_type && `${album.album_type} • `}
          {releaseYear && `${releaseYear} • `}
          {album.total_tracks || 0} tracks
        </div>
      </div>
    </div>
  );
}
