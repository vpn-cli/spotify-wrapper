import React, { useState } from 'react';
import { TrackRow } from './TrackRow';
import { GripIcon } from './icons';
import { StaggerItem, useFirstMountStagger } from './motion/StaggerItem';
import { useNearRows } from './useNearRows';

interface TrackListProps {
  tracks: any[];
  onPlayTrack: (uri: string, contextUri?: string, trackObj?: any) => void;
  onAddToQueue?: (track: any) => void;
  onAddToPlaylist?: (uri: string) => void;
  onRemoveFromPlaylist?: (uri: string) => void;
  onAddMemory?: (track: any) => void;
  onReorder?: (startIndex: number, endIndex: number) => void;
  emptyMessage?: string;
  isLoading?: boolean;
  variant?: 'default' | 'compact';
  hideCover?: boolean;
  staggerEntrance?: boolean;
  /** Desktop: the rows lie in their own paper panel. False when the list is already inside one (Mix). */
  framed?: boolean;
}

export const TrackList = React.memo(function TrackList({ tracks, onPlayTrack, onAddToQueue, onAddToPlaylist, onRemoveFromPlaylist, onAddMemory, onReorder, emptyMessage = "NO TRACKS FOUND", isLoading = false, variant = 'default', hideCover = false, staggerEntrance = false, framed = true }: TrackListProps) {
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const shouldStagger = useFirstMountStagger(staggerEntrance ? tracks.length : 0);
  const drawRows = useNearRows(tracks.length);
  const rowClassName = tracks.length > 20 ? 'mw-list-row-cv' : '';

  if (isLoading) {
    return <div className="flex items-center justify-center h-20 text-[var(--color-muted)] font-pixel text-caption animate-pulse">LOADING…</div>;
  }
  
  if (tracks.length === 0) {
    return <div className="flex items-center justify-center h-20 text-[var(--color-muted)] font-pixel text-caption">{emptyMessage}</div>;
  }

  return (
    <div className={`mw-song-rows mw-song-lines flex flex-col ${framed ? 'mw-song-panel' : ''}`}>
      {drawRows((i) => {
        const t = tracks[i];
        return (
        <StaggerItem key={`${t.id || t.uri || 'track'}-${i}`} index={i} enabled={staggerEntrance && shouldStagger}>
        <div
          draggable={!!onReorder}
          onDragStart={(e) => {
            if (onReorder) {
              setDraggedIndex(i);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/html', e.currentTarget.outerHTML);
              e.dataTransfer.setDragImage(e.currentTarget, 20, 20);
            }
          }}
          onDragOver={(e) => {
            if (onReorder && draggedIndex !== null) {
              e.preventDefault();
              setDragOverIndex(i);
            }
          }}
          onDragLeave={() => {
            if (onReorder) setDragOverIndex(null);
          }}
          onDrop={(e) => {
            if (onReorder && draggedIndex !== null) {
              e.preventDefault();
              onReorder(draggedIndex, i);
              setDraggedIndex(null);
              setDragOverIndex(null);
            }
          }}
          onDragEnd={() => {
            if (onReorder) {
              setDraggedIndex(null);
              setDragOverIndex(null);
            }
          }}
          className={`${dragOverIndex === i ? (draggedIndex !== null && draggedIndex < i ? 'border-b-[var(--color-vibrant)] border-b-2' : 'border-t-[var(--color-vibrant)] border-t-2') : ''} ${draggedIndex === i ? 'opacity-50' : 'opacity-100'} transition-all flex items-center group`}
        >
          {onReorder && (
            <div className="hidden lg:block px-1 text-[var(--color-muted)] hover:text-[var(--color-muted)] cursor-grab active:cursor-grabbing opacity-50 group-hover:opacity-100 shrink-0">
              <GripIcon size={16} />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <TrackRow index={i} track={t} onPlay={onPlayTrack} onAddToQueue={onAddToQueue} onAddToPlaylist={onAddToPlaylist} onRemoveFromPlaylist={onRemoveFromPlaylist} onAddMemory={onAddMemory} variant={variant} hideCover={hideCover} className={rowClassName} />
          </div>
        </div>
        </StaggerItem>
        );
      })}
    </div>
  );
});
