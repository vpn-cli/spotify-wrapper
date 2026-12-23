import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { restoreOrder, shuffled } from '@/components/music/playback/queueOrder';

export type RepeatMode = 'off' | 'context' | 'track';
export type AccountTier = 'premium' | 'free' | 'unknown';

export interface QueueItem {
  track: any;
  contextUri?: string;
}

interface SpotifyPlayerState {
  player: any | null;
  deviceId: string | null;
  isReady: boolean;
  isActive: boolean;
  currentTrack: any | null;
  isPaused: boolean;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  position: number;
  duration: number;
  error: string | null;
  accountTier: AccountTier;
  
  queue: QueueItem[];
  queueIndex: number;
  /** The list was changed since Spotify got it, so the app starts the next song itself. */
  orderChanged: boolean;
  /** The playlist or album whose own order the queue still follows. */
  queueContextUri: string | null;
  /** The list before shuffle was turned on. Not kept over a refresh. */
  unshuffledQueue: QueueItem[] | null;

  setPlayer: (player: any) => void;
  setDeviceId: (id: string | null) => void;
  setIsReady: (ready: boolean) => void;
  setIsActive: (active: boolean) => void;
  setCurrentTrack: (track: any) => void;
  setIsPaused: (paused: boolean) => void;
  setIsShuffle: (shuffle: boolean) => void;
  setRepeatMode: (mode: RepeatMode) => void;
  setPosition: (pos: number) => void;
  setDuration: (dur: number) => void;
  setError: (err: string | null) => void;

  addToQueue: (track: any, contextUri?: string) => void;
  addTracksToQueue: (items: QueueItem[]) => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
  setQueueIndex: (index: number) => void;
  /** Replaces the list with one that Spotify has, or gets right after. */
  setQueue: (queue: QueueItem[]) => void;
  startQueue: (list: { queue: QueueItem[]; index: number; contextUri?: string | null; original?: QueueItem[] | null }) => void;
  /** Replaces the list with one that Spotify does not have yet. */
  editQueue: (queue: QueueItem[]) => void;
  /** Removes everything after the current song. */
  clearUpcoming: () => void;
  removeQueueItem: (item: QueueItem) => void;
  /**
   * Adds the rest of a list that was still loading when it started to play. `items` is the whole list so far.
   * False when another list plays now.
   */
  extendQueue: (contextUri: string, items: QueueItem[]) => boolean;
  setShuffleOrder: (on: boolean) => void;
  setOrderChanged: (changed: boolean) => void;
  reorderQueue: (startIndex: number, endIndex: number) => void;
  setAccountTier: (tier: AccountTier) => void;
}

/** The listener changed the list: Spotify does not know, and it no longer follows a playlist's own order. */
const EDITED = { orderChanged: true, queueContextUri: null };
const UNCHANGED = { orderChanged: false, queueContextUri: null, unshuffledQueue: null };

/** Browsers keep about 5 MB for a site. A list of thousands of songs is more than that, so save the part around now. */
const SAVED_BEFORE = 20;
const SAVED_SONGS = 200;
let lastSaved: { from: QueueItem[]; index: number; part: { queue: QueueItem[]; queueIndex: number; queueContextUri: null } } | null = null;

function savedPart(queue: QueueItem[], queueIndex: number, queueContextUri: string | null) {
  if (queue.length <= SAVED_SONGS) return { queue, queueIndex, queueContextUri };
  if (lastSaved?.from === queue && lastSaved.index === queueIndex) return lastSaved.part;
  const start = Math.max(0, Math.min(queueIndex - SAVED_BEFORE, queue.length - SAVED_SONGS));
  const part = { queue: queue.slice(start, start + SAVED_SONGS), queueIndex: queueIndex - start, queueContextUri: null };
  lastSaved = { from: queue, index: queueIndex, part };
  return part;
}

