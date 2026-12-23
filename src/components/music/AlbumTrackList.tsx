import React from 'react';
import { TrackList } from './TrackList';

interface AlbumTrackListProps {
  tracks: any[];
  isLoading: boolean;
  onPlayTrack: (uri: string) => void;
  onAddToQueue?: (track: any) => void;
  onAddToPlaylist?: (uri: string) => void;
  onAddMemory?: (track: any) => void;
}

export function AlbumTrackList({ tracks, isLoading, onPlayTrack, onAddToQueue, onAddToPlaylist, onAddMemory }: AlbumTrackListProps) {
  return (
    <div className="flex flex-col lg:px-4 pb-2">
      <TrackList tracks={tracks} isLoading={isLoading} onPlayTrack={onPlayTrack} onAddToQueue={onAddToQueue} onAddToPlaylist={onAddToPlaylist} onAddMemory={onAddMemory} hideCover emptyMessage="NO TRACKS ON ALBUM" />
    </div>
  );
}
