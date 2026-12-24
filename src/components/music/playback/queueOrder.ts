/* eslint-disable @typescript-eslint/no-explicit-any */
import type { QueueItem, RepeatMode } from '@/store/spotifyStore';

/**
 * The order rules of the queue. The list in the app is the order that plays: Spotify gets that list
 * when a song starts, and the app starts the next song itself when Spotify would play a different one.
 */

/** Spotify takes a list of songs in one request. Longer lists go in parts, from the song that starts. */
export const MAX_URIS_PER_REQUEST = 100;

/** The queue screens draw this many rows. A list of hundreds of rows makes a phone slow, and nobody reads it. */
export const QUEUE_ROWS_SHOWN = 200;

type TrackLike = { uri?: string; name?: string; artists?: { name?: string }[]; linked_from?: { uri?: string } | null };

export function shuffled<T>(items: T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A list of recent songs can hold a song many times. It should play once. */
export function uniqueSongs<T extends TrackLike>(tracks: T[]): T[] {
  const seen = new Set<string | undefined>();
  return tracks.filter((track) => !seen.has(track?.uri) && seen.add(track?.uri));
}

export interface QueuePlan {
  queue: QueueItem[];
  index: number;
  /** The list before shuffling, so that shuffle off can bring it back. */
  original: QueueItem[] | null;
}

/** Puts a new list in playing order. `startIndex` null means "play it", with no song picked. */
export function planQueue(items: QueueItem[], startIndex: number | null, isShuffle: boolean): QueuePlan {
  if (!isShuffle) return { queue: items, index: startIndex ?? 0, original: null };
  if (startIndex === null) return { queue: shuffled(items), index: 0, original: items };
  const others = items.filter((_, i) => i !== startIndex);
  return { queue: [items[startIndex], ...shuffled(others)], index: 0, original: items };
}

/** Brings the first order back. Songs added since then stay at the end, removed songs stay out. */
export function restoreOrder(original: QueueItem[], queue: QueueItem[]): QueueItem[] {
  const left = new Map<string, QueueItem[]>();
  for (const item of queue) {
    const uri = item.track?.uri ?? '';
    left.set(uri, [...(left.get(uri) ?? []), item]);
  }
  const back = original.filter((item) => left.get(item.track?.uri ?? '')?.shift());
  const added = new Set(Array.from(left.values()).flat());
  return [...back, ...queue.filter((item) => added.has(item))];
}

/** The same song, also when Spotify swaps it for another release of it (a "relinked" track). */
export function isSameSong(a: TrackLike | null | undefined, b: TrackLike | null | undefined): boolean {
  if (!a || !b) return false;
  if (a.uri && a.uri === b.uri) return true;
  if (a.linked_from?.uri && a.linked_from.uri === b.uri) return true;
  if (b.linked_from?.uri && b.linked_from.uri === a.uri) return true;
  return Boolean(a.name && a.name === b.name && a.artists?.[0]?.name && a.artists[0].name === b.artists?.[0]?.name);
}

/** Finds a song in the queue. A song can be in it twice, so look from the current place onwards first. */
export function locateInQueue(queue: QueueItem[], track: TrackLike | null | undefined, queueIndex: number): number {
  if (!track || queue.length === 0) return -1;
  const from = Math.max(0, queueIndex);
  const search = (matches: (item: QueueItem) => boolean) => {
    for (let step = 0; step < queue.length; step++) {
      const i = (from + step) % queue.length;
      if (matches(queue[i])) return i;
    }
    return -1;
  };
  const exact = search((item) => item.track?.uri === track.uri);
  return exact !== -1 ? exact : search((item) => isSameSong(track, item.track));
}

const isPlayableUri = (uri: unknown): uri is string =>
  typeof uri === 'string' && (uri.startsWith('spotify:track:') || uri.startsWith('spotify:episode:'));

export interface UriRequest {
  uris: string[];
  offset: { position: number };
}

/** The part of the queue that Spotify gets: all of a short list, or the next 100 songs of a long one. */
export function buildUriRequest(queue: QueueItem[], index: number): UriRequest {
  const start = queue.length <= MAX_URIS_PER_REQUEST ? 0 : index;
  const part = queue.slice(start, start + MAX_URIS_PER_REQUEST);
  const uris: string[] = [];
  let position = 0;
  part.forEach((item, i) => {
    if (start + i === index) position = uris.length;
    // Songs from the listener's own computer can't play here, and Spotify refuses the whole list for one of them.
    if (isPlayableUri(item.track?.uri)) uris.push(item.track.uri);
  });
  return { uris, offset: { position: Math.min(position, Math.max(0, uris.length - 1)) } };
}

/** What the app knows about Spotify's side of the order. It changes with each request and each player event. */
const spotifySide = {
  shuffle: undefined as boolean | undefined,
  /** The last song of the part that Spotify got, when the queue goes on after it. */
  partEndsWith: null as string | null,
  requests: 0,
  lastRequestEnd: 0,
  /** Ends when the last request in the line has its answer. */
  line: Promise.resolve() as Promise<unknown>,
};

let newestTicket = 0;

/** Each press that starts a song takes a ticket. When a newer press comes, the older one must change nothing any more. */
export function takePlayTicket(): number {
  newestTicket += 1;
  return newestTicket;
}

export function isNewestPlay(ticket: number): boolean {
  return ticket === newestTicket;
}

export function noteSpotifyShuffle(on: boolean | undefined): void {
  if (typeof on === 'boolean') spotifySide.shuffle = on;
}

export function getSpotifyShuffle(): boolean | undefined {
  return spotifySide.shuffle;
}

export function noteSentPart(queue: QueueItem[], index: number): void {
  const last = queue[index + MAX_URIS_PER_REQUEST - 1];
  const goesOn = queue.length > MAX_URIS_PER_REQUEST && index + MAX_URIS_PER_REQUEST < queue.length;
  spotifySide.partEndsWith = goesOn ? last?.track?.uri ?? null : null;
}

/** True while a play request from the app is on its way: player events then still belong to the old song. */
export function isPlayRequestRunning(): boolean {
  return spotifySide.requests > 0;
}

/** When the last play request got its answer. The player's report about it comes a moment later. */
export function lastPlayRequestEnd(): number {
  return spotifySide.lastRequestEnd;
}

/** A request that hangs holds the next one back for this long at most. */
const MAX_WAIT_IN_LINE_MS = 1500;

/**
 * Sends one play request at a time, so that Spotify gets them in the order of the presses. Of the ones that
 * wait, only the newest press goes out: an older one gives `undefined` without a request.
 */
export async function runPlayRequest<T>(send: () => Promise<T>, ticket?: number): Promise<T | undefined> {
  const before = spotifySide.requests > 0 ? spotifySide.line : null;
  spotifySide.requests += 1;
  const mine = (async () => {
    if (before) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([before, new Promise((done) => { timer = setTimeout(done, MAX_WAIT_IN_LINE_MS); })]);
      clearTimeout(timer);
      if (ticket !== undefined && !isNewestPlay(ticket)) return undefined;
    }
    return send();
  })();
  spotifySide.line = mine.catch(() => {});
  try {
    return await mine;
  } finally {
    spotifySide.requests -= 1;
    spotifySide.lastRequestEnd = Date.now();
  }
}

export function resetSpotifySide(): void {
  spotifySide.shuffle = undefined;
  spotifySide.partEndsWith = null;
  spotifySide.requests = 0;
  spotifySide.lastRequestEnd = 0;
  spotifySide.line = Promise.resolve();
}

export interface OrderState {
  queue: QueueItem[];
  queueIndex: number;
  repeatMode: RepeatMode;
  orderChanged: boolean;
  currentTrack: any;
}

/** True when Spotify, left alone, would not play the song that the app shows as next. */
export function spotifyWouldStray(state: OrderState, spotifyHasNext: boolean, nextIndex: number | null): boolean {
  if (state.queue.length === 0 || state.repeatMode === 'track') return false;
  if (state.orderChanged || spotifySide.shuffle === true) return true;
  if (nextIndex === null) return false;
  return !spotifyHasNext || (spotifySide.partEndsWith !== null && spotifySide.partEndsWith === state.currentTrack?.uri);
}