export const useSpotifyPlayerStore = create<SpotifyPlayerState>()(
  persist(
    (set, get) => ({
      player: null,
      deviceId: null,
      isReady: false,
      isActive: false,
      currentTrack: null,
      isPaused: true,
      isShuffle: false,
      repeatMode: 'off',
      position: 0,
      duration: 0,
      error: null,
      accountTier: 'unknown',
      
      queue: [],
      queueIndex: -1,
      orderChanged: false,
      queueContextUri: null,
      unshuffledQueue: null,

      setPlayer: (player) => set({ player }),
      setDeviceId: (deviceId) => set({ deviceId }),
      setIsReady: (isReady) => set({ isReady }),
      setIsActive: (isActive) => set({ isActive }),
      setCurrentTrack: (currentTrack) => set((state) => ({
        currentTrack,
        duration: currentTrack?.duration_ms || state.duration
      })),
      setIsPaused: (isPaused) => set({ isPaused }),
      setIsShuffle: (isShuffle) => set({ isShuffle }),
      setRepeatMode: (repeatMode) => set({ repeatMode }),
      setPosition: (position) => set({ position }),
      setDuration: (duration) => set({ duration }),
      setError: (error) => set({ error }),
      setAccountTier: (tier) => {
        const normalized: AccountTier = tier === 'premium' ? 'premium' : tier === 'unknown' ? 'unknown' : 'free';
        set({ accountTier: normalized });
      },

      addToQueue: (track, contextUri) => set((state) => ({
        queue: [...state.queue, { track, contextUri }],
        ...EDITED,
      })),
      addTracksToQueue: (items) => set((state) => ({ queue: [...state.queue, ...items], ...EDITED })),
      removeFromQueue: (index) => set((state) => {
        const newQueue = [...state.queue];
        newQueue.splice(index, 1);
        
        // Adjust queueIndex
        let newIndex = state.queueIndex;
        if (index <= state.queueIndex) {
          newIndex--;
        }
        
        // Sanity bounds check just in case, although newIndex can be -1
        if (newIndex < -1) newIndex = -1;
        
        return { queue: newQueue, queueIndex: newIndex, ...EDITED };
      }),
      removeQueueItem: (item) => {
        const { queue, removeFromQueue } = get();
        let index = queue.indexOf(item);
        if (index === -1) index = queue.map((q) => q.track?.uri).lastIndexOf(item.track?.uri);
        if (index !== -1) removeFromQueue(index);
      },
      clearQueue: () => set({ queue: [], queueIndex: -1, ...UNCHANGED }),
      clearUpcoming: () => set((state) => {
        if (state.queue.length > 0 && state.queueIndex >= 0) {
          return { queue: state.queue.slice(0, state.queueIndex + 1), ...EDITED };
        }
        return state.currentTrack
          ? { queue: [{ track: state.currentTrack }], queueIndex: 0, ...EDITED }
          : { queue: [], queueIndex: -1, ...UNCHANGED };
      }),
      setQueueIndex: (queueIndex) => set({ queueIndex }),
      setQueue: (queue) => set({ queue, ...UNCHANGED }),
      startQueue: ({ queue, index, contextUri, original }) => set({
        queue,
        queueIndex: index,
        orderChanged: false,
        queueContextUri: contextUri ?? null,
        unshuffledQueue: original ?? null,
      }),
      editQueue: (queue) => set({ queue, ...EDITED }),
      extendQueue: (contextUri, items) => {
        const state = get();
        const known = state.unshuffledQueue ?? state.queue;
        const isSameList =
          known.length > 0 && known[0].contextUri === contextUri && known[0].track?.uri === items[0]?.track?.uri;
        // An edited list stays as the listener left it.
        if (!isSameList || (!state.unshuffledQueue && state.queueContextUri !== contextUri)) return false;
        const more = items.slice(known.length);
        if (more.length === 0) return true;
        if (state.unshuffledQueue) {
          const played = state.queue.slice(0, state.queueIndex + 1);
          const upcoming = state.queue.slice(state.queueIndex + 1);
          set({
            queue: [...played, ...shuffled([...upcoming, ...more])],
            unshuffledQueue: [...state.unshuffledQueue, ...more],
            orderChanged: true,
          });
        } else {
          set({ queue: [...state.queue, ...more] });
        }
        return true;
      },
      setShuffleOrder: (on) => set((state) => {
        const { queue, queueIndex, unshuffledQueue } = state;
        const current = queue[queueIndex];
        if (on) {
          const others = queue.filter((_, i) => i !== queueIndex);
          return {
            isShuffle: true,
            queue: current ? [current, ...shuffled(others)] : shuffled(queue),
            queueIndex: current ? 0 : queueIndex,
            unshuffledQueue: queue,
            queueContextUri: null,
            orderChanged: true,
          };
        }
        if (!unshuffledQueue) return { isShuffle: false };
        const back = restoreOrder(unshuffledQueue, queue);
        return {
          isShuffle: false,
          queue: back,
          queueIndex: current ? Math.max(0, back.findIndex((item) => item.track?.uri === current.track?.uri)) : queueIndex,
          unshuffledQueue: null,
          queueContextUri: null,
          orderChanged: true,
        };
      }),
      setOrderChanged: (orderChanged) => set({ orderChanged }),
      reorderQueue: (startIndex, endIndex) => set((state) => {
        const newQueue = [...state.queue];
        const [removed] = newQueue.splice(startIndex, 1);
        newQueue.splice(endIndex, 0, removed);

        let newIndex = state.queueIndex;
        if (startIndex === state.queueIndex) {
          newIndex = endIndex;
        } else if (startIndex < state.queueIndex && endIndex >= state.queueIndex) {
          newIndex--;
        } else if (startIndex > state.queueIndex && endIndex <= state.queueIndex) {
          newIndex++;
        }

        return { queue: newQueue, queueIndex: newIndex, ...EDITED };
      })
    }),
    {
      name: 'kawaii_spotify_player_cache',
      partialize: (state) => ({
        currentTrack: state.currentTrack,
        duration: state.duration,
        repeatMode: state.repeatMode,
        isShuffle: state.isShuffle,
        ...savedPart(state.queue, state.queueIndex, state.queueContextUri),
      }),
    }
  )
);
