import React from 'react';
import { MediaRow } from './MediaRow';
import { MobileListRow } from './MobileListRow';
import { pickImage } from '@/lib/spotify/images';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useIsBelowBreakpoint } from '@/hooks/useIsBelowBreakpoint';
import { useMobileTrackActionsStore } from '@/store/mobileTrackActionsStore';
import { preloadResponsiveSheet } from '@/components/ui/ResponsiveSheet';
import { formatAgo } from '@/lib/relativeTime';
import { formatTime } from './playback/playbackHelpers';

export interface TrackRowProps {
  index?: number;
  track: any;
  onPlay: (uri: string, contextUri?: string, trackObj?: any) => void;
  onAddToQueue?: (track: any) => void;
  onAddToPlaylist?: (uri: string) => void;
  onRemoveFromPlaylist?: (uri: string) => void;
  onAddMemory?: (track: any) => void;
  variant?: 'default' | 'compact';
  hideCover?: boolean;
  className?: string;
}

export const TrackRow = React.memo(function TrackRow({
  index,
  track,
  onPlay,
  onAddToQueue,
  onAddToPlaylist,
  onRemoveFromPlaylist,
  onAddMemory,
  variant = 'default',
  hideCover = false,
  className = '',
}: TrackRowProps) {
  const isCompact = variant === 'compact';
  const imageSize = 48;
  const imageUrl = pickImage(track?.album?.images, imageSize);
  const artistNames = track?.artists?.map((a: any) => a.name).join(', ') || 'Unknown artist';

  const accountTier = useSpotifyPlayerStore((s) => s.accountTier);
  const isFree = accountTier === 'free';
  const isMobile = useIsBelowBreakpoint('lg');

  const hasActions = Boolean(onAddToPlaylist || onRemoveFromPlaylist || (onAddToQueue && !isFree) || onAddMemory);

  if (isMobile) {
    // A recently played song (_playedAt, as Home sets it) shows "Artist · 4:21 · 3h ago" (PR-12).
    const subtitle = track?._playedAt
      ? [artistNames, formatTime(track.duration_ms), formatAgo(track._playedAt)].filter(Boolean).join(' · ')
      : artistNames;
    return (
      <MobileListRow
        title={track.name}
        trackUri={track.uri}
        subtitle={subtitle}
        imageUrl={hideCover ? undefined : imageUrl}
        hideCover={hideCover}
        imageShape="rounded"
        onClick={() => onPlay(track.uri, undefined, track)}
        onAddToQueue={onAddToQueue && !isFree ? () => onAddToQueue(track) : undefined}
        onAddToPlaylist={onAddToPlaylist ? () => onAddToPlaylist(track.uri) : undefined}
        className={className}
        onLongPress={
          hasActions
            ? () => {
                void preloadResponsiveSheet();
                useMobileTrackActionsStore.getState().openTrackActions({
                  track,
                  onAddToQueue,
                  onAddToPlaylist,
                  onRemoveFromPlaylist,
                  onAddMemory,
                });
              }
            : undefined
        }
      />
    );
  }

  const actions = hasActions ? (
    <>
      {onAddToPlaylist && (
        <button
          type="button"
          onClick={() => onAddToPlaylist(track.uri)}
          className="mw-btn p-1.5 sm:p-2 w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center text-[var(--color-dark)] shrink-0 rounded-full hover:bg-[var(--color-light)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)]"
          title="Add to Playlist"
          aria-label={`Add ${track.name} to playlist`}
        >
          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
            <path d="M14 10H2v2h12v-2zm0-4H2v2h12V6zm4 8v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zM2 16h8v-2H2v2z" />
          </svg>
        </button>
      )}

      {onRemoveFromPlaylist && (
        <button
          type="button"
          onClick={() => onRemoveFromPlaylist(track.uri)}
          data-haptic="warning"
          className="mw-btn p-1.5 sm:p-2 w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center text-[var(--color-dark)] shrink-0 rounded-full hover:bg-[var(--color-light)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)]"
          title="Remove from Playlist"
          aria-label={`Remove ${track.name} from playlist`}
        >
          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
            <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" />
          </svg>
        </button>
      )}

      {onAddToQueue && !isFree && (
        <button
          type="button"
          onClick={() => onAddToQueue(track)}
          className="mw-btn p-1.5 sm:p-2 w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center text-[var(--color-dark)] shrink-0 rounded-full hover:bg-[var(--color-light)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)]"
          title="Add to Queue"
          aria-label={`Add ${track.name} to queue`}
        >
          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
            <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
          </svg>
        </button>
      )}

      {onAddMemory && (
        <button
          type="button"
          onClick={() => onAddMemory(track)}
          className="mw-btn p-1.5 sm:p-2 w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center text-[var(--color-dark)] shrink-0 rounded-full hover:bg-[var(--color-light)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)]"
          title="Add Memory"
          aria-label={`Add memory for ${track.name}`}
        >
          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
            <path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z" />
          </svg>
        </button>
      )}
    </>
  ) : null;

  return (
    <MediaRow
      title={track.name}
      trackUri={track.uri}
      subtitle={artistNames}
      imageUrl={imageUrl}
      imageShape="rounded"
      imageSize={imageSize}
      rank={index !== undefined && !isCompact ? index + 1 : undefined}
      duration={track.duration_ms}
      onClick={() => onPlay(track.uri, undefined, track)}
      actions={actions}
      actionsVisibility="hover"
    />
  );
});

TrackRow.displayName = 'TrackRow';
