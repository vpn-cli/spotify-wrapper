import React from 'react';
import { MomentSticker } from '../MomentSticker';
import { MusicNoteIcon, SparkleIcon } from '../icons';
import { FALLBACK_COVER_URL } from '@/lib/spotify/images';

export function LyricsLoadingView() {
  return (
    <div className="flex flex-col items-center justify-center gap-8 py-20 text-[var(--color-text-muted)]">
      <div className="w-3/4 h-6 bg-[var(--color-muted)] rounded animate-pulse" />
      <div className="w-1/2 h-6 bg-[var(--color-muted)] rounded animate-pulse" />
      <div className="w-5/6 h-6 bg-[var(--color-muted)] rounded animate-pulse" />
    </div>
  );
}

export function LyricsInstrumentalView() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center py-16 px-4 select-none min-h-[300px]">
      <div className="w-20 h-20 rounded-full bg-[var(--color-light)] border-2 border-[var(--color-muted)] flex items-center justify-center shadow-inner mb-4 text-[var(--color-vibrant)]">
        <MusicNoteIcon size={32} />
      </div>
      <div className="font-pixel text-caption font-bold text-[var(--color-vibrant)] bg-[var(--color-light)] px-3 py-1 rounded-full border border-[var(--color-muted)] mb-3 shadow-xs">
        INSTRUMENTAL
      </div>
      <h4 className="font-pixel text-title sm:text-title font-bold text-[var(--color-dark)] mb-1">
        This track is an instrumental
      </h4>
      <p className="font-pixel text-caption text-[var(--color-text-muted)] max-w-xs inline-flex items-center justify-center gap-1">
        No lyrics needed — just enjoy the melody <SparkleIcon size={14} className="text-[var(--color-vibrant)] shrink-0" />
      </p>
    </div>
  );
}

export function LyricsPlainView({ plain }: { plain: string }) {
  return (
    <div className="font-pixel font-bold text-body sm:text-title md:text-title text-[var(--color-dark)] whitespace-pre-wrap leading-relaxed opacity-75 text-center py-8 max-w-[640px] mx-auto select-text">
      <div className="mb-6 font-pixel text-caption font-bold text-[var(--color-vibrant)] bg-[var(--color-light)] inline-block px-3 py-1 rounded-full border border-[var(--color-muted)] shadow-xs">
        NOT SYNCED
      </div>
      <br />
      {plain}
    </div>
  );
}

export function LyricsNotFoundView({
  trackName,
  artistName,
  albumArt,
  onRecheck,
  isRechecking,
}: {
  trackName?: string;
  artistName?: string;
  albumArt?: string | null;
  onRecheck?: () => void;
  isRechecking?: boolean;
}) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4 select-none min-h-[300px]">
      <div className="relative w-32 h-32 sm:w-40 sm:h-40 rounded-2xl overflow-hidden border-3 border-[var(--color-dark)] shadow-[4px_4px_0_var(--color-dark)] mb-4 bg-[var(--color-light)]">
        <img
          src={albumArt || FALLBACK_COVER_URL}
          alt={trackName || 'Album Art'}
          className="w-full h-full object-cover"
        />
      </div>
      <h4
        className="font-pixel text-body sm:text-title font-bold text-[var(--color-dark)] mb-0.5 max-w-xs truncate"
        title={trackName}
      >
        {trackName || 'Unknown Track'}
      </h4>
      <p className="font-pixel text-caption text-[var(--color-text-muted)] mb-3 max-w-xs truncate">
        {artistName || 'Unknown Artist'}
      </p>
      <div className="flex flex-col items-center gap-2 mb-5">
        <MomentSticker
          moment="lyricsMissing"
          size={64}
          fallback={<div className="text-[var(--color-dark)]"><MusicNoteIcon size={28} /></div>}
        />
        <span className="font-pixel text-caption text-[var(--color-text-muted)] font-bold">
          No lyrics found for this track
        </span>
      </div>
      {onRecheck && (
        <button
          onClick={onRecheck}
          disabled={isRechecking}
          className="mt-3 font-pixel text-caption text-[var(--color-text-muted)] hover:text-[var(--color-dark)] underline transition-colors disabled:opacity-50"
        >
          {isRechecking ? 'Checking LRCLIB…' : 'Re-check LRCLIB'}
        </button>
      )}
    </div>
  );
}

export function LyricsErrorView({
  trackName,
  artistName,
  albumArt,
  onRetry,
  isRetrying,
}: {
  trackName?: string;
  artistName?: string;
  albumArt?: string | null;
  onRetry: () => void;
  isRetrying?: boolean;
}) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4 select-none min-h-[300px]">
      <div className="relative w-32 h-32 sm:w-40 sm:h-40 rounded-2xl overflow-hidden border-3 border-[var(--color-dark)] shadow-[4px_4px_0_var(--color-dark)] mb-4 bg-[var(--color-light)]">
        <img
          src={albumArt || FALLBACK_COVER_URL}
          alt={trackName || 'Album Art'}
          className="w-full h-full object-cover"
        />
      </div>
      <h4
        className="font-pixel text-body sm:text-title font-bold text-[var(--color-dark)] mb-0.5 max-w-xs truncate"
        title={trackName}
      >
        {trackName || 'Unknown Track'}
      </h4>
      <p className="font-pixel text-caption text-[var(--color-text-muted)] mb-3 max-w-xs truncate">
        {artistName || 'Unknown Artist'}
      </p>
      <div className="flex flex-col items-center gap-2 mb-5">
        <MomentSticker
          moment="lyricsNap"
          size={64}
          fallback={<div className="text-heading text-[var(--color-dark)] font-pixel font-bold">zzZ</div>}
        />
        <span className="font-pixel text-body text-[var(--color-dark)] font-bold">
          Lyrics are taking a nap
        </span>
        <span className="font-pixel text-caption text-[var(--color-text-muted)] max-w-xs">
          LRCLIB is taking a quick breather. Give it another moment.
        </span>
      </div>
      <button
        data-cursor="music"
        onClick={onRetry}
        disabled={isRetrying}
        className="border-3 border-[var(--color-dark)] px-5 py-2.5 font-pixel text-caption font-bold shadow-[3px_3px_0_var(--color-dark)] hover:-translate-y-0.5 hover:shadow-[3px_5px_0_var(--color-dark)] transition-all bg-[var(--color-light)] text-[var(--color-dark)] active:scale-95 disabled:opacity-50"
      >
        {isRetrying ? 'RETRIEVING…' : 'TRY AGAIN'}
      </button>
    </div>
  );
}
