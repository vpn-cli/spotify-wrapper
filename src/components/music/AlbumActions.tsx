import React, { useState } from 'react';
import { PlayIcon, ShuffleIcon, StarIcon } from './icons';
import { useReplay } from './pageMotion';

interface AlbumActionsProps {
  onPlay: () => void;
  onShuffle: () => void;
  onToggleSave?: () => void;
  isSaved?: boolean;
  disabled?: boolean;
}

export function AlbumActions({ onPlay, onShuffle, onToggleSave, isSaved, disabled }: AlbumActionsProps) {
  // The star answers the press, not the news from Spotify that comes when the page opens.
  const [presses, setPresses] = useState(0);
  const starRun = useReplay(presses);
  return (
    <div className="flex items-center gap-3 p-4 shrink-0">
      <button 
        type="button"
        data-haptic="tap"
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
          data-haptic={isSaved ? 'select' : 'success'}
          onClick={() => {
            setPresses((n) => n + 1);
            onToggleSave();
          }}
          disabled={disabled}
          aria-label={isSaved ? 'Remove album from Library' : 'Save album to Library'}
          title={isSaved ? 'Remove album from Library' : 'Save album to Library'}
          aria-pressed={!!isSaved}
          className={`h-10 min-h-[40px] px-3.5 mw-paper-btn rounded-full flex items-center justify-center cursor-pointer active:scale-95 transition-transform motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)] focus-visible:ring-offset-2 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100 ${
            isSaved ? 'text-[var(--color-vibrant)]' : 'text-[var(--color-dark)]'
          }`}
        >
          <span className={`inline-flex ${starRun && `pg-pop-${starRun}`}`}>
            <StarIcon size={20} filled={!!isSaved} />
          </span>
        </button>
      )}

      <button
        type="button"
        data-haptic="tap"
        onClick={onShuffle}
        disabled={disabled}
        className="mw-btn-secondary mw-paper-btn"
        title="Shuffle Play"
        aria-label="Shuffle Play"
      >
        <ShuffleIcon size={16} />
        <span>Shuffle</span>
      </button>
    </div>
  );
}
