import type { QueryClient } from '@tanstack/react-query';
import { proxyFetch } from '@/lib/spotifyClient';

export interface SongLikeChange {
  trackId: string;
  /** What the person saw when they tapped. The song gets the opposite. */
  isSaved: boolean;
}

export interface SongLikeResult {
  trackId: string;
  newStatus: boolean;
}

export interface SongLikes {
  mutateAsync: (change: SongLikeChange) => Promise<SongLikeResult>;
  mutate: (
    change: SongLikeChange,
    callbacks?: { onSuccess?: (result: SongLikeResult) => void; onError?: (error: unknown) => void }
  ) => void;
}

interface RunningChange {
  /** What Spotify has now. */
  confirmed: boolean;
  /** False when the tap came before Spotify had told the status: `confirmed` is then only a guess. */
  isKnown: boolean;
  /** What the person wants: their last tap. */
  wanted: boolean;
  /** The caller that hears the end. An earlier caller is done as soon as a later tap takes over. */
  settle: { resolve: () => void; reject: (error: unknown) => void };
}

export const savedSongKey = (trackId: string) => ['spotify', 'saved', trackId];

/**
 * Saves a song to Liked Songs, or removes it. The new state is in the cache at once and goes back if
 * Spotify refuses. Requests for one song go one after the other, and only for the last tap, so a fast
 * double tap ends as the person left it.
 *
 * It is not a useMutation: that draws its owner again at each step of the request, and the owner is the
 * whole app (SpotifyPlayerUI). That is what made the star slow.
 */
function createSongLikes(queryClient: QueryClient): SongLikes {
  const running = new Map<string, RunningChange>();

  const show = (trackId: string, saved: boolean) => {
    const queryKey = savedSongKey(trackId);
    // A status answer that is on its way would put the old state back.
    void queryClient.cancelQueries({ queryKey, exact: true });
    queryClient.setQueryData(queryKey, saved);
  };

  const send = async (trackId: string, change: RunningChange) => {
    while (change.confirmed !== change.wanted) {
      const target = change.wanted;
      try {
        await proxyFetch(`/me/library?uris=spotify:track:${trackId}`, { method: target ? 'PUT' : 'DELETE' });
        change.confirmed = target;
        change.isKnown = true;
      } catch (error) {
        // A later tap took this one back: nothing to say about it.
        if (change.wanted !== target) continue;
        running.delete(trackId);
        if (change.isKnown) show(trackId, change.confirmed);
        else void queryClient.resetQueries({ queryKey: savedSongKey(trackId), exact: true });
        change.settle.reject(error);
        return;
      }
    }
    running.delete(trackId);
    show(trackId, change.confirmed);
    // The list of liked songs is now one song out of date.
    void queryClient.invalidateQueries({ queryKey: ['spotify', 'likedTracks'] });
    change.settle.resolve();
  };

  const mutateAsync = ({ trackId, isSaved }: SongLikeChange): Promise<SongLikeResult> => {
    const newStatus = !isSaved;
    return new Promise<SongLikeResult>((resolve, reject) => {
      const settle = { resolve: () => resolve({ trackId, newStatus }), reject };
      const change = running.get(trackId);
      const isKnown = queryClient.getQueryData(savedSongKey(trackId)) !== undefined;
      show(trackId, newStatus);
      if (change) {
        change.settle.resolve();
        change.settle = settle;
        change.wanted = newStatus;
        return;
      }
      const started: RunningChange = { confirmed: isSaved, isKnown, wanted: newStatus, settle };
      running.set(trackId, started);
      void send(trackId, started);
    });
  };

  return {
    mutateAsync,
    mutate: (change, callbacks) => {
      mutateAsync(change).then(callbacks?.onSuccess, callbacks?.onError ?? (() => {}));
    },
  };
}

const likesByClient = new WeakMap<QueryClient, SongLikes>();

/** One set of running changes per app, so the star in the mini player and the one in the sheet agree. */
export function getSongLikes(queryClient: QueryClient): SongLikes {
  let likes = likesByClient.get(queryClient);
  if (!likes) {
    likes = createSongLikes(queryClient);
    likesByClient.set(queryClient, likes);
  }
  return likes;
}
