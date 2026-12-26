"use client";

import React, { memo, useRef } from 'react';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { usePlayerQueue } from '@/hooks/useSpotify';
import { ClockIcon } from '../icons';
import { StickerIcon } from '../StickerIcon';
import { pop } from '../motion/play';
import { useOnChange } from '../motion/useOnChange';
import '../motion/player-motion.css';

export interface QueueStripProps {
  onExpand: (tab: 'queue' | 'recent') => void;
}

const BUTTON_CLASS =
  'mw-tab kitty-pill-bounce relative flex-1 font-pixel text-meta min-h-[32px] py-1 rounded-full flex items-center justify-center gap-1 transition-all font-bold';

/**
 * The bottom of the computer player: Queue, Recent and Snoopy. The column has no room for a list of songs, so
 * each button opens the large Queue view on its own tab (Vipin, 25 Dec 2026).
 */
export const QueueStrip = memo(function QueueStrip({ onExpand }: QueueStripProps) {
  // The songs after the one that plays, or the queue of Spotify itself when punkrose has none: as in QueueModal.
  const own = useSpotifyPlayerStore((s) => s.queue.length);
  const ownNext = useSpotifyPlayerStore((s) => (s.queueIndex >= 0 ? s.queueIndex + 1 : 0));
  const { data: live } = usePlayerQueue({ enabled: false });
  const count = own > 0 ? Math.max(0, own - ownNext) : (live?.queue?.length ?? 0);

  const countRef = useRef<HTMLSpanElement>(null);
  useOnChange(count, () => pop(countRef.current));

  return (
    <div data-testid="np-queue-strip" className="mw-np-queue-strip shrink-0 px-4 pb-4">
      <div className="flex items-center justify-between mw-paper-edge bg-[var(--color-light)] rounded-full p-1">
        <div className="flex flex-1 gap-1">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => onExpand('queue')}
            className={`${BUTTON_CLASS} bg-[var(--color-vibrant)] shadow-xs text-[var(--on-vibrant)]`}
          >
            <span ref={countRef} className="relative">Queue ({count})</span>
          </button>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => onExpand('recent')}
            className={`${BUTTON_CLASS} text-[var(--color-dark)] hover:bg-[var(--row-hover)]`}
          >
            <span className="relative inline-flex items-center gap-1"><ClockIcon size={12} /> Recent</span>
          </button>
        </div>
        <StickerIcon name="queueTab" size={28} className="mx-2 object-contain select-none shrink-0" />
      </div>
    </div>
  );
});

QueueStrip.displayName = 'QueueStrip';
