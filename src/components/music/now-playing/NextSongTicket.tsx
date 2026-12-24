"use client";

import { moments, stickerSrc } from '../stickerConfig';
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
  /** False while Now Playing is closed or covered: the ticket asks Spotify for nothing then. */
  isActive: boolean;
}

const WORDS = 'mw-np-ticket-words font-pixel text-[var(--color-dark)]';
const TITLE = 'block text-body font-bold leading-5 truncate';

/**
 * A paper ticket with the next song, between Lyrics and Snoopy (phones). A tap plays it now.
 * When nothing comes after this song, Snoopy sleeps on the ticket and it is not a button.
 */
export const NextSongTicket = memo(function NextSongTicket({ onPlayNext, isActive }: NextSongTicketProps) {
  const next = useNextSong(isActive);
  const song = next.kind === 'song' ? next.song : null;
  const isAgain = useSpotifyPlayerStore((s) => s.repeatMode === 'track' && Boolean(song) && s.currentTrack?.id === song?.id);
  const tape = <span aria-hidden="true" className="mw-deck-tape mw-np-ticket-tape absolute rounded-[2px]" />;

  if (next.kind === 'none' || next.kind === 'asking') {
    const isAsking = next.kind === 'asking';
    return (
      <div data-testid="np-next-ticket" aria-busy={isAsking || undefined} className="mw-np-tile mw-np-ticket mw-deck">
        {tape}
        {isAsking ? (
          <span className="mw-np-ticket-cover mw-np-ticket-record bg-[var(--color-muted)]" />
        ) : (
          <img src={stickerSrc(moments.nothingNext)} alt="" className="mw-np-ticket-cover object-contain" />
        )}
        <span className={WORDS}>
          <span className="block text-caption">Next</span>
          <span className={TITLE}>{isAsking ? '\u00a0' : 'Nothing yet'}</span>
        </span>
      </div>
    );
  }

  const artists = song?.artists?.map((a) => a.name).join(', ');
  const name = song?.name ?? 'A surprise';
  const label = isAgain ? 'Again' : 'Next';
  const songKey = song?.id ?? song?.uri ?? 'surprise';
  return (
    <button
      type="button"
      data-testid="np-next-ticket"
      onClick={() => {
        haptic('tap');
        noteSkip(1);
        onPlayNext();
      }}
      aria-label={`${label}: ${name}${artists ? ` by ${artists}` : ''}. Play it now`}
      title={artists ? `${name} · ${artists}` : name}
      className="mw-np-tile mw-np-ticket mw-deck mw-btn"
    >
      {tape}
      <span className="mw-np-ticket-cover mw-np-ticket-record bg-[var(--color-muted)]">
        {song && (
          <SongSwap songKey={songKey} travel="cover" className="w-full h-full rounded-full">
            <img src={pickImage(song.album?.images, 52) || FALLBACK_COVER_URL} alt="" className="w-full h-full object-cover" />
          </SongSwap>
        )}
      </span>
      <span className={WORDS}>
        <span className="block text-caption">{label}</span>
        <SongSwap songKey={songKey} className="overflow-hidden">
          <span className={TITLE}>{name}</span>
        </SongSwap>
      </span>
    </button>
  );
});

NextSongTicket.displayName = 'NextSongTicket';
