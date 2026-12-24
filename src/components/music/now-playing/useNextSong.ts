import { usePlayerQueue } from '@/hooks/useSpotify';
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { computeNextQueueIndex } from '../playback/playbackHelpers';

export interface NextSong {
  id?: string;
  uri?: string;
  name?: string;
  artists?: Array<{ name: string }>;
  album?: { images?: Array<{ url: string }> };
}

/** Spotify's own queue, with the song that played when Spotify sent it. */
export interface SpotifyQueue {
  currently_playing?: NextSong | null;
  queue?: NextSong[];
  /** The web player sent this list with the song. It knows two songs at most; Spotify's own list follows. */
  isUnconfirmed?: boolean;
}

/** An empty list of the web player does not mean that nothing comes: it is often empty just after the start. */
export function isUnconfirmedEmpty(list: SpotifyQueue | null | undefined): boolean {
  return Boolean(list?.isUnconfirmed && !list.queue?.length);
}

/**
 * The first song of Spotify's queue. Spotify can answer late, with the list of an older song: then it is
 * the song after the one that plays now.
 */
export function nextInSpotifyQueue(list: SpotifyQueue | null | undefined, currentId: string | undefined): NextSong | null {
  const songs = list?.queue ?? [];
  const isOld = Boolean(list?.currently_playing?.id && currentId && list.currently_playing.id !== currentId);
  const at = isOld ? songs.findIndex((song) => song.id === currentId) : -1;
  return songs[at + 1] ?? null;
}

/** `song`: this one comes next. `none`: nothing comes. `asking`: Spotify was asked. `unknown`: it did not answer. */
export type NextUp = { kind: 'song'; song: NextSong } | { kind: 'none' | 'asking' | 'unknown' };

/**
 * The song that the next button plays, by the same rule (computeNextQueueIndex). Without a list of the app it is
 * the next one of Spotify's own queue. The player puts that list in the cache when the song changes. An app that
 * opens again with the same song has no list yet, so the open player asks for it, once.
 */
export function useNextSong(isActive: boolean): NextUp {
  const queue = useSpotifyPlayerStore((s) => s.queue);
  const queueIndex = useSpotifyPlayerStore((s) => s.queueIndex);
  const repeatMode = useSpotifyPlayerStore((s) => s.repeatMode);
  const currentId = useSpotifyPlayerStore((s) => s.currentTrack?.id);
  const { data: spotifyQueue } = usePlayerQueue({ enabled: false });
  const isWaiting = spotifyQueue === undefined || isUnconfirmedEmpty(spotifyQueue);
  usePlayerQueue({ enabled: isActive && queue.length === 0 && Boolean(currentId) && isWaiting });

  if (queue.length === 0) {
    // Without a song nobody asks Spotify, so there is no answer to wait for.
    if (isWaiting) return { kind: currentId ? 'asking' : 'none' };
    if (!spotifyQueue) return { kind: 'unknown' };
    const song = nextInSpotifyQueue(spotifyQueue, currentId);
    return song ? { kind: 'song', song } : { kind: 'none' };
  }
  const index = computeNextQueueIndex(repeatMode, queue.length, queueIndex);
  const song = index === null ? undefined : (queue[index]?.track as NextSong | undefined);
  return song ? { kind: 'song', song } : { kind: 'none' };
}
