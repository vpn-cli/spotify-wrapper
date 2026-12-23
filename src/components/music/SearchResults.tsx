import React, { useMemo } from 'react';
import { useSearch } from '@/hooks/useSearch';
import { usePlaylists } from '@/hooks/useSpotify';
import { TrackRow } from './TrackRow';
import { ArtistCard } from './ArtistCard';
import { AlbumCard } from './AlbumCard';
import { PlaylistCard } from './PlaylistCard';
import { MomentSticker } from './MomentSticker';
import { Arrive, Swap, useCameBack } from './pageMotion';
import { useIsBelowBreakpoint } from '@/hooks/useIsBelowBreakpoint';

/** Sticker covers at every width; on desktop the rows lie in one paper panel. */
const LIST_CLASS = 'mw-song-rows mw-song-lines mw-song-panel flex flex-col';

function SearchHeading({ children }: { children: React.ReactNode }) {
  return (
    <div className="mw-tape self-start">
      <h2 className="font-pixel text-[length:var(--text-mobile-lg)] lg:text-title font-bold text-[var(--color-dark)]">{children}</h2>
    </div>
  );
}

interface SearchResultsProps {
  query: string;
  /** True while the typed text differs from `query` (the debounce has not fired yet). */
  isPending?: boolean;
  onPlayTrack: (uri: string, contextUri?: string, trackObj?: any) => void;
  onAddToQueue?: (track: any) => void;
  onAddToPlaylist?: (uri: string) => void;
  onPlayPlaylist?: (uri: string) => void;
  onClickPlaylist: (id: string, sourceElement?: HTMLElement | null) => void;
  onClickAlbum: (id: string, sourceElement?: HTMLElement | null) => void;
  onClickArtist?: (id: string, sourceElement?: HTMLElement | null) => void;
  onAddMemory: (entity: any, type: 'track' | 'artist' | 'playlist') => void;
}

