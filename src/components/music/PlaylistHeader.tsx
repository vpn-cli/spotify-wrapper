import React, { useState } from 'react';
import { ChevronLeftIcon, MusicNoteIcon, PlayIcon, ShuffleIcon, EditIcon, TrashIcon, QueueIcon } from './icons';
import { MorphArtwork } from './motion/MorphArtwork';
import { useButtonTapRecovery } from '@/lib/motion/tapRecovery';
import { useIsBelowBreakpoint } from '@/hooks/useIsBelowBreakpoint';
import { ResponsiveSheet, preloadResponsiveSheet } from '@/components/ui/ResponsiveSheet';
import { formatCount } from '@/lib/plural';
import { MobileDetailHeader } from './MobileDetailHeader';
import { PlaylistCover } from './PlaylistCover';
import { queueTracksBatchWithUndo } from '@/lib/spotify/deferredQueue';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';

interface PlaylistHeaderProps {
  playlist: any;
  tracks?: any[];
  onBack: () => void;
  isRestricted?: boolean;
  onEdit?: () => void;
  onRemove?: () => void;
  onPlay?: () => void;
  onShuffle?: () => void;
  playDisabled?: boolean;
  shuffleDisabled?: boolean;
}

function formatDuration(ms: number): string {
  if (!ms || ms <= 0) return '';
  const totalMinutes = Math.floor(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) {
    return `${hours} hr ${minutes} min`;
  }
  return `${minutes} min`;
}

