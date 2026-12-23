import React, { useState, useMemo } from 'react';
import NumberFlow, { NumberFlowGroup } from '@number-flow/react';
import { useTopTracks, useTopArtists } from '@/hooks/useSpotify';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { TrackList } from './TrackList';
import { MediaRow } from './MediaRow';
import { pickImage } from '@/lib/spotify/images';
import { prefetchArtistDetail, useOptionalQueryClient } from '@/lib/motion/prefetchDetail';
import { SectionHeader } from './SectionHeader';
import { PlayIcon } from './icons';

interface FrequenciesSectionProps {
  onPlayTrack: (uri: string, contextUri?: string, track?: any, list?: any[]) => void;
  onPlayTracks: (uris: string[], tracks?: any[]) => void;
  onAddToQueue: (uri: string) => void;
  onAddToPlaylist: (uri: string) => void;
  onClickArtist: (id: string, sourceElement?: HTMLElement | null) => void;
  onAddMemory: (entity: any, type: 'track' | 'artist' | 'playlist') => void;
  rateLimitTimer: number | null;
}

type TimeRange = 'short_term' | 'medium_term' | 'long_term';

export function FrequenciesSection({
  onPlayTrack,
  onPlayTracks,
  onAddToQueue,
  onAddToPlaylist,
  onClickArtist,
  onAddMemory,
  rateLimitTimer
}: FrequenciesSectionProps) {
  const queryClient = useOptionalQueryClient();
  const prefersReducedMotion = usePrefersReducedMotion();
  const [timeRange, setTimeRange] = useState<TimeRange>('medium_term');

  // Request slightly more items to generate better insights
  const { data: topTracks, isLoading: isTopTracksLoading, isError: isTopTracksError, error: topTracksError } = useTopTracks(timeRange, { enabled: true, limit: 20 });
  const { data: topArtists, isLoading: isTopArtistsLoading, isError: isTopArtistsError, error: topArtistsError } = useTopArtists(timeRange, { enabled: true, limit: 20 });

  // Compute metrics based strictly on returned data
  const metrics = useMemo(() => {
    if (!topTracks || topTracks.length === 0) return null;

    const artistCounts = new Map<string, { count: number, name: string }>();
    let uniqueArtists = 0;
    let multiArtistTrackCount = 0;

    topTracks.forEach((track: any) => {
      if (track.artists && track.artists.length > 0) {
        if (track.artists.length > 1) {
          multiArtistTrackCount++;
        }
        track.artists.forEach((artist: any) => {
          if (!artistCounts.has(artist.id)) {
            artistCounts.set(artist.id, { count: 0, name: artist.name });
            uniqueArtists++;
          }
          artistCounts.get(artist.id)!.count++;
        });
      }
    });

    let maxArtistTrackCount = 0;
    artistCounts.forEach((data) => {
      if (data.count > maxArtistTrackCount) {
        maxArtistTrackCount = data.count;
      }
    });

    const tiedArtists: string[] = [];
    if (maxArtistTrackCount > 0) {
      artistCounts.forEach((data) => {
        if (data.count === maxArtistTrackCount) {
          tiedArtists.push(data.name);
        }
      });
    }

    let mostTracksArtistName = 'None';
    if (tiedArtists.length === 1) {
      mostTracksArtistName = tiedArtists[0];
    } else if (tiedArtists.length > 1) {
      mostTracksArtistName = `${tiedArtists.slice(0, 2).join(', ')} tied`;
    }

    const mostTracksTooltip =
      tiedArtists.length > 1
        ? `${tiedArtists.join(', ')} (${maxArtistTrackCount} tracks each)`
        : tiedArtists[0] || 'None';

    return {
      uniqueArtists,
      mostTracksArtist: {
        name: mostTracksArtistName,
        count: maxArtistTrackCount,
        tooltip: mostTracksTooltip
      },
      multiArtistTrackCount,
      totalTracks: topTracks.length
    };
  }, [topTracks]);

  const renderError = (error: any, label: string) => {
    if (error?.status === 429) {
      return (
        <div className="flex items-center justify-center h-16 text-[var(--color-dark)] font-pixel text-caption font-medium text-center px-4 mb-4 border border-[var(--color-dark)]/30 rounded-xl bg-[var(--color-dark)]/5">
          {label} RATE LIMITED.<br/>WAIT {rateLimitTimer || (error?.retryAfter ?? 60)} SECONDS.
        </div>
      );
    }
    return (
      <div className="flex items-center justify-center h-16 text-[var(--color-dark)] font-pixel text-caption font-medium text-center px-4 mb-4 border border-[var(--color-dark)]/30 rounded-xl bg-[var(--color-dark)]/5">
        Failed to load {label}
      </div>
    );
  };

  const renderLoading = (label: string) => (
    <div className="flex items-center justify-center h-16 text-[var(--color-dark)] font-pixel text-caption font-medium mb-4 animate-pulse">
      Loading {label}…
    </div>
  );

  return (
    <div className="flex flex-col gap-[var(--mobile-section-gap)] lg:gap-6 pb-6">
      
      {/* Time Range Segmented Control (3 equal pills) */}
      <div className="grid grid-cols-3 gap-1 bg-[var(--color-light)] p-1 rounded-xl shrink-0 border border-[var(--color-muted)]/40">
        {[
          { id: 'short_term', label: 'Short term', range: '~4 weeks' },
          { id: 'medium_term', label: 'Medium term', range: '~6 months' },
          { id: 'long_term', label: 'Long term', range: '~1 year' }
        ].map((range) => (
          <button
            key={range.id}
            onClick={() => setTimeRange(range.id as TimeRange)}
            className={`w-full font-pixel py-2 px-1 rounded-lg transition-all flex flex-col items-center justify-center text-center min-h-[44px] ${
              timeRange === range.id 
                ? 'bg-[var(--color-vibrant)] text-[var(--on-vibrant)] shadow-xs' 
                : 'text-[var(--color-dark)] hover:bg-white/50 active:scale-95'
            }`}
          >
            <span className="text-[12px] font-bold leading-tight whitespace-nowrap">{range.label}</span>
            <span className="text-[10px] font-normal leading-tight opacity-85 whitespace-nowrap mt-0.5">{range.range}</span>
          </button>
        ))}
      </div>

      {/* Listening Patterns / Summary (3 stat tiles, no outer box) */}
      <section>
        {/* The shared context (PR-17) is one line under the title, above the tiles. */}
        <SectionHeader
          title="Listening Profile"
          tape
          sticker="r1c3"
          stickerSize={48}
          titleClassName="text-[length:var(--text-mobile-lg)] lg:text-heading"
          subtitle={metrics && !isTopTracksLoading && !isTopTracksError ? `From your top ${metrics.totalTracks} tracks` : undefined}
          className="!mb-4"
        />
        {isTopTracksLoading ? (
          renderLoading('profile')
        ) : isTopTracksError ? (
          renderError(topTracksError, 'profile')
        ) : metrics ? (
          <div>
            <NumberFlowGroup>
              <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                <div
                  data-testid="stat-tile"
                  className="mw-paper-note relative rounded-[12px] px-2 pt-4 pb-3 sm:px-4 sm:pt-5 sm:pb-4 flex flex-col items-center justify-center text-center"
                >
                  <span aria-hidden="true" className="mw-deck-tape absolute -top-1.5 left-1/2 -translate-x-1/2 rounded-[2px]" />
                  <NumberFlow
                    value={metrics.uniqueArtists}
                    animated={!prefersReducedMotion}
                    respectMotionPreference
                    className="font-pixel text-[28px] leading-none font-bold text-[var(--color-dark)]"
                  />
                  <span className="font-pixel text-[12px] sm:text-[13px] font-semibold text-[var(--color-text-muted)] mt-1.5 leading-tight line-clamp-2">
                    Unique artists
                  </span>
                </div>

                <div
                  data-testid="stat-tile"
                  className="mw-paper-note relative rounded-[12px] px-2 pt-4 pb-3 sm:px-4 sm:pt-5 sm:pb-4 flex flex-col items-center justify-center text-center"
                >
                  <span aria-hidden="true" className="mw-deck-tape absolute -top-1.5 left-1/2 -translate-x-1/2 rounded-[2px]" />
                  <NumberFlow
                    value={metrics.multiArtistTrackCount}
                    animated={!prefersReducedMotion}
                    respectMotionPreference
                    className="font-pixel text-[28px] leading-none font-bold text-[var(--color-dark)]"
                  />
                  <span className="font-pixel text-[12px] sm:text-[13px] font-semibold text-[var(--color-text-muted)] mt-1.5 leading-tight line-clamp-2">
                    Collab tracks
                  </span>
                </div>

                <div
                  data-testid="stat-tile"
                  className="mw-paper-note relative rounded-[12px] px-2 pt-4 pb-3 sm:px-4 sm:pt-5 sm:pb-4 flex flex-col items-center justify-center text-center"
                >
                  <span aria-hidden="true" className="mw-deck-tape absolute -top-1.5 left-1/2 -translate-x-1/2 rounded-[2px]" />
                  <NumberFlow
                    value={metrics.mostTracksArtist.count > 0 ? metrics.mostTracksArtist.count : 0}
                    animated={!prefersReducedMotion}
                    respectMotionPreference
                    className="font-pixel text-[28px] leading-none font-bold text-[var(--color-dark)]"
                  />
                  <span
                    className="font-pixel text-[12px] sm:text-[13px] font-semibold text-[var(--color-text-muted)] mt-1.5 leading-tight line-clamp-2 max-w-full"
                    title={metrics.mostTracksArtist.tooltip}
                  >
                    {metrics.mostTracksArtist.name === 'None' ? 'Top artist' : `by ${metrics.mostTracksArtist.name}`}
                  </span>
                </div>
              </div>
            </NumberFlowGroup>
          </div>
        ) : (
          <div className="text-[var(--color-dark)] font-pixel text-caption font-medium px-1">Not enough data to compute profile.</div>
        )}
      </section>

      {/* Top Artists (MediaRow with ranks in 2 columns) */}
      <section>
        <SectionHeader
          title="Top Artists"
          tape
          sticker="r1c2"
          stickerSize={48}
          titleClassName="text-[length:var(--text-mobile-lg)] lg:text-heading"
        />
        {isTopArtistsError ? renderError(topArtistsError, 'TOP ARTISTS') :
         isTopArtistsLoading ? renderLoading('top artists') :
         topArtists && topArtists.length > 0 ? (
           <div className="mw-song-rows mw-paper-cards grid grid-cols-1 sm:grid-cols-2 lg:max-xl:grid-cols-1 gap-x-3 lg:gap-y-3">
             {topArtists.slice(0, 10).map((artist: any, idx: number) => (
               <MediaRow 
                 key={artist.id} 
                 rank={idx + 1}
                 title={artist.name} 
                 subtitle="Artist"
                 imageUrl={pickImage(artist.images, 48)}
                 imageShape="circle"
                 imageSize={48}
                 morphKind="artist"
                 morphEntityId={artist.id}
                 morphOrigin="frequencies"
                 morphIndex={idx}
                 onPointerDown={() => prefetchArtistDetail(queryClient, artist.id, pickImage(artist.images, 48))}
                 onClick={(e) => onClickArtist(artist.id, e?.currentTarget)}
                 actions={
                   onAddMemory ? (
                     <button
                       type="button"
                       onClick={() => onAddMemory(artist, 'artist')}
                       className="mw-btn p-2 text-[var(--color-dark)] shrink-0 rounded-full hover:bg-[var(--color-light)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-vibrant)]"
                       title="Add Memory"
                       aria-label={`Add memory for artist ${artist.name}`}
                     >
                       <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                         <path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z" />
                       </svg>
                     </button>
                   ) : undefined
                 }
               />
             ))}
           </div>
         ) : (
           <div className="text-[var(--color-dark)] font-pixel text-caption font-medium px-1">No top artists found.</div>
         )
        }
      </section>

      {/* Top Tracks (Play all aligned with heading, MediaRow with ranks via TrackList) */}
      <section>
        <SectionHeader
          title="Top Tracks"
          tape
          sticker="topTracks"
          stickerSize={48}
          titleClassName="text-[length:var(--text-mobile-lg)] lg:text-heading"
          actions={
            <button
              type="button"
              onClick={() => topTracks && onPlayTracks(topTracks.map((t: any) => t.uri), topTracks)}
              disabled={!topTracks || topTracks.length === 0}
              className="mw-btn-primary"
            >
              <PlayIcon size={14} />
              <span>Play all</span>
            </button>
          }
        />
        {isTopTracksError ? renderError(topTracksError, 'TOP TRACKS') :
         isTopTracksLoading ? renderLoading('top tracks') :
         topTracks && topTracks.length > 0 ? (
           <TrackList 
             tracks={topTracks.slice(0, 10)} 
             onPlayTrack={(uri, _contextUri, track) => onPlayTrack(uri, undefined, track, topTracks)} 
             onAddToQueue={onAddToQueue} 
             onAddToPlaylist={onAddToPlaylist} 
             onAddMemory={(track) => onAddMemory(track, 'track')}
           />
         ) : (
           <div className="text-[var(--color-dark)] font-pixel text-caption font-medium px-1">No top tracks found.</div>
         )
        }
      </section>

    </div>
  );
}