export const SearchResults = React.memo(function SearchResults({ query, isPending = false, onPlayTrack, onPlayPlaylist, onAddToQueue, onAddToPlaylist, onClickPlaylist, onClickAlbum, onClickArtist, onAddMemory }: SearchResultsProps) {
  const { data, isLoading, isError, isPlaceholderData, hasNextPage, fetchNextPage, isFetchingNextPage } = useSearch(query);
  const isBusy = isPending || isPlaceholderData;
  const { data: libraryPlaylists = [] } = usePlaylists({ enabled: true });
  // Phones: song rows carry both row icons, as every other song list does (PR-12). Desktop is unchanged (rule 3).
  const isMobile = useIsBelowBreakpoint('lg');
  const cameBack = useCameBack();

  const trimmedQuery = query.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();

  const matchingPlaylists = useMemo(() => {
    if (!normalizedQuery) return [];
    return libraryPlaylists.filter((p: any) =>
      typeof p?.name === 'string' && p.name.toLowerCase().includes(normalizedQuery)
    );
  }, [libraryPlaylists, normalizedQuery]);

  if (!trimmedQuery) {
    return <div className="text-center text-[var(--color-dark)] font-pixel text-body font-medium mt-8">Type to search songs, artists, and playlists</div>;
  }

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center text-center mt-8 gap-2">
        <MomentSticker moment="loading" size={64} />
        <div className="text-[var(--color-dark)] font-pixel text-body font-medium animate-pulse">
          Searching music world…
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center text-center mt-8 gap-2">
        <div className="pg-land"><MomentSticker moment="error" size={64} /></div>
        <div className="text-[var(--color-dark)] font-pixel text-body font-medium">
          Error searching. Please try again!
        </div>
      </div>
    );
  }

  const pages = data?.pages || [];

  // flatten pages by type and deduplicate by id
  const dedupe = (items: any[]) => {
    const seen = new Set();
    return items.filter(item => {
      if (!item || !item.id) return false;
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  };

  const tracks = dedupe(pages.flatMap(p => p?.tracks?.items || []));
  const artists = dedupe(pages.flatMap(p => p?.artists?.items || []));
  const albums = dedupe(pages.flatMap(p => p?.albums?.items || []));

  const hasResults = tracks.length > 0 || artists.length > 0 || albums.length > 0 || matchingPlaylists.length > 0;

  if (!hasResults) {
    return (
      <div className="flex flex-col items-center justify-center text-center mt-8 gap-2">
        <div className="pg-land"><MomentSticker moment="searchEmpty" size={64} /></div>
        <div className="text-[var(--color-dark)] font-pixel text-body font-medium">
          No matches found for &quot;{query}&quot;
        </div>
      </div>
    );
  }

  const handleArtistClick = (id: string, sourceEl?: HTMLElement | null) => {
    if (onClickArtist) {
      onClickArtist(id, sourceEl);
    }
  };

  const handleAlbumClick = (id: string, sourceEl?: HTMLElement | null) => {
    onClickAlbum(id, sourceEl);
  };

  // The first results come in row by row. New results for a longer text come up as one block: the list
  // changes with every pause in the typing.
  const firstResults = [tracks[0], artists[0], albums[0], matchingPlaylists[0]].map((item: any) => item?.id ?? '').join();

  return (
    <Arrive ready className={cameBack ? 'pg-return' : ''}>
    <Swap at={firstResults} isBusy={isBusy} className="flex flex-col gap-6" data-testid="search-results">
      {tracks.length > 0 && (
        <div className="flex flex-col gap-2">
          <SearchHeading>Tracks</SearchHeading>
          <div className={LIST_CLASS}>
          {tracks.map((t, idx) => (
            <TrackRow key={`${t.id}-${idx}`} track={t} onPlay={onPlayTrack} onAddToQueue={onAddToQueue} onAddToPlaylist={isMobile ? onAddToPlaylist : undefined} onAddMemory={(track) => onAddMemory(track, 'track')} variant="compact" />
          ))}
          </div>
        </div>
      )}

      {artists.length > 0 && (
        <div className="flex flex-col gap-2">
          <SearchHeading>Artists</SearchHeading>
          <div className={LIST_CLASS}>
          {artists.map((a, idx) => (
            <ArtistCard key={`${a.id}-${idx}`} artist={a} onClick={handleArtistClick} onAddMemory={(artist) => onAddMemory(artist, 'artist')} variant="compact" morphOrigin="search-artists" morphIndex={idx} />
          ))}
          </div>
        </div>
      )}

      {albums.length > 0 && (
        <div className="flex flex-col gap-2">
          <SearchHeading>Albums</SearchHeading>
          <div className={LIST_CLASS}>
          {albums.map((a, idx) => (
            <AlbumCard key={`${a.id}-${idx}`} album={a} onClick={handleAlbumClick} variant="compact" morphOrigin="search-albums" morphIndex={idx} />
          ))}
          </div>
        </div>
      )}

      {matchingPlaylists.length > 0 && (
        <div className="flex flex-col gap-2">
          <SearchHeading>Playlists</SearchHeading>
          <div className={LIST_CLASS}>
          {matchingPlaylists.map((p: any, idx: number) => (
            <PlaylistCard key={`${p.id}-${idx}`} playlist={p} onClick={(e) => onClickPlaylist(p.id, e?.currentTarget)} onAddMemory={(playlist) => onAddMemory(playlist, 'playlist')} variant="compact" morphOrigin="search-playlists" morphIndex={idx} />
          ))}
          </div>
        </div>
      )}

      {hasNextPage && (
        <button
          onClick={() => fetchNextPage()}
          disabled={isFetchingNextPage}
          className="mw-btn-secondary mw-paper-btn self-center mt-2"
        >
          {isFetchingNextPage ? 'Loading more…' : 'Load more results'}
        </button>
      )}
    </Swap>
    </Arrive>
  );
});
