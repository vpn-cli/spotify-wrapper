import type { QueryClient } from "@tanstack/react-query";

/**
 * What a card already knows about an album or an artist: the name and the picture. The detail page shows
 * it at once and fills in the rest when Spotify answers. Without it the page starts with one line of
 * "Loading", and the cover has no place to fly to.
 */
const previews = new Map<string, any>();

export function rememberPreview(kind: "album" | "artist", entity: any): void {
  if (entity?.id && entity.name) previews.set(`${kind}:${entity.id}`, entity);
}

export function previewOf(kind: "album" | "artist", id: string): any | undefined {
  return previews.get(`${kind}:${id}`);
}

/** Playlists need no memory of their own: the list of the user's playlists is loaded on every page. */
export function playlistPreview(queryClient: QueryClient | undefined, id: string): any | undefined {
  const playlists = queryClient?.getQueryData<any[]>(["spotify", "playlists"]);
  return Array.isArray(playlists) ? playlists.find((p) => p?.id === id) : undefined;
}
