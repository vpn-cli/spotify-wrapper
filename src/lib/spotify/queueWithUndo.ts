/* eslint-disable @typescript-eslint/no-explicit-any */
import { useSpotifyPlayerStore, type QueueItem } from '@/store/spotifyStore';
import { useToastStore } from '@/store/toastStore';
import { getLiveQueue } from '@/components/music/playback/liveQueue';
import { formatCount } from '@/lib/plural';
import { isValidContextUri, resolveQueueTrack } from '@/components/music/playback/playbackHelpers';

/**
 * Adds songs at the end of the queue. They stay in the app: Spotify's own queue can't be changed or cleared
 * afterwards and plays its songs before everything else, so a song sent there would not play where it shows.
 */
function addToEnd(tracks: any[], contextUri?: any): QueueItem[] {
  const context = isValidContextUri(contextUri) ? contextUri : undefined;
  const items = tracks
    .map((track) => resolveQueueTrack(track, contextUri))
    .filter((resolved) => resolved !== null)
    .map((resolved): QueueItem => ({ track: resolved.track, contextUri: context }));
  if (items.length === 0) return items;

  const store = useSpotifyPlayerStore.getState();
  if (store.queue.length === 0) {
    // Spotify's list is on screen: take it over first, so that the new songs come after it.
    store.setQueue(getLiveQueue().map((track): QueueItem => ({ track })));
    store.setQueueIndex(-1);
  }
  store.addTracksToQueue(items);
  return items;
}

function removeAgain(items: QueueItem[]): void {
  for (const item of [...items].reverse()) {
    useSpotifyPlayerStore.getState().removeQueueItem(item);
  }
}

export function queueTrackWithUndo(trackOrUri: any, contextUri?: any): void {
  const items = addToEnd([trackOrUri], contextUri);
  if (items.length === 0) return;
  useToastStore.getState().showToast({ message: 'Added to queue', onUndo: () => removeAgain(items) });
}

export function queueTracksBatchWithUndo(tracks: any[], contextUri?: string): void {
  const items = addToEnd(tracks, contextUri);
  if (items.length === 0) return;
  useToastStore.getState().showToast({
    message: `Added ${formatCount(items.length, 'song')} to queue`,
    onUndo: () => removeAgain(items),
  });
}
