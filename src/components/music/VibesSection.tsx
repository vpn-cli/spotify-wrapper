import React, { useState, useMemo, useRef } from 'react';
import { useTopTracks, useTopArtists } from '@/hooks/useSpotify';
import { TrackList } from './TrackList';
import { MediaRow } from './MediaRow';
import { SectionHeader } from './SectionHeader';
import { SegmentedControl, timeRangeIndex } from './SegmentedControl';
import { pickImage } from '@/lib/spotify/images';
import { ChevronLeftIcon, PlayIcon } from './icons';
import { PlaylistCover } from './PlaylistCover';
import { CushionCover } from './CushionShape';
import { MorphArtwork } from './motion/MorphArtwork';
import { formatCount } from '@/lib/plural';
import { formatDuration } from '@/lib/duration';
import { MobileDetailHeader } from './MobileDetailHeader';
import { useIsBelowBreakpoint } from '@/hooks/useIsBelowBreakpoint';
import { rememberPreview } from './detailPreview';
import { Arrive, arriveItem, arriveLines, CardsLoading, Swap, useArrival, useCameBack, useKept } from './pageMotion';
import { makeMorphId, morphStore } from '@/lib/motion/morphStore';
import { prefetchArtistDetail, useOptionalQueryClient } from '@/lib/motion/prefetchDetail';
import { useButtonTapRecovery, useDelegatedTapRecovery } from '@/lib/motion/tapRecovery';

interface VibesSectionProps {
  selectedVibeId?: string | null;
  onOpenVibe?: (id: string, sourceElement?: HTMLElement | null) => void;
  onBackFromVibe?: () => void;
  onPlayTrack: (uri: string, contextUri?: string, trackObj?: any, list?: any[]) => void;
  onPlayTracks: (uris: string[], tracks?: any[]) => void;
  onAddToQueue: (track: any, contextUri?: string) => void;
  onAddToPlaylist: (uri: string) => void;
  onClickArtist: (id: string, sourceElement?: HTMLElement | null) => void;
  onAddMemory: (entity: any, type: 'track' | 'artist' | 'playlist') => void;
  rateLimitTimer: number | null;
}

type TimeRange = 'short_term' | 'medium_term' | 'long_term';

interface VibeCategory {
  id: string;
  label: string;
  count: number;
  artists: any[];
  tracks: any[];
}

