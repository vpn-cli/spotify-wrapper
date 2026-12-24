"use client";

import React, { memo } from 'react';
import { haptic } from '@/lib/haptics';
import { FALLBACK_COVER_URL, pickImage } from '@/lib/spotify/images';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { SongSwap } from '../motion/SongSwap';
import { noteSkip } from '../motion/songDirection';
import { useNextSong } from './useNextSong';

export interface NextSongTicketProps {
  /** The same action as the next button, so the ticket plays the song that it shows. */
  onPlayNext: () => void;
}

/**
 * A paper ticket with the next song, between Lyrics and Snoopy (phones). A tap plays it now.
 * When nothing comes after this song, Snoopy sleeps on the ticket and it is not a button.
 */
export const NextSongTicket = memo(function NextSongTicket({ onPlayNext }: NextSongTicketProps) {
  const next = useNextSong();
  const isAgain = useSpotifyPlayerStore((s) => s.repeatMode === 'track' && s.currentTrack?.id === next?.id);
  const tape = <span aria-hidden="true" className="mw-deck-tape mw-np-ticket-tape absolute rounded-[2px]" />;

  if (!next?.name) {
    return (
      <div data-testid="np-next-ticket" className="mw-np-tile mw-np-ticket mw-deck">
        {tape}
        <img src="/stickers/snoopy/snoopy-sleeping.webp" alt="" className="mw-np-ticket-cover object-contain" />
        <span className="mw-np-ticket-words font-pixel text-[var(--color-dark)]">
          <span className="block text-caption">Next</span>
          <span className="block text-body font-bold leading-5 truncate">Nothing yet</span>
        </span>
      </div>
    );
  }

  const artists = next.artists?.map((a) => a.name).join(', ');
  const label = isAgain ? 'Again' : 'Next';
  return (
    <button
      type="button"
      data-testid="np-next-ticket"
      onClick={() => {
        haptic('tap');
        noteSkip(1);
        onPlayNext();
      }}
      aria-label={`${label}: ${next.name}${artists ? ` by ${artists}` : ''}. Play it now`}
      title={artists ? `${next.name} · ${artists}` : next.name}
      className="mw-np-tile mw-np-ticket mw-deck mw-btn"
    >
      {tape}
      <span className="mw-np-ticket-cover mw-np-ticket-record">
        <SongSwap songKey={next.id ?? next.uri} travel="cover" className="w-full h-full rounded-full">
          <img src={pickImage(next.album?.images, 52) || FALLBACK_COVER_URL} alt="" className="w-full h-full object-cover" />
        </SongSwap>
      </span>
      <span className="mw-np-ticket-words font-pixel text-[var(--color-dark)]">
        <span className="block text-caption">{label}</span>
        <SongSwap songKey={next.id ?? next.uri} className="overflow-hidden">
          <span className="block text-body font-bold leading-5 truncate">{next.name}</span>
        </SongSwap>
      </span>
    </button>
  );
});

NextSongTicket.displayName = 'NextSongTicket';
