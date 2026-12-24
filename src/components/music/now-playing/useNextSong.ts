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

/**
 * The song that the next button plays, by the same rule (computeNextQueueIndex). Without a list of the app it is
 * the next one of Spotify's own queue: the player puts that list in the cache, so this asks Spotify for nothing.
 */
export function useNextSong(): NextSong | null {
  const queue = useSpotifyPlayerStore((s) => s.queue);
  const queueIndex = useSpotifyPlayerStore((s) => s.queueIndex);
  const repeatMode = useSpotifyPlayerStore((s) => s.repeatMode);
  const currentId = useSpotifyPlayerStore((s) => s.currentTrack?.id);
  const { data: spotifyQueue } = usePlayerQueue({ enabled: false });

  if (queue.length === 0) return nextInSpotifyQueue(spotifyQueue, currentId);
  const index = computeNextQueueIndex(repeatMode, queue.length, queueIndex);
  return index === null ? null : ((queue[index]?.track as NextSong | undefined) ?? null);
}
