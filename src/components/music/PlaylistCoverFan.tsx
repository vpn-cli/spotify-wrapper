import React from 'react';
import { pickImage } from '@/lib/spotify/images';
import { MorphArtwork } from './motion/MorphArtwork';
import { MusicNoteIcon } from './icons';
import './playlist-cover-fan.css';

/** Spotify builds its own 2x2 picture for a playlist without a cover. That one is never shown here. */
const isMosaic = (url: string) => /(^|\/\/)mosaic\./.test(url);

/** The covers for the fan: the playlist's own picture or its first song in front, then other albums. */
export function fanCovers(ownCover: string | null, tracks: any[], size: number): string[] {
  const covers: string[] = ownCover && !isMosaic(ownCover) ? [ownCover] : [];
  const albums = new Set<string>();
  for (const item of tracks) {
    const album = (item?.track ?? item)?.album;
    const url = pickImage(album?.images, size);
    const key = album?.id ?? url;
    if (!url || albums.has(key)) continue;
    albums.add(key);
    if (!covers.includes(url)) covers.push(url);
    if (covers.length === 3) break;
  }
  return covers.length > 0 ? covers : ownCover ? [ownCover] : [];
}

/** A playlist's cover on its page: one whole cover as a photo print, and two more that slide out behind it. */
export function PlaylistCoverFan({ playlistId, name, covers }: { playlistId: string; name: string; covers: string[] }) {
  const [front, ...behind] = covers;
  return (
    <div className="mw-fan relative h-full w-full" data-behind={behind.length}>
      {behind.map((url, i) => (
        <span key={url} aria-hidden="true" className={`mw-fan-card ${i === 0 ? 'mw-fan-left' : 'mw-fan-right'}`}>
          <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        </span>
      ))}
      <MorphArtwork kind="playlist" entityId={playlistId} isTarget className="mw-fan-front mw-photo-print relative h-full w-full overflow-hidden rounded-xl">
        {front ? (
          <img src={front} alt={name} width={160} height={160} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[var(--color-muted)] text-[var(--color-dark)]">
            <MusicNoteIcon size={48} />
          </div>
        )}
      </MorphArtwork>
    </div>
  );
}
