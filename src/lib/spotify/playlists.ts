import { proxyFetch } from '@/lib/spotifyClient';
import { normalizePlaylistItems } from './library';
import { loadRestOfPages, type Page } from './pages';

export async function getPlaylist(id: string) {
  const data = await proxyFetch(`/playlists/${id}`);
  if (!data) return null;
  const total = data.items?.total ?? data.tracks?.total ?? (Array.isArray(data.items) ? data.items.length : (Array.isArray(data.tracks?.items) ? data.tracks.items.length : 0));
  return {
    ...data,
    total_tracks: total,
    tracks: data.tracks || (data.items?.items ? { total, items: data.items.items } : { total, items: [] }),
    items: data.items || data.tracks?.items || []
  };
}

/** The first page of a playlist. `count` is how many entries Spotify sent, songs or not. */
export async function getPlaylistItems(id: string) {
  // February 2026: exclusively use /playlists/{id}/items
  let failure: unknown = null;
  const keepFailure = (error: unknown) => {
    failure ??= error;
    return null;
  };
  let data = await proxyFetch(`/playlists/${id}/items?limit=100`).catch(keepFailure);
  if (!data || !data.items) {
    // Fallback: fetch playlist directly which contains initial items/tracks metadata if available
    const playlist = await proxyFetch(`/playlists/${id}`).catch(keepFailure);
    if (playlist && (playlist.items?.items || playlist.items || playlist.tracks?.items)) {
      const pItems = playlist.items?.items || (Array.isArray(playlist.items) ? playlist.items : playlist.tracks?.items) || [];
      data = {
        total: playlist.items?.total ?? playlist.tracks?.total ?? pItems.length,
        items: pItems
      };
    }
  }
  if (!data || !data.items) {
    // Spotify keeps the songs of other people's playlists to itself. Everything else is a real failure.
    const status = (failure as { status?: number } | null)?.status;
    if (failure && status !== 403 && status !== 404) throw failure;
    return null;
  }
  
  // Normalize track items using the specific playlist item logic (handles item.item and item.track)
  const items = normalizePlaylistItems(data.items);
  return {
    ...data,
    total: data.total ?? items.length,
    count: data.items.length,
    items
  };
}

export async function getPlaylistItemsPage(id: string, offset: number): Promise<Page | null> {
  const data = await proxyFetch(`/playlists/${id}/items?limit=100&offset=${offset}`);
  if (!data?.items) return null;
  return { items: normalizePlaylistItems(data.items, offset), count: data.items.length, total: data.total ?? 0 };
}

const PLAYLISTS_PER_PAGE = 50;

/** Every playlist in the library: your own first, then the ones you follow. */
export async function getMyPlaylists(
  loadUserId: Promise<string | undefined>,
  onFirstPage?: (playlists: any[]) => void
) {
  const [userId, first] = await Promise.all([
    loadUserId,
    proxyFetch(`/me/playlists?limit=${PLAYLISTS_PER_PAGE}`),
  ]);
  const arrange = (playlists: any[]) => {
    const all = playlists
      .filter(Boolean)
      .map((p) => ({ ...p, canEdit: !userId || p.owner?.id === userId || p.collaborative === true }));
    if (!userId) return all;
    const isOwn = (p: any) => p.owner?.id === userId;
    return [...all.filter(isOwn), ...all.filter((p) => !isOwn(p))];
  };
  const firstItems: any[] = first?.items || [];
  const total = first?.total ?? firstItems.length;
  if (firstItems.length < total) onFirstPage?.(arrange(firstItems));
  const rest = await loadRestOfPages({
    startAt: firstItems.length || total,
    total,
    loadPage: async (offset) => {
      const page = await proxyFetch(`/me/playlists?limit=${PLAYLISTS_PER_PAGE}&offset=${offset}`);
      return page?.items ? { items: page.items, count: page.items.length, total: page.total ?? total } : null;
    },
  });
  return arrange([...firstItems, ...rest]);
}

export async function createPlaylist(data: { name: string, description?: string, public?: boolean }) {
  return await proxyFetch(`/me/playlists`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

export async function updatePlaylist(playlistId: string, data: { name?: string, description?: string, public?: boolean }) {
  return await proxyFetch(`/playlists/${playlistId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

export async function addItemsToPlaylist(playlistId: string, uris: string[]) {
  return await proxyFetch(`/playlists/${playlistId}/items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uris }),
  });
}

export async function removeItemsFromPlaylist(playlistId: string, uri: string, snapshot_id?: string) {
  const body = JSON.stringify({
    items: [{ uri }],
    ...(snapshot_id ? { snapshot_id } : {})
  });
  return await proxyFetch(`/playlists/${playlistId}/items`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
}

export async function reorderPlaylistItems(playlistId: string, range_start: number, insert_before: number, snapshot_id?: string) {
  const body = JSON.stringify({
    range_start,
    insert_before,
    range_length: 1,
    ...(snapshot_id ? { snapshot_id } : {})
  });
  return await proxyFetch(`/playlists/${playlistId}/items`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
}

export async function removePlaylistFromLibrary(playlistId: string) {
  return await proxyFetch(`/me/library?uris=spotify:playlist:${playlistId}`, {
    method: 'DELETE'
  });
}