export function PlaylistHeader({
  playlist,
  tracks = [],
  onBack,
  isRestricted,
  onEdit,
  onRemove,
  onPlay,
  onShuffle,
  playDisabled,
  shuffleDisabled,
}: PlaylistHeaderProps) {
  const { buttonRef: backButtonRef, handleClick: handleBackClick } = useButtonTapRecovery(() => onBack());
  const { buttonRef: editButtonRef, handleClick: handleEditClick } = useButtonTapRecovery(() => onEdit?.());
  const isMobile = useIsBelowBreakpoint('lg');
  const [isActionsOpen, setIsActionsOpen] = useState(false);

  if (!playlist) return null;

  const totalDurationMs = tracks.reduce((acc, t) => {
    const d = t?.duration_ms || t?.track?.duration_ms || 0;
    return acc + d;
  }, 0);
  const durationText = totalDurationMs > 0 ? formatDuration(totalDurationMs) : '';

  const ownerName = playlist.owner?.display_name || playlist.owner?.id || 'Spotify';
  const trackCount =
    playlist.items?.total ??
    playlist.tracks?.total ??
    (Array.isArray(playlist.items)
      ? playlist.items.length
      : Array.isArray(playlist.tracks)
      ? playlist.tracks.length
      : playlist.items?.items?.length ?? tracks.length);

  const coverUrl = playlist.images?.[0]?.url || (typeof playlist.images?.[0] === 'string' ? playlist.images[0] : null);
  // The page already says it is a playlist, so no type word.
  const mobileMetaParts = [
    isRestricted ? (trackCount ? formatCount(trackCount, 'song') : 'Tracks unavailable') : formatCount(trackCount, 'song'),
    durationText || null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col shrink-0 px-0 lg:p-4">
      {isMobile ? (
        <MobileDetailHeader
          backLabel="Back to Playlists"
          onBack={onBack}
          morphKind="playlist"
          morphEntityId={playlist.id}
          coverSlot={<PlaylistCover images={coverUrl ? [coverUrl] : []} tracks={tracks} size={200} className="w-full h-full" />}
          title={playlist.name}
          subtitle={ownerName}
          metaLine={mobileMetaParts.join(' · ')}
          description={playlist.description}
          descriptionIsHtml
          onPlay={onPlay}
          playDisabled={playDisabled}
          playAriaLabel="Play playlist"
          onShuffle={onShuffle}
          shuffleDisabled={shuffleDisabled}
          onMore={(tracks.length > 0 || onEdit || onRemove) ? () => setIsActionsOpen(true) : undefined}
          moreAriaLabel="Playlist actions"
          onMorePointerDown={() => void preloadResponsiveSheet()}
        />
      ) : (
        <>
          {/* Back control */}
          <div className="mb-2 lg:mb-3 shrink-0">
            <button
              ref={backButtonRef}
              onClick={handleBackClick}
              className="text-meta text-[var(--color-dark)] hover:text-[var(--color-dark)] cursor-pointer font-pixel font-bold tracking-wide flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)] rounded-lg min-h-[24px] px-2 py-1"
              aria-label="Back to playlists"
            >
              <ChevronLeftIcon size={16} /> Back to Playlists
            </button>
          </div>

          {/* Desktop mw-panel */}
          <div className="mw-panel shadow-sm flex flex-col sm:flex-row items-center sm:items-start gap-6">
            <MorphArtwork
              kind="playlist"
              entityId={playlist.id}
              isTarget
              className="w-40 h-40 rounded-xl overflow-hidden shadow-lg shrink-0 border border-[var(--color-muted)]"
            >
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt={playlist.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-[var(--color-muted)] flex items-center justify-center text-[var(--color-dark)]">
                  <MusicNoteIcon size={48} />
                </div>
              )}
            </MorphArtwork>

            <div className="flex-1 min-w-0 flex flex-col justify-center text-left w-full">
              <span className="font-pixel text-caption font-bold tracking-wider text-[var(--color-text-muted)] uppercase mb-1">
                PLAYLIST
              </span>
              <h1
                className="font-pixel text-heading sm:text-display font-extrabold text-[var(--color-dark)] truncate mb-1.5"
                title={playlist.name}
              >
                {playlist.name}
              </h1>

              <div className="font-pixel text-caption text-[var(--color-text-muted)] font-medium flex items-center justify-start gap-1.5 flex-wrap">
                <span>{ownerName}</span>
                <span>•</span>
                <span>
                  {isRestricted ? (trackCount ? formatCount(trackCount, 'song') : 'Tracks unavailable') : formatCount(trackCount, 'song')}
                </span>
                {durationText && (
                  <>
                    <span>•</span>
                    <span>{durationText}</span>
                  </>
                )}
              </div>

              {playlist.description && (
                <p
                  className="font-pixel text-caption text-[var(--color-text-muted)] mt-2 line-clamp-2 leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: playlist.description }}
                />
              )}

              <div className="flex items-center justify-start gap-3 mt-4 flex-wrap">
                {onPlay && (
                  <button
                    type="button"
                    onClick={onPlay}
                    disabled={playDisabled}
                    className="mw-btn-primary"
                  >
                    <PlayIcon size={14} /> Play
                  </button>
                )}

                {onShuffle && (
                  <button
                    type="button"
                    onClick={onShuffle}
                    disabled={shuffleDisabled}
                    className="mw-btn-secondary"
                    title="Shuffle Play"
                    aria-label="Shuffle Play"
                  >
                    <ShuffleIcon size={16} /> Shuffle
                  </button>
                )}

                {onEdit && (
                  <button
                    ref={editButtonRef}
                    onClick={handleEditClick}
                    className="w-10 h-10 rounded-full bg-[var(--color-bg)] border-2 border-[var(--color-muted)] text-[var(--color-dark)] hover:bg-[var(--color-muted)]/20 active:scale-95 transition-all flex items-center justify-center shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)]"
                    title="Edit Playlist"
                    aria-label="Edit Playlist"
                  >
                    <EditIcon size={16} />
                  </button>
                )}

                {onRemove && (
                  <button
                    onClick={onRemove}
                    className="w-10 h-10 rounded-full bg-[var(--color-bg)] border-2 border-[var(--color-muted)] text-[var(--color-dark)] hover:bg-[var(--color-muted)]/20 active:scale-95 transition-all flex items-center justify-center shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)]"
                    title="Delete Playlist"
                    aria-label="Delete Playlist"
                  >
                    <TrashIcon size={16} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {isMobile && (
        <ResponsiveSheet
          open={isActionsOpen}
          onOpenChange={setIsActionsOpen}
          title={
            <div className="flex items-center gap-3 min-w-0">
              <PlaylistCover
                images={coverUrl ? [coverUrl] : []}
                tracks={tracks}
                size={40}
                className="w-10 h-10 rounded-[var(--radius-thumb)] overflow-hidden shrink-0 border border-[var(--color-muted)]/40"
              />
              <div className="min-w-0 flex-1">
                <div className="font-pixel text-[length:var(--text-mobile-base)] font-semibold text-[var(--color-dark)] truncate">
                  {playlist.name}
                </div>
                <div className="font-pixel text-[length:var(--text-mobile-sm)] font-normal text-[var(--color-text-muted)]">
                  {formatCount(trackCount, 'song')}
                </div>
              </div>
            </div>
          }
          breakpoint="lg"
          backdropClassName="lg:hidden bg-black/45 backdrop-blur-xs"
          popupClassName="lg:hidden rounded-t-3xl border-t-2 border-x-2 border-b-0 border-[var(--color-muted)] bg-[var(--color-bg)] shadow-[0_-12px_36px_rgba(32,35,63,0.2)]"
          headerClassName="pt-2.5 pb-2.5 px-4 border-b border-[var(--color-muted)]/40 bg-white/75"
          titleClassName="min-w-0 flex-1"
          bodyClassName="p-3 flex flex-col gap-1"
        >
          {tracks.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setIsActionsOpen(false);
                const deviceId = useSpotifyPlayerStore.getState().deviceId;
                void queueTracksBatchWithUndo(tracks, playlist.uri, deviceId);
              }}
              className="w-full min-h-[48px] px-4 rounded-xl flex items-center gap-3 text-left font-pixel text-[length:var(--text-mobile-base)] font-medium text-[var(--color-dark)] hover:bg-[var(--color-light)] active:bg-[var(--color-light)] transition-colors"
            >
              <QueueIcon size={18} />
              <span>Add to queue</span>
            </button>
          )}
          {onEdit && (
            <button
              ref={editButtonRef}
              type="button"
              onClick={(e) => {
                setIsActionsOpen(false);
                handleEditClick(e);
              }}
              className="w-full min-h-[48px] px-4 rounded-xl flex items-center gap-3 text-left font-pixel text-[length:var(--text-mobile-base)] font-medium text-[var(--color-dark)] hover:bg-[var(--color-light)] active:bg-[var(--color-light)] transition-colors"
            >
              <EditIcon size={18} />
              <span>Edit playlist</span>
            </button>
          )}
          {onRemove && (
            <>
              <div className="my-1 border-t border-[var(--color-muted)]/40" aria-hidden="true" />
              <button
                type="button"
                onClick={() => {
                  setIsActionsOpen(false);
                  onRemove();
                }}
                className="w-full min-h-[48px] px-4 rounded-xl flex items-center gap-3 text-left font-pixel text-[length:var(--text-mobile-base)] font-medium text-red-600 hover:bg-red-50 active:bg-red-50 transition-colors"
              >
                <TrashIcon size={18} />
                <span>Delete playlist</span>
              </button>
            </>
          )}
        </ResponsiveSheet>
      )}
    </div>
  );
}
