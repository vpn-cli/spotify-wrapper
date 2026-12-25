/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Spotify's own queue, for when the app has no list of its own (for example a playlist of somebody else).
 * It lives in the query cache, so the part of the app that holds the cache lends it out here.
 */
let readLiveQueue: (() => any[]) | null = null;

export function setLiveQueueReader(reader: (() => any[]) | null): () => void {
  readLiveQueue = reader;
  return () => {
    if (readLiveQueue === reader) readLiveQueue = null;
  };
}

export function getLiveQueue(): any[] {
  return readLiveQueue?.() ?? [];
}
