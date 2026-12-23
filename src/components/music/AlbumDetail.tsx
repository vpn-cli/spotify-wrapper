import React, { useEffect, useState } from 'react';
import { useAlbum, useAlbumTracks, useAlbumSavedStatus, useAlbumMutations } from '@/hooks/useAlbum';
import { AlbumHeader } from './AlbumHeader';
import { AlbumActions } from './AlbumActions';
import { useToastStore } from '@/store/toastStore';
import { haptic } from "@/lib/haptics";
import { AlbumTrackList } from './AlbumTrackList';
import { useIsBelowBreakpoint } from '@/hooks/useIsBelowBreakpoint';
import { previewOf } from './detailPreview';
import { Arrive, RowsLoading } from './pageMotion';

interface AlbumDetailProps {
  albumId: string;
  onBack: () => void;
  onPlayAlbum: (uri: string, tracks?: any[]) => void;
  onPlayTrack: (uri: string, contextUri?: string, track?: any, tracksList?: any[]) => void;
  onAddToQueue?: (track: any, contextUri?: string) => void;
  onAddToPlaylist?: (uri: string) => void;
  onShufflePlay?: (uri: string, tracks?: any[]) => void;
  onAddMemory?: (entity: any, type: 'track' | 'artist' | 'playlist') => void;
}

export function AlbumDetail({ albumId, onBack, onPlayAlbum, onPlayTrack, onAddToQueue, onAddToPlaylist, onShufflePlay, onAddMemory }: AlbumDetailProps) {
  const { data: loadedAlbum, isLoading: isLoadingAlbum, isError: isAlbumError, error: albumError } = useAlbum(albumId);
  const { data: itemsData, isLoading: isLoadingItems, isError: isItemsError, error: itemsError } = useAlbumTracks(albumId, loadedAlbum);
  // The header shows at once with what the card knows.
  const album = loadedAlbum ?? (isLoadingAlbum ? previewOf('album', albumId) : undefined);
  
  const { data: isSaved = false } = useAlbumSavedStatus(albumId);
  const { toggleSaveAlbum } = useAlbumMutations();
  const isMobile = useIsBelowBreakpoint('lg');

  const [rateLimitTimer, setRateLimitTimer] = useState<number | null>(null);
  
  useEffect(() => {
    const aError = albumError as any;
    const iError = itemsError as any;
    if (aError?.status === 429 && aError?.retryAfter && rateLimitTimer === null) {
      setRateLimitTimer(aError.retryAfter);
    } else if (iError?.status === 429 && iError?.retryAfter && rateLimitTimer === null) {
      setRateLimitTimer(iError.retryAfter);
    }
  }, [albumError, itemsError, rateLimitTimer]);

  useEffect(() => {
    if (rateLimitTimer === null || rateLimitTimer <= 0) return;
    const interval = setInterval(() => {
      setRateLimitTimer(prev => (prev && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [rateLimitTimer]);

  if (isAlbumError && (albumError as any)?.status === 429) {
    return (
      <div className="flex flex-col h-full items-center justify-center">
        <div className="text-[var(--color-dark)] opacity-80 font-pixel text-caption text-center px-4">
          RATE LIMITED BY SPOTIFY.<br/>WAIT {rateLimitTimer || ((albumError as any)?.retryAfter ?? 60)} SECONDS.
        </div>
        <button onClick={onBack} className="mt-4 font-pixel text-[var(--color-muted)] text-meta">GO BACK</button>
      </div>
    );
  }

  if (isLoadingAlbum && !album) {
    return (
      <div className="flex flex-col h-full items-center justify-center">
        <div className="text-[var(--color-muted)] font-pixel text-caption animate-pulse">LOADING ALBUM…</div>
      </div>
    );
  }

  if (!album) {
    return (
      <div className="flex flex-col h-full items-center justify-center">
        <div className="text-[var(--color-muted)] font-pixel text-caption">ALBUM NOT FOUND</div>
        <button onClick={onBack} className="mt-4 font-pixel text-[var(--color-muted)] text-meta">GO BACK</button>
      </div>
    );
  }

  const albumTracksWithAlbum = itemsData?.items?.map((t: any) => ({
    ...t,
    album: t.album || album,
  })) || [];

  const handlePlay = () => {
    if (album?.uri) {
      onPlayAlbum(album.uri, albumTracksWithAlbum);
    }
  };

  const handleShuffle = () => {
    if (onShufflePlay && album?.uri) {
      onShufflePlay(album.uri, albumTracksWithAlbum);
    }
  };
  
  const handleToggleSave = async () => {
    try {
      await toggleSaveAlbum.mutateAsync({ albumId, isSaved });
    } catch (e: any) {
      console.error('Failed to toggle album save status', e);
      haptic("warning");
      useToastStore.getState().showToast({ message: isSaved ? "Couldn't remove the album" : "Couldn't save the album" });
    }
  };

  return (
    <div className="flex flex-col w-full pb-6">
      <AlbumHeader 
        album={album} 
        onBack={onBack}
        onPlay={handlePlay}
        onShuffle={handleShuffle}
        onToggleSave={handleToggleSave}
        isSaved={isSaved}
        actionsDisabled={isLoadingItems || !albumTracksWithAlbum.length}
      />
      {!isMobile && (
        <AlbumActions 
          onPlay={handlePlay} 
          onShuffle={handleShuffle} 
          onToggleSave={handleToggleSave}
          isSaved={isSaved}
          disabled={isLoadingItems || !albumTracksWithAlbum.length} 
        />
      )}
      {isItemsError && (itemsError as any)?.status === 429 ? (
        <div className="flex-1 flex items-center justify-center text-[var(--color-dark)] opacity-80 font-pixel text-caption text-center px-4">
          RATE LIMITED BY SPOTIFY.<br/>WAIT {rateLimitTimer || ((itemsError as any)?.retryAfter ?? 60)} SECONDS.
        </div>
      ) : isItemsError ? (
        <div className="flex-1 flex flex-col items-center justify-center font-pixel text-caption text-center px-4 gap-2">
          <span className="text-[var(--color-dark)] opacity-80">TRACKS UNAVAILABLE</span>
          <span className="text-[var(--color-text-muted)] leading-relaxed uppercase">UNABLE TO LOAD ALBUM TRACKS.</span>
        </div>
      ) : (
        <Arrive
          ready={!isLoadingItems && !isLoadingAlbum}
          ownId={albumId}
          skeleton={<div className="lg:px-4"><RowsLoading label="Loading songs" rows={8} coverClass="max-lg:hidden" /></div>}
        >
        <AlbumTrackList 
          tracks={albumTracksWithAlbum} 
          isLoading={false} 
          onPlayTrack={(uri) => {
            const trackObj = albumTracksWithAlbum.find((t: any) => t.uri === uri);
            onPlayTrack(uri, album?.uri, trackObj, albumTracksWithAlbum);
          }} 
          onAddToQueue={(track) => onAddToQueue && onAddToQueue(track, album?.uri)}
          onAddToPlaylist={onAddToPlaylist}
          onAddMemory={onAddMemory ? (track) => onAddMemory(track, 'track') : undefined}
        />
        </Arrive>
      )}
    </div>
  );
}
