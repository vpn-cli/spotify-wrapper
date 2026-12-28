"use client";

/* eslint-disable @next/next/no-img-element */
import React, { memo, useRef } from 'react';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { usePlayerQueue, useRecentlyPlayed } from '@/hooks/useSpotify';
import { formatCount } from '@/lib/plural';
import { FALLBACK_COVER_URL, pickImage } from '@/lib/spotify/images';
import { ClockIcon, MusicNoteIcon } from '../icons';
import { StickerIcon } from '../StickerIcon';
import { pop } from '../motion/play';
import { useOnChange } from '../motion/useOnChange';
import '../motion/player-motion.css';

export interface QueueStripProps {
  onExpand: (tab: 'queue' | 'recent') => void;
}

interface Song {
  name?: string;
  album?: { images?: { url: string }[] };
}

const BUTTON_CLASS =
  'mw-np-door mw-btn mw-paper-btn mw-frame-press flex-1 min-w-0 font-pixel font-bold text-[var(--color-dark)]';

/** The covers that wait behind a button: up to two, the first one on top. */
function Covers({ songs, round = false }: { songs: Song[]; round?: boolean }) {
  return (
    <span aria-hidden="true" className="mw-np-door-covers" data-round={round || undefined}>
      {songs.length === 0 ? (
        <span className="mw-np-door-cover flex items-center justify-center text-[var(--color-vibrant)]">
          {round ? <ClockIcon size={16} /> : <MusicNoteIcon size={16} />}
        </span>
      ) : (
        songs.slice(0, 2).reverse().map((song, i) => (
          <img key={i} src={pickImage(song.album?.images, 44) || FALLBACK_COVER_URL} alt="" className="mw-np-door-cover object-cover" />
        ))
      )}
    </span>
  );
}

/**
 * The bottom of the computer player: Queue, Recent and Snoopy. The column has no room for a list of songs, so
 * each button opens the large Queue view on its own part (Vipin, 25 Dec 2026). They are two doors and not two
 * tabs: none of them is ever "picked" (Vipin, 27 Dec 2026).
 */
export const QueueStrip = memo(function QueueStrip({ onExpand }: QueueStripProps) {
  // The songs after the one that plays, or the queue of Spotify itself when punkrose has none: as in QueueModal.
  const queue = useSpotifyPlayerStore((s) => s.queue) as { track?: Song }[];
  const queueIndex = useSpotifyPlayerStore((s) => s.queueIndex);
  // Only what the app knows already: this strip asks Spotify nothing.
  const { data: live } = usePlayerQueue({ enabled: false });
  const { data: recent = [] } = useRecentlyPlayed({ enabled: false });
  const next: Song[] = queue.length > 0
    ? queue.slice(queueIndex >= 0 ? queueIndex + 1 : 0).map((item) => item.track ?? {})
    : (live?.queue ?? []);
  const last = (recent as { track?: Song }[]).flatMap((item) => (item.track ? [item.track] : []));

  // "Empty" only when that is sure. Otherwise the full view finds out.
  const isKnown = queue.length > 0 || (Boolean(live) && !(live as { isUnconfirmed?: boolean }).isUnconfirmed);
  const count = next.length ? formatCount(next.length, 'song') : isKnown ? 'Empty' : 'Up next';

  const countRef = useRef<HTMLSpanElement>(null);
  useOnChange(next.length, () => pop(countRef.current));

  return (
    <div data-testid="np-queue-strip" className="mw-np-queue-strip shrink-0 flex items-center gap-2.5 px-5 pb-4">
      <button type="button" aria-haspopup="dialog" onClick={() => onExpand('queue')} className={BUTTON_CLASS}>
        <Covers songs={next} />
        <span className="min-w-0 flex-1 text-left leading-tight">
          <span className="block text-body">Queue</span>{' '}
          <span ref={countRef} className="block truncate text-caption text-[var(--color-text-muted)]">
            {count}
          </span>
        </span>
      </button>
      <button type="button" aria-haspopup="dialog" onClick={() => onExpand('recent')} className={BUTTON_CLASS}>
        <Covers songs={last.slice(0, 1)} round />
        <span className="min-w-0 flex-1 text-left leading-tight">
          <span className="block text-body">Recent</span>{' '}
          <span className="block truncate text-caption text-[var(--color-text-muted)]">{last[0]?.name ?? 'Played songs'}</span>
        </span>
      </button>
      <StickerIcon name="queueTab" size={44} className="object-contain select-none shrink-0" />
    </div>
  );
});

QueueStrip.displayName = 'QueueStrip';
