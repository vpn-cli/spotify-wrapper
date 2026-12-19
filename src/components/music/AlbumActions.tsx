import React from 'react';
import { PlayIcon, ShuffleIcon, StarIcon } from './icons';

interface AlbumActionsProps {
  onPlay: () => void;
  onShuffle: () => void;
  onToggleSave?: () => void;
  isSaved?: boolean;
  disabled?: boolean;
}

export function AlbumActions({ onPlay, onShuffle, onToggleSave, isSaved, disabled }: AlbumActionsProps) {
  return (
    <div className="flex items-center gap-3 p-4 shrink-0">
      <button 
        type="button"
        onClick={onPlay}
        disabled={disabled}
        className="mw-btn-primary flex-1"
      >
        <PlayIcon size={16} />
        <span>Play</span>
      </button>
      
      {/* The song star without confetti: confetti is only for saving a song to Liked Songs (PR-34). */}
      {onToggleSave && (
        <button
          type="button"
          onClick={onToggleSave}
          disabled={disabled}
          aria-label={isSaved ? 'Remove album from Library' : 'Save album to Library'}
          title={isSaved ? 'Remove album from Library' : 'Save album to Library'}
          aria-pressed={!!isSaved}
          className={`h-10 min-h-[40px] px-3.5 bg-white border border-[var(--color-muted)] rounded-full flex items-center justify-center cursor-pointer hover:bg-[var(--color-light)] active:scale-95 transition-transform motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)] focus-visible:ring-offset-2 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100 ${
            isSaved ? 'text-[var(--color-vibrant)]' : 'text-[var(--color-dark)]'
          }`}
        >
          <StarIcon size={20} filled={!!isSaved} />
        </button>
      )}

      <button
        type="button"
        onClick={onShuffle}
        disabled={disabled}
        className="mw-btn-secondary"
        title="Shuffle Play"
        aria-label="Shuffle Play"
      >
        <ShuffleIcon size={16} />
        <span>Shuffle</span>
      </button>
    </div>
  );
}
