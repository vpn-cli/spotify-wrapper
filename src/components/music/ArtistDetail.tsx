import React, { useEffect, useState } from 'react';
import { useArtist, useArtistAlbums, useArtistFeaturedTracks } from '@/hooks/useArtist';
import { ArtistHeader } from './ArtistHeader';
import { AlbumCard } from './AlbumCard';
import { shuffled } from './playback/queueOrder';
import { TrackList } from './TrackList';
import { SectionHeader } from './SectionHeader';
import { previewOf } from './detailPreview';
import { Arrive, RowsLoading, useCameBack } from './pageMotion';

/** The shared section heading on a strip of tape (title case, Home's size on phones), at every width. */
function ArtistSectionHeading({ title }: { title: string }) {
  return (
    <SectionHeader
      title={title}
      tape
      className="lg:!mb-0"
      titleClassName="text-[length:var(--text-mobile-lg)] lg:text-title"
    />
  );
}

interface ArtistDetailProps {
  artistId: string;
  onBack: () => void;
  onClickAlbum: (id: string, sourceElement?: HTMLElement | null) => void;
  onPlayTrack?: (uri: string, contextUri?: string, trackObj?: any, list?: any[]) => void;
  onAddToQueue?: (track: any, contextUri?: string) => void;
  onAddToPlaylist?: (uri: string) => void;
  onAddMemory?: (entity: any, type: 'track' | 'artist' | 'playlist') => void;
}

