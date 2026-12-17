import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { useToastStore } from '@/store/toastStore';
import { getSharedPositionMs } from '@/components/music/playback/playbackClock';
import { formatCount } from '@/lib/plural';
import {
  isValidContextUri,
  resolveQueueTrack,
} from '@/components/music/playback/playbackHelpers';

interface PendingQueueEntry {
  id: string;
  uri: string;
  track: any;
  contextUri?: string;
  deviceId?: string | null;
  sent: boolean;
}

const pendingEntries: PendingQueueEntry[] = [];
let lifecycleListenersAttached = false;

function removeStoreEntry(entry: PendingQueueEntry) {
  const store = useSpotifyPlayerStore.getState();
  const idx = store.queue.findIndex(
    (q) => q.track?.uri === entry.uri && (!entry.contextUri || q.contextUri === entry.contextUri)
  );
  if (idx !== -1) {
    store.removeFromQueue(idx);
  }
}

async function sendQueueEntry(entry: PendingQueueEntry, keepalive = false): Promise<boolean> {
  if (entry.sent) return true;
  entry.sent = true;
  try {
    if (keepalive && typeof fetch === 'function') {
      const url = `/api/spotify/proxy/me/player/queue?uri=${encodeURIComponent(entry.uri)}${
        entry.deviceId ? `&device_id=${encodeURIComponent(entry.deviceId)}` : ''
      }`;
      const res = await fetch(url, { method: 'POST', keepalive: true });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return true;
    }
    const { addTrackToPlayerQueue } = await import('@/lib/spotify/player');
    await addTrackToPlayerQueue(entry.uri, entry.deviceId || undefined);
    return true;
  } catch (err) {
    console.warn('Could not add to Spotify queue:', err);
    removeStoreEntry(entry);
    useToastStore.getState().showToast({ message: "Couldn't add to queue" });
    return false;
  }
}

export async function flushPendingQueue(keepalive = false): Promise<void> {
  if (pendingEntries.length === 0) return;
  const batch = pendingEntries.splice(0, pendingEntries.length);
  for (const entry of batch) {
    await sendQueueEntry(entry, keepalive);
  }
}

function ensureLifecycleListeners() {
  if (lifecycleListenersAttached || typeof window === 'undefined') return;
  lifecycleListenersAttached = true;

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      void flushPendingQueue(false);
    }
  });

  window.addEventListener('pagehide', () => {
    void flushPendingQueue(true);
  });
}

function shouldSendImmediately(): boolean {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    return true;
  }
  const store = useSpotifyPlayerStore.getState();
  if (!store.isPaused && store.duration > 0) {
    const remaining = store.duration - getSharedPositionMs();
    if (remaining < 10_000) return true;
  }
  return false;
}

export async function queueTrackWithUndo(
  trackOrUri: any,
  contextUri?: any,
  targetDevice?: string | null
): Promise<void> {
  ensureLifecycleListeners();
  const resolved = resolveQueueTrack(trackOrUri, contextUri);
  if (!resolved) return;

  const validContext = isValidContextUri(contextUri) ? contextUri : undefined;

  // Flush any earlier pending adds in order before starting a new one
  await flushPendingQueue(false);

  const entry: PendingQueueEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    uri: resolved.uri,
    track: resolved.track,
    contextUri: validContext,
    deviceId: targetDevice,
    sent: false,
  };

  // Show in Up Next at once
  useSpotifyPlayerStore.getState().addToQueue(resolved.track, validContext);

  if (shouldSendImmediately()) {
    const ok = await sendQueueEntry(entry, false);
    if (ok) {
      useToastStore.getState().showToast({
        message: 'Added to queue',
        onUndo: () => {
          removeStoreEntry(entry);
        },
      });
    }
    return;
  }

  pendingEntries.push(entry);

  useToastStore.getState().showToast({
    message: 'Added to queue',
    onUndo: () => {
      const idx = pendingEntries.findIndex((e) => e.id === entry.id);
      if (idx !== -1) pendingEntries.splice(idx, 1);
      removeStoreEntry(entry);
    },
    onCommit: async () => {
      const idx = pendingEntries.findIndex((e) => e.id === entry.id);
      if (idx !== -1) pendingEntries.splice(idx, 1);
      await sendQueueEntry(entry, false);
    },
  });
}

export async function queueTracksBatchWithUndo(
  tracks: any[],
  contextUri?: string,
  targetDevice?: string | null
): Promise<void> {
  ensureLifecycleListeners();
  const validContext = isValidContextUri(contextUri) ? contextUri : undefined;
  const entries: PendingQueueEntry[] = [];
  for (const t of tracks) {
    const resolved = resolveQueueTrack(t, validContext);
    if (!resolved) continue;
    entries.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      uri: resolved.uri,
      track: resolved.track,
      contextUri: validContext,
      deviceId: targetDevice,
      sent: false,
    });
  }
  if (entries.length === 0) return;

  await flushPendingQueue(false);

  const store = useSpotifyPlayerStore.getState();
  for (const entry of entries) {
    store.addToQueue(entry.track, validContext);
  }

  const removeAll = () => {
    for (let i = entries.length - 1; i >= 0; i--) {
      removeStoreEntry(entries[i]);
    }
  };

  const message = `Added ${formatCount(entries.length, 'song')} to queue`;

  if (shouldSendImmediately()) {
    for (const entry of entries) {
      const ok = await sendQueueEntry(entry, false);
      if (!ok) {
        removeAll();
        return;
      }
    }
    useToastStore.getState().showToast({
      message,
      onUndo: removeAll,
    });
    return;
  }

  pendingEntries.push(...entries);

  useToastStore.getState().showToast({
    message,
    onUndo: () => {
      for (const entry of entries) {
        const idx = pendingEntries.findIndex((e) => e.id === entry.id);
        if (idx !== -1) pendingEntries.splice(idx, 1);
      }
      removeAll();
    },
    onCommit: async () => {
      for (const entry of entries) {
        const idx = pendingEntries.findIndex((e) => e.id === entry.id);
        if (idx !== -1) pendingEntries.splice(idx, 1);
        await sendQueueEntry(entry, false);
      }
    },
  });
}