export function VibesSection({
  selectedVibeId: controlledVibeId, onOpenVibe, onBackFromVibe,
  onPlayTrack, onPlayTracks, onAddToQueue, onAddToPlaylist, onClickArtist, onAddMemory, rateLimitTimer,
}: VibesSectionProps) {
  const queryClient = useOptionalQueryClient();
  const [timeRange, setTimeRange] = useState<TimeRange>('medium_term');
  const [localSelectedVibeId, setLocalSelectedVibeId] = useState<string | null>(null);
  const selectedVibeId = controlledVibeId !== undefined ? controlledVibeId : localSelectedVibeId;
  const openVibeDetail = (id: string, sourceEl?: HTMLElement | null) => {
    if (onOpenVibe) onOpenVibe(id, sourceEl);
    else setLocalSelectedVibeId(id);
  };
  const closeVibeDetail = () => {
    if (onBackFromVibe) onBackFromVibe();
    else setLocalSelectedVibeId(null);
  };
  const isMobile = useIsBelowBreakpoint('lg');
  const { buttonRef: backVibeRef, handleClick: handleBackVibeClick } = useButtonTapRecovery(() => closeVibeDetail());
  const vibesGridRef = useRef<HTMLDivElement>(null);
  const { consumeClick: consumeVibeClick } = useDelegatedTapRecovery<string>({
    containerRef: vibesGridRef,
    getKey: (target) => {
      // The Play button lies beside this one, so a tap on Play does not match.
      const openButton = target?.closest<HTMLElement>('[data-vibe-card-id]');
      const vid = openButton?.dataset.vibeCardId;
      return openButton && vid ? { key: vid, element: openButton } : null;
    },
    onRecover: (vid, element) => {
      openVibeDetail(vid, element);
    },
  });

  // Use limit 50 to get a good dataset for deriving vibes
  const { data: loadedTracks, isLoading: isTopTracksLoading, isError: isTopTracksError, error: topTracksError } = useTopTracks(timeRange, { enabled: true, limit: 50 });
  const { data: loadedArtists, isLoading: isTopArtistsLoading, isError: isTopArtistsError, error: topArtistsError } = useTopArtists(timeRange, { enabled: true, limit: 50 });
  // The old vibes stay while the ones of a new time range load.
  const shown = useKept(loadedTracks && loadedArtists ? { tracks: loadedTracks, artists: loadedArtists } : undefined, timeRange);
  const topTracks = shown.value?.tracks;
  const topArtists = shown.value?.artists;

  const vibeCategories = useMemo(() => {
    if (!topArtists || !topTracks) return [];
    
    const genreMap = new Map<string, { count: number, artists: any[], tracks: any[] }>();
    let hasAnyGenres = false;
    
    topArtists.forEach((artist: any) => {
      if (artist.genres && Array.isArray(artist.genres) && artist.genres.length > 0) {
        hasAnyGenres = true;
        artist.genres.forEach((g: string) => {
          const id = g;
          if (!genreMap.has(id)) {
            genreMap.set(id, { count: 0, artists: [], tracks: [] });
          }
          const entry = genreMap.get(id)!;
          entry.count += 1;
          entry.artists.push(artist);
        });
      }
    });

    if (hasAnyGenres) {
      topTracks.forEach((track: any) => {
        if (track.artists && Array.isArray(track.artists)) {
          track.artists.forEach((trackArtist: any) => {
            const fullArtist = topArtists.find((a: any) => a.id === trackArtist.id);
            if (fullArtist && fullArtist.genres) {
              fullArtist.genres.forEach((g: string) => {
                const entry = genreMap.get(g);
                if (entry) {
                  if (!entry.tracks.find(t => t.id === track.id)) {
                    entry.tracks.push(track);
                  }
                }
              });
            }
          });
        }
      });
      
      const sorted = Array.from(genreMap.entries())
        .map(([id, data]) => ({ 
          id, 
          label: id.toUpperCase(), 
          count: data.count, 
          artists: data.artists, 
          tracks: data.tracks 
        }))
        .sort((a, b) => b.count !== a.count ? b.count - a.count : b.tracks.length - a.tracks.length);
        
      return sorted.slice(0, 10);
    }

    // FALLBACK: If Spotify did not provide genres, generate Vibes from track data (Decades & Popularity)
    const fallbackMap = new Map<string, { count: number, artists: any[], tracks: any[] }>();
    
    const getDecade = (dateStr?: string) => {
      if (!dateStr || dateStr.length < 4) return null;
      const year = parseInt(dateStr.substring(0, 4));
      if (isNaN(year)) return null;
      const decade = Math.floor(year / 10) * 10;
      return `${decade}s`;
    };

    topTracks.forEach((track: any) => {
      const labels: string[] = [];
      
      // Decade Vibe
      const decade = getDecade(track.album?.release_date);
      if (decade) {
        labels.push(`${decade} MUSIC`);
      }

      // Popularity Vibe
      if (typeof track.popularity === 'number') {
        if (track.popularity >= 80) labels.push('MAINSTREAM HITS');
        else if (track.popularity < 40) labels.push('HIDDEN GEMS');
      }

      labels.forEach(label => {
        if (!fallbackMap.has(label)) {
          fallbackMap.set(label, { count: 0, artists: [], tracks: [] });
        }
        const entry = fallbackMap.get(label)!;
        entry.count += 1;
        if (!entry.tracks.find(t => t.id === track.id)) {
          entry.tracks.push(track);
        }
        if (track.artists) {
          track.artists.forEach((a: any) => {
            const fullArtist = topArtists.find((ta: any) => ta.id === a.id) || a;
            if (!entry.artists.find(ea => ea.id === a.id)) {
              entry.artists.push(fullArtist);
            }
          });
        }
      });
    });

    const fallbackSorted = Array.from(fallbackMap.entries())
      .map(([id, data]) => ({
        id,
        label: id,
        count: data.count,
        artists: data.artists,
        tracks: data.tracks
      }))
      .sort((a, b) => b.tracks.length - a.tracks.length);

    return fallbackSorted.slice(0, 10);
  }, [topArtists, topTracks]);

  const selectedVibe = useMemo(() => {
    return vibeCategories.find(v => v.id === selectedVibeId) || null;
  }, [vibeCategories, selectedVibeId]);
  const ownId = selectedVibe?.id;
  const cameBack = useCameBack(ownId);
  const isArriving = useArrival(true, ownId);
  const isArrivingCards = useArrival(vibeCategories.length > 0, ownId);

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

  if (selectedVibe) {
    const selectedVibeCoverUrls = selectedVibe.tracks
      .map((t: any) => t.album?.images?.[0]?.url || t.album?.images?.[0])
      .filter(Boolean);

    return (
      <div className={`flex flex-col pb-6 ${cameBack ? 'pg-return' : ''}`}>
        {isMobile ? (
          <MobileDetailHeader
            backLabel="Back to Vibes"
            onBack={closeVibeDetail}
            morphKind="vibe"
            morphEntityId={selectedVibe.id}
            coverSlot={<PlaylistCover images={selectedVibeCoverUrls} size={200} />}
            title={selectedVibe.label}
            metaLine={[
              formatCount(selectedVibe.tracks.length, 'song'),
              formatCount(selectedVibe.artists.length, 'artist'),
              formatDuration(selectedVibe.tracks.reduce((ms: number, t) => ms + (t?.duration_ms || 0), 0)) || null,
            ].filter(Boolean).join(', ')}
            onPlay={() => selectedVibe.tracks.length > 0 && onPlayTracks(selectedVibe.tracks.map(t => t.uri), selectedVibe.tracks)}
            playDisabled={selectedVibe.tracks.length === 0}
            playAriaLabel="Play vibe"
            onShuffle={() => {
              if (selectedVibe.tracks.length > 0) {
                const shuffled = [...selectedVibe.tracks].sort(() => Math.random() - 0.5);
                onPlayTracks(shuffled.map(t => t.uri), shuffled);
              }
            }}
            shuffleDisabled={selectedVibe.tracks.length === 0}
          />
        ) : (
          <>
            <div className="flex items-center justify-between mb-4 shrink-0">
              <button 
                ref={backVibeRef}
                type="button"
                onClick={handleBackVibeClick}
                className="pg-back text-meta text-[var(--color-dark)] hover:text-[var(--color-dark)] cursor-pointer font-pixel font-bold tracking-wide flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-dark)] rounded-lg min-h-[24px] px-2 py-1"
              >
                <ChevronLeftIcon size={14} /> Back to Vibes
              </button>
            </div>
            
            <div className="mw-panel mb-6 shrink-0 flex flex-col sm:flex-row lg:max-xl:flex-col items-center sm:items-start gap-6 lg:max-xl:gap-4 shadow-sm">
              <MorphArtwork
                kind="vibe"
                entityId={selectedVibe.id}
                isTarget
                className="mw-photo-print w-40 h-40 rounded-xl overflow-hidden shrink-0"
              >
                <PlaylistCover images={selectedVibeCoverUrls} size={160} />
              </MorphArtwork>

              <div {...arriveLines(isArriving)} className="pg-lines flex-1 min-w-0 flex flex-col justify-center text-left w-full">
                <span className="font-pixel text-caption font-bold tracking-wider text-[var(--color-text-muted)] uppercase mb-1">
                  VIBE
                </span>
                <h2
                  className="font-pixel text-heading sm:text-display lg:max-xl:text-heading font-bold text-[var(--color-dark)] line-clamp-2 break-words mb-1.5"
                  title={selectedVibe.label}
                >
                  {selectedVibe.label}
                </h2>
                <div className="font-pixel text-caption text-[var(--color-dark)] font-medium opacity-80 flex items-center justify-start gap-1.5 flex-wrap">
                  <span>{selectedVibe.artists.length} {selectedVibe.artists.length === 1 ? 'Top Artist' : 'Top Artists'}</span>
                  <span>•</span>
                  <span>{selectedVibe.tracks.length} {selectedVibe.tracks.length === 1 ? 'Top Track' : 'Top Tracks'}</span>
                </div>
                <div className="flex items-center justify-start gap-3 mt-4 flex-wrap">
                  <button 
                    type="button"
                    data-haptic="tap"
                    onClick={() => selectedVibe.tracks.length > 0 && onPlayTracks(selectedVibe.tracks.map(t => t.uri), selectedVibe.tracks)}
                    disabled={selectedVibe.tracks.length === 0}
                    className="mw-btn-primary"
                  >
                    <PlayIcon size={14} />
                    <span>Play Vibe</span>
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        <Arrive ready ownId={selectedVibe.id}>
        <div className="flex flex-col gap-[var(--mobile-section-gap)] lg:gap-6">
          {selectedVibe.artists.length > 0 && (
            <section>
              <SectionHeader title="Vibe Artists" headingTag="h3" tape titleClassName="text-[length:var(--text-mobile-lg)] lg:text-title" className="lg:!mb-3" />
              <div className="mw-song-rows mw-paper-cards grid grid-cols-1 md:grid-cols-2 lg:max-xl:grid-cols-1 gap-x-3 lg:gap-y-3">
                {selectedVibe.artists.map((artist, idx) => (
                  <MediaRow 
                    key={artist.id} 
                    title={artist.name}
                    subtitle="Artist"
                    imageUrl={pickImage(artist.images, 48)}
                    imageShape="circle"
                    imageSize={48}
                    morphKind="artist"
                    morphEntityId={artist.id}
                    morphOrigin="vibe-detail"
                    morphIndex={idx}
                    onPointerDown={() => prefetchArtistDetail(queryClient, artist.id, pickImage(artist.images, 48))}
                    onClick={(e) => {
                      rememberPreview('artist', artist);
                      onClickArtist(artist.id, e?.currentTarget);
                    }} 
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
            </section>
          )}

          {selectedVibe.tracks.length > 0 && (
            <section>
              <SectionHeader title="Vibe Tracks" headingTag="h3" tape titleClassName="text-[length:var(--text-mobile-lg)] lg:text-title" className="lg:!mb-3" />
              <TrackList 
                tracks={selectedVibe.tracks} 
                onPlayTrack={(uri, contextUri, trackObj) => {
                  const track = trackObj || selectedVibe.tracks.find((t: any) => t.uri === uri);
                  onPlayTrack(uri, contextUri, track, selectedVibe.tracks);
                }} 
                onAddToQueue={(trackOrUri) => {
                  const track = typeof trackOrUri === 'object' ? trackOrUri : selectedVibe.tracks.find((t: any) => t.uri === trackOrUri);
                  onAddToQueue(track || trackOrUri);
                }} 
                onAddToPlaylist={onAddToPlaylist} 
                onAddMemory={(track) => onAddMemory(track, 'track')}
              />
            </section>
          )}
        </div>
        </Arrive>
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-[var(--mobile-section-gap)] lg:gap-6 pb-6 ${cameBack ? 'pg-return' : ''}`}>
      <section className="flex flex-col">
        <SectionHeader
          title="Your top vibes"
          tape
          className={arriveItem(isArriving, 0).className}
          sticker="r2c3"
          subtitle="Based on your top artists' genres in the selected time range."
          actions={
            <SegmentedControl
              value={timeRange}
              onChange={(val) => setTimeRange(val as TimeRange)}
              ariaLabel="Vibes time range"
            />
          }
        />

        {isTopArtistsError ? renderError(topArtistsError, 'DATA') :
         isTopTracksError ? renderError(topTracksError, 'DATA') :
         !shown.value && (isTopArtistsLoading || isTopTracksLoading) ? (
           <CardsLoading
             label="Loading vibes"
             className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(170px,1fr))] lg:max-xl:grid-cols-2 gap-x-4 gap-y-5 pt-1"
           />
         ) :
         vibeCategories.length > 0 ? (
           <Swap at={timeRangeIndex(shown.choice)} isBusy={shown.isOld}>
           <div
             ref={vibesGridRef}
             className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(170px,1fr))] lg:max-xl:grid-cols-2 gap-x-4 gap-y-5 pt-1"
           >
             {vibeCategories.map((vibe, idx) => {
               const artistCount = vibe.artists.length;
               const trackCount = vibe.tracks.length;
               const artistText = `${artistCount} ${artistCount === 1 ? 'artist' : 'artists'}`;
               const trackText = `${trackCount} ${trackCount === 1 ? 'track' : 'tracks'}`;
               const countLabel = `${artistText} · ${trackText}`;

               const coverUrls = vibe.tracks
                 .map((t: any) => t.album?.images?.[0]?.url || t.album?.images?.[0])
                 .filter(Boolean);

               return (
                   <div key={vibe.id} data-testid="vibe-card" {...arriveItem(isArrivingCards, idx + 1, 'mw-card mw-sticker-card group select-none rounded-[var(--radius-card)] bg-transparent border-0 overflow-visible')}>
                   <button
                   type="button"
                   data-vibe-card-id={vibe.id}
                   onPointerDown={() => {
                     const vibeMorphId = makeMorphId('vibe', vibe.id, 'vibes-grid');
                     morphStore.setActive(vibeMorphId, 'vibe', vibe.id);
                   }}
                   onClick={(e) => {
                     if (!consumeVibeClick(vibe.id)) return;
                     openVibeDetail(vibe.id, e.currentTarget);
                   }}
                   data-cursor="music"
                   className="w-full h-full flex flex-col items-start text-left cursor-pointer select-none rounded-[var(--radius-card)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-dark)]"
                   aria-label={`Open vibe ${vibe.label}`}
                 >
                   {/* The cover is a cushion sticker, as the playlist cards on Home (round 4b) */}
                   <div className="mw-sticker-card-cover relative w-full aspect-square shrink-0">
                     <MorphArtwork
                       kind="vibe"
                       entityId={vibe.id}
                       morphId={makeMorphId('vibe', vibe.id, 'vibes-grid')}
                       className="w-full h-full"
                     >
                       <CushionCover sticker className="bg-[var(--color-light)]">
                       {coverUrls.length >= 4 ? (
                         <div className="w-full h-full grid grid-cols-2 grid-rows-2">
                           {coverUrls.slice(0, 4).map((src: any, idx: number) => (
                             <img key={idx} src={typeof src === 'string' ? src : src.url} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                           ))}
                         </div>
                       ) : coverUrls.length > 0 ? (
                         <img src={typeof coverUrls[0] === 'string' ? coverUrls[0] : coverUrls[0].url} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                       ) : (
                         <div className="w-full h-full bg-[var(--color-muted)]/20 flex items-center justify-center text-[var(--color-dark)] font-bold text-caption">♪</div>
                       )}
                       </CushionCover>
                     </MorphArtwork>
                   </div>

                   {/* Name & counts with 12px padding; name clamps to 2 lines */}
                   <div className="pt-2.5 px-1 w-full flex flex-col">
                     <span
                       className="font-pixel text-body font-bold text-[var(--color-dark)] mb-1 mw-card-title line-clamp-2 w-full"
                       style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
                     >
                       {vibe.label}
                     </span>
                     <span className="font-pixel text-caption text-[var(--color-dark)] font-medium opacity-80">
                       {countLabel}
                     </span>
                   </div>
                 </button>

                 {/* Play lies over the cover, beside the Open button and not inside it. Its layer has the
                     size and the hover lift of the cover. */}
                 {vibe.tracks.length > 0 && (
                   <div className="mw-sticker-card-cover absolute inset-x-0 top-0 aspect-square pointer-events-none">
                     <button
                       type="button"
                       data-haptic="tap"
                       onClick={() => onPlayTracks(vibe.tracks.map((t: any) => t.uri), vibe.tracks)}
                       className="mw-card-play pointer-events-auto absolute bottom-4 right-4 lg:bottom-5 lg:right-5"
                       aria-label={`Play ${vibe.label} vibe`}
                     >
                       <PlayIcon size={16} className="ml-0.5" />
                     </button>
                   </div>
                 )}
                 </div>
               );
             })}
           </div>
           </Swap>
         ) : (
           <div className="text-[var(--color-dark)] font-pixel text-caption font-medium px-1">No vibes found. Listen to more music!</div>
         )
        }
      </section>
    </div>
  );
}
