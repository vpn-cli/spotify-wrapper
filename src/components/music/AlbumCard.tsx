import React from 'react';
import { MorphArtwork } from './motion/MorphArtwork';
import { makeMorphId, morphStore } from '@/lib/motion/morphStore';
import { prefetchAlbumDetail, useOptionalQueryClient } from '@/lib/motion/prefetchDetail';
import { useButtonTapRecovery } from '@/lib/motion/tapRecovery';
import { MusicNoteIcon } from './icons';
import { rememberPreview } from './detailPreview';

interface AlbumCardProps {
  album: any;
  onClick: (id: string, sourceElement?: HTMLElement | null) => void;
  variant?: 'default' | 'compact';
  morphOrigin?: string;
  morphIndex?: number;
}

export function AlbumCard({
  album,
  onClick,
  variant = 'default',
  morphOrigin = 'album-card',
  morphIndex,
}: AlbumCardProps) {
  const queryClient = useOptionalQueryClient();
  const isCompact = variant === 'compact';
  const imgSize = isCompact ? 'w-9 h-9' : 'w-11 h-11';
  const morphId = makeMorphId('album', album.id, morphOrigin, morphIndex);
  const coverUrl = album.images?.[0]?.url || null;
  const { buttonRef, handleClick } = useButtonTapRecovery((el) => {
    rememberPreview('album', album);
    onClick(album.id, el);
  });

  return (
    <div
      className="group relative w-full flex items-center gap-3 px-0 py-1.5 lg:p-2 rounded-xl mw-row text-left shrink-0 select-none"
    >
      <button
        ref={buttonRef}
        type="button"
        onPointerDown={() => {
          morphStore.setActive(morphId, 'album', album.id);
          prefetchAlbumDetail(queryClient, album.id, coverUrl);
        }}
        onClick={handleClick}
        className="mw-row-main flex-1 flex items-center gap-2.5 lg:gap-3 text-left min-w-0 outline-none focus-visible:outline-none after:absolute after:inset-0 after:content-['']"
        aria-label={`Open album ${album.name}`}
      >
        <MorphArtwork
          kind="album"
          entityId={album.id}
          morphId={morphId}
          className={`mw-row-cover ${imgSize} rounded-xl overflow-hidden shadow-2xs shrink-0 border border-[var(--color-muted)]/30`}
        >
          {coverUrl ? (
            <img src={coverUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-[var(--color-muted)]/20 text-[var(--color-dark)] flex items-center justify-center">
              <MusicNoteIcon size={20} />
            </div>
          )}
        </MorphArtwork>
        <div className="flex-1 overflow-hidden min-w-0 flex flex-col justify-center">
          <div
            className="font-pixel text-body font-semibold lg:font-bold text-[var(--color-dark)] truncate leading-snug"
            title={album.name}
          >
            {album.name}
          </div>
          <div
            className="font-pixel text-meta font-normal lg:font-medium text-[var(--color-text-muted)] truncate mt-0.5 leading-tight"
            title={album.artists?.map((a: any) => a.name).join(', ')}
          >
            Album • {album.artists?.map((a: any) => a.name).join(', ')}
          </div>
        </div>
      </button>
    </div>
  );
}
