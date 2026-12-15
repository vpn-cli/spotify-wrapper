"use client";

import { useContext } from "react";
import { QueryClientContext, type QueryClient } from "@tanstack/react-query";
import { getPlaylist, getPlaylistItems } from "@/lib/spotify/playlists";
import { getArtist, getArtistAlbums } from "@/lib/spotify/artists";
import { getAlbum } from "@/lib/spotify/albums";

export function useOptionalQueryClient(): QueryClient | undefined {
  return useContext(QueryClientContext);
}

function preloadImageUrl(url?: string | null) {
  if (!url || typeof Image === "undefined") return;
  const img = new Image();
  img.src = url;
}

export function prefetchPlaylistDetail(
  queryClient: QueryClient | undefined,
  playlistId: string,
  imageUrl?: string | null
) {
  if (!playlistId) return;
  preloadImageUrl(imageUrl);
  if (!queryClient) return;
  void queryClient.prefetchQuery({
    queryKey: ["spotify", "playlist", playlistId],
    queryFn: () => getPlaylist(playlistId),
    staleTime: 5 * 60 * 1000,
  });
  void queryClient.prefetchQuery({
    queryKey: ["spotify", "playlistItems", playlistId],
    queryFn: () => getPlaylistItems(playlistId),
    staleTime: 5 * 60 * 1000,
  });
}

export function prefetchArtistDetail(
  queryClient: QueryClient | undefined,
  artistId: string,
  imageUrl?: string | null
) {
  if (!artistId) return;
  preloadImageUrl(imageUrl);
  if (!queryClient) return;
  void queryClient.prefetchQuery({
    queryKey: ["spotify", "artist", artistId],
    queryFn: () => getArtist(artistId),
    staleTime: 5 * 60 * 1000,
  });
  void queryClient.prefetchQuery({
    queryKey: ["spotify", "artistAlbums", artistId],
    queryFn: () => getArtistAlbums(artistId),
    staleTime: 5 * 60 * 1000,
  });
}

export function prefetchAlbumDetail(
  queryClient: QueryClient | undefined,
  albumId: string,
  imageUrl?: string | null
) {
  if (!albumId) return;
  preloadImageUrl(imageUrl);
  if (!queryClient) return;
  void queryClient.prefetchQuery({
    queryKey: ["spotify", "album", albumId],
    queryFn: () => getAlbum(albumId),
    staleTime: 5 * 60 * 1000,
  });
}