export function ArtistDetail({ artistId, onBack, onClickAlbum, onPlayTrack, onAddToQueue, onAddToPlaylist, onAddMemory }: ArtistDetailProps) {
  const { data: loadedArtist, isLoading: isLoadingArtist, isError: isArtistError, error: artistError } = useArtist(artistId);
  const { data: albumsData, isLoading: isLoadingAlbums, isError: isAlbumsError, error: albumsError } = useArtistAlbums(artistId);
  // The header shows at once with what the card knows.
  const artist = loadedArtist ?? (isLoadingArtist ? previewOf('artist', artistId) : undefined);
  const cameBack = useCameBack(artistId);
  const { data: featuredTracksData, isLoading: isLoadingFeaturedTracks, isError: isFeaturedTracksError, error: featuredTracksError } = useArtistFeaturedTracks(artist?.name);
  
  const [rateLimitTimer, setRateLimitTimer] = useState<number | null>(null);
  
  useEffect(() => {
    const aError = artistError as Record<string, unknown>;
    const alError = albumsError as Record<string, unknown>;
    const ftError = featuredTracksError as Record<string, unknown>;
    if (aError?.status === 429 && aError?.retryAfter && rateLimitTimer === null) {
      setRateLimitTimer(aError.retryAfter as number);
    } else if (alError?.status === 429 && alError?.retryAfter && rateLimitTimer === null) {
      setRateLimitTimer(alError.retryAfter as number);
    } else if (ftError?.status === 429 && ftError?.retryAfter && rateLimitTimer === null) {
      setRateLimitTimer(ftError.retryAfter as number);
    }
  }, [artistError, albumsError, featuredTracksError, rateLimitTimer]);

  useEffect(() => {
    if (rateLimitTimer === null || rateLimitTimer <= 0) return;
    const interval = setInterval(() => {
      setRateLimitTimer(prev => (prev && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [rateLimitTimer]);

  if (isArtistError && (artistError as Record<string, unknown>)?.status === 429) {
    return (
      <div className="flex flex-col h-full items-center justify-center">
        <div className="text-[var(--color-dark)] opacity-80 font-pixel text-caption text-center px-4">
          RATE LIMITED BY SPOTIFY.<br/>WAIT {rateLimitTimer || ((artistError as any)?.retryAfter ?? 60)} SECONDS.
        </div>
        <button onClick={onBack} className="mt-4 font-pixel text-[var(--color-muted)] text-meta">GO BACK</button>
      </div>
    );
  }

  if (isLoadingArtist && !artist) {
    return (
      <div className="flex flex-col h-full items-center justify-center">
        <div className="text-[var(--color-muted)] font-pixel text-caption animate-pulse">LOADING ARTIST…</div>
      </div>
    );
  }

  if (!artist) {
    return (
      <div className="flex flex-col h-full items-center justify-center">
        <div className="text-[var(--color-muted)] font-pixel text-caption">ARTIST NOT FOUND</div>
        <button onClick={onBack} className="mt-4 font-pixel text-[var(--color-muted)] text-meta">GO BACK</button>
      </div>
    );
  }

  const items = albumsData?.items || [];
  
  // Deduplicate by name (sometimes API returns same album from different regions)
  const uniqueItems = items.reduce((acc: any[], item: any) => {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    if (!acc.some(x => x.name === item.name)) {
      acc.push(item);
    }
    return acc;
  }, []);

  const albums = uniqueItems.filter((item: any) => item.album_group === 'album' || item.album_type === 'album');
  const singles = uniqueItems.filter((item: any) => item.album_group === 'single' || item.album_type === 'single');

  const featuredTracks = featuredTracksData?.tracks?.items || [];
  const handlePlayArtist = () => {
    const first = featuredTracks[0];
    if (first && onPlayTrack) {
      onPlayTrack(first.uri, undefined, first, featuredTracks);
    }
  };
  const handleShuffleArtist = () => {
    if (featuredTracks.length > 0 && onPlayTrack) {
      const list = shuffled<any>(featuredTracks);
      onPlayTrack(list[0].uri, undefined, list[0], list);
    }
  };

  return (
    <div className={`flex flex-col w-full pb-6 ${cameBack ? 'pg-return' : ''}`}>
      <ArtistHeader 
        artist={artist} 
        onBack={onBack}
        onPlay={handlePlayArtist}
        onShuffle={handleShuffleArtist}
        playDisabled={featuredTracks.length === 0}
      />
      
      <div className="pb-4 lg:p-4 flex flex-col gap-[var(--mobile-section-gap)] lg:gap-6">
        {isAlbumsError && (albumsError as Record<string, unknown>)?.status === 429 ? (
          <div className="flex items-center justify-center text-[var(--color-dark)] opacity-80 font-pixel text-caption text-center px-4 h-20">
            RATE LIMITED BY SPOTIFY.<br/>WAIT {rateLimitTimer || ((albumsError as Record<string, unknown>)?.retryAfter as number ?? 60)} SECONDS.
          </div>
        ) : isAlbumsError ? (
          <div className="flex flex-col items-center justify-center font-pixel text-caption text-center px-4 gap-2 h-20">
            <span className="text-[var(--color-dark)] opacity-80">RELEASES UNAVAILABLE</span>
          </div>
        ) : isLoadingAlbums ? (
          <RowsLoading label="Loading releases" rows={8} />
        ) : (
          <Arrive ready ownId={artistId} className="flex flex-col gap-[var(--mobile-section-gap)] lg:gap-6">
            {/* Featured Tracks Section */}
            {isFeaturedTracksError && (featuredTracksError as Record<string, unknown>)?.status === 429 ? (
              <div className="flex items-center justify-center text-[var(--color-dark)] opacity-80 font-pixel text-caption text-center px-4 h-20">
                RATE LIMITED BY SPOTIFY.<br/>WAIT {rateLimitTimer || ((featuredTracksError as Record<string, unknown>)?.retryAfter as number ?? 60)} SECONDS.
              </div>
            ) : isFeaturedTracksError ? (
              <div className="flex flex-col items-center justify-center font-pixel text-caption text-center px-4 gap-2 h-20">
                <span className="text-[var(--color-dark)] opacity-80">FEATURED TRACKS UNAVAILABLE</span>
              </div>
            ) : (featuredTracksData?.tracks?.items && featuredTracksData.tracks.items.length > 0) ? (
              <div className="flex flex-col lg:gap-3">
                <ArtistSectionHeading title="Featured Tracks" />
                <TrackList 
                  tracks={featuredTracksData.tracks.items.slice(0, 5)} 
                  isLoading={isLoadingFeaturedTracks} 
                  onPlayTrack={(uri) => {
                    const trackObj = featuredTracksData?.tracks?.items?.find((t: any) => t.uri === uri);
                    onPlayTrack?.(uri, undefined, trackObj, featuredTracks);
                  }} 
                  onAddToQueue={(track) => onAddToQueue && onAddToQueue(track)}
                  onAddToPlaylist={onAddToPlaylist}
                  onAddMemory={onAddMemory ? (track) => onAddMemory(track, 'track') : undefined}
                  variant="compact"
                />
              </div>
            ) : (featuredTracksData && (!featuredTracksData.tracks?.items || featuredTracksData.tracks.items.length === 0)) ? (
              <div className="flex flex-col items-center justify-center font-pixel text-caption text-center px-4 gap-2 h-20 text-[var(--color-text-muted)]">
                NO FEATURED TRACKS FOUND
              </div>
            ) : isLoadingFeaturedTracks ? (
              // The songs take this place, so the albums below don't move down.
              <div className="flex flex-col lg:gap-3">
                <ArtistSectionHeading title="Featured Tracks" />
                <RowsLoading label="Loading featured tracks" rows={5} />
              </div>
            ) : null}

            {albums.length > 0 && (
              <div className="flex flex-col lg:gap-3">
                <ArtistSectionHeading title="Albums" />
                <div className="mw-song-rows mw-song-lines mw-song-panel flex flex-col">
                  {albums.map((album: any, idx: number) => (
                    <AlbumCard key={album.id} album={album} onClick={onClickAlbum} variant="default" morphOrigin="artist-albums" morphIndex={idx} />
                  ))}
                </div>
              </div>
            )}
            
            {singles.length > 0 && (
              <div className="flex flex-col lg:gap-3">
                <ArtistSectionHeading title="Singles & EPs" />
                <div className="mw-song-rows mw-song-lines mw-song-panel flex flex-col">
                  {singles.map((single: any, idx: number) => (
                    <AlbumCard key={single.id} album={single} onClick={onClickAlbum} variant="default" morphOrigin="artist-singles" morphIndex={idx} />
                  ))}
                </div>
              </div>
            )}

            {albums.length === 0 && singles.length === 0 && (
              <div className="flex flex-col items-center justify-center font-pixel text-caption text-center px-4 gap-2 h-20 text-[var(--color-text-muted)]">
                NO RELEASES FOUND
              </div>
            )}
          </Arrive>
        )}
      </div>
    </div>
  );
}
