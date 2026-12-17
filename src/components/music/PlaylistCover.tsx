"use client";

import React, { useState } from 'react';
import { pickImage, SpotifyImage } from '@/lib/spotify/images';
import { MusicNoteIcon } from './icons';

export interface PlaylistCoverProps {
  /** Array of Spotify image objects or image URL strings */
  images?: Array<SpotifyImage | string> | null;
  /** Optional playlist tracks to derive Rule C album-cover mosaic */
  tracks?: any[] | null;
  /** Size in pixels (e.g. 40, 56) */
  size?: number;
  /** Additional class names */
  className?: string;
  /** Optional fallback icon character or node */
  fallbackIcon?: React.ReactNode;
}

/**
 * Renders a playlist cover (Rule C):
 * - When tracks are provided: 2x2 mosaic of first 4 distinct album covers if >= 4 distinct albums;
 *   otherwise the first album cover (or fallback to playlist images).
 * - When only images are provided: 2x2 grid if >= 4 images, else single image.
 */
export const PlaylistCover = React.memo(function PlaylistCover({
  images,
  tracks,
  size = 40,
  className = '',
  fallbackIcon,
}: PlaylistCoverProps) {
  const [failedIndices, setFailedIndices] = useState<Record<number, boolean>>({});
  const [singleFailed, setSingleFailed] = useState(false);

  const ruleCImages = React.useMemo(() => {
    if (!tracks || tracks.length === 0) return null;
    const seenAlbums = new Set<string>();
    const covers: string[] = [];
    for (const item of tracks) {
      const t = item?.track || item;
      const album = t?.album;
      const url = pickImage(album?.images, size);
      if (!url) continue;
      const key = album?.id || album?.uri || album?.name || url;
      if (seenAlbums.has(key)) continue;
      seenAlbums.add(key);
      covers.push(url);
      if (covers.length === 4) break;
    }
    if (covers.length >= 4) return covers;
    if (covers.length > 0) return [covers[0]];
    return null;
  }, [tracks, size]);

  const effectiveImages = ruleCImages ?? images;

  // 1. Collage: 4 or more images
  if (effectiveImages && effectiveImages.length >= 4) {
    const halfSize = Math.max(1, Math.floor(size / 2));
    const firstFour = effectiveImages.slice(0, 4);

    return (
      <div
        data-testid="playlist-cover"
        className={`w-full h-full grid grid-cols-2 grid-rows-2 bg-[var(--color-muted)]/20 ${className}`}
        style={{ width: `${size}px`, height: `${size}px` }}
      >
        {firstFour.map((img, idx) => {
          if (failedIndices[idx]) {
            return (
              <div
                key={idx}
                className="w-full h-full bg-[var(--color-muted)]/30 flex items-center justify-center text-[var(--color-dark)] font-bold text-caption"
              >
                {fallbackIcon ?? <MusicNoteIcon size={Math.round(halfSize * 0.45)} />}
              </div>
            );
          }

          const src =
            pickImage([img], halfSize) ||
            (typeof img === 'string' ? img : img?.url);

          if (!src) {
            return (
              <div
                key={idx}
                className="w-full h-full bg-[var(--color-muted)]/30 flex items-center justify-center text-[var(--color-dark)] font-bold text-caption"
              >
                {fallbackIcon ?? <MusicNoteIcon size={Math.round(halfSize * 0.45)} />}
              </div>
            );
          }

          return (
            <img
              key={idx}
              src={src}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() =>
                setFailedIndices((prev) => ({ ...prev, [idx]: true }))
              }
              className="w-full h-full object-cover"
            />
          );
        })}
      </div>
    );
  }

  // 2. Single image via pickImage
  const singleUrl = pickImage(effectiveImages, size);
  if (singleUrl && !singleFailed) {
    return (
      <div
        data-testid="playlist-cover"
        style={{ width: `${size}px`, height: `${size}px` }}
        className={`w-full h-full overflow-hidden ${className}`}
      >
        <img
          src={singleUrl}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          onError={() => setSingleFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  // 3. Fallback
  return (
    <div
      data-testid="playlist-cover"
      style={{ width: `${size}px`, height: `${size}px` }}
      className={`w-full h-full bg-[var(--color-muted)]/20 text-[var(--color-dark)] font-bold flex items-center justify-center text-body ${className}`}
    >
      {fallbackIcon ?? <MusicNoteIcon size={Math.round(size * 0.45)} />}
    </div>
  );
});
