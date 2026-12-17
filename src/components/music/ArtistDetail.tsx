import React, { useEffect, useState } from 'react';
import { useArtist, useArtistAlbums, useArtistFeaturedTracks } from '@/hooks/useArtist';
import { ArtistHeader } from './ArtistHeader';
import { AlbumCard } from './AlbumCard';
import { TrackList } from './TrackList';
import { SectionHeader } from './SectionHeader';

/** Mobile: the shared section heading (title case, Home's size). Desktop keeps its small pink label. */
function ArtistSectionHeading({ title, desktopLabel }: { title: string; desktopLabel: string }) {
  return (
    <>
      <SectionHeader
        title={title}
        className="lg:hidden"
        titleClassName="text-[length:var(--text-mobile-lg)]"
      />
      <h3 className="hidden lg:block font-pixel text-meta text-[var(--color-vibrant)]">{desktopLabel}</h3>
    </>
  );
}

interface ArtistDetailProps {
  artistId: string;
  onBack: () => void;
  onClickAlbum: (id: string, sourceElement?: HTMLElement | null) => void;
  onPlayTrack?: (uri: string, contextUri?: string, trackObj?: any) => void;
  onAddToQueue?: (track: any, contextUri?: string) => void;
  onAddToPlaylist?: (uri: string) => void;
  onAddMemory?: (entity: any, type: 'track' | 'artist' | 'playlist') => void;
}

export function ArtistDetail({ artistId, onBack, onClickAlbum, onPlayTrack, onAddToQueue, onAddToPlaylist, onAddMemory }: ArtistDetailProps) {
  const { data: artist, isLoading: isLoadingArtist, isError: isArtistError, error: artistError } = useArtist(artistId);
  const { data: albumsData, isLoading: isLoadingAlbums, isError: isAlbumsError, error: albumsError } = useArtistAlbums(artistId);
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

  if (isLoadingArtist) {
    return (
      <div className="flex flex-col h-full items-center justify-center">
        <div className="text-[var(--color-muted)] font-pixel text-caption animate-pulse">LOADING ARTIST...</div>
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
      onPlayTrack(first.uri, undefined, first);
    }
  };
  const handleShuffleArtist = () => {
    if (featuredTracks.length > 0 && onPlayTrack) {
      const idx = Math.floor(Math.random() * featuredTracks.length);
      const picked = featuredTracks[idx];
      onPlayTrack(picked.uri, undefined, picked);
    }
  };

  return (
    <div className="flex flex-col w-full pb-6">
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
          <div className="flex items-center justify-center text-[var(--color-muted)] font-pixel text-caption animate-pulse h-20">
            LOADING RELEASES...
          </div>
        ) : (
          <>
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
                <ArtistSectionHeading title="Featured Tracks" desktopLabel="FEATURED TRACKS" />
                <TrackList 
                  tracks={featuredTracksData.tracks.items.slice(0, 5)} 
                  isLoading={isLoadingFeaturedTracks} 
                  onPlayTrack={(uri) => {
                    const trackObj = featuredTracksData?.tracks?.items?.find((t: any) => t.uri === uri);
                    onPlayTrack?.(uri, undefined, trackObj);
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
              <div className="flex items-center justify-center text-[var(--color-muted)] font-pixel text-caption animate-pulse h-20">
                FEATURED TRACKS...
              </div>
            ) : null}

            {albums.length > 0 && (
              <div className="flex flex-col lg:gap-3">
                <ArtistSectionHeading title="Albums" desktopLabel="ALBUMS" />
                <div className="flex flex-col lg:gap-2">
                  {albums.map((album: any, idx: number) => (
                    <AlbumCard key={album.id} album={album} onClick={onClickAlbum} variant="default" morphOrigin="artist-albums" morphIndex={idx} />
                  ))}
                </div>
              </div>
            )}
            
            {singles.length > 0 && (
              <div className="flex flex-col lg:gap-3">
                <ArtistSectionHeading title="Singles & EPs" desktopLabel="SINGLES & EPS" />
                <div className="flex flex-col lg:gap-2">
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
          </>
        )}
      </div>
    </div>
  );
}
