import { proxyFetch } from '@/lib/spotifyClient';
import type { Page } from './pages';

export async function getArtist(id: string) {
  return await proxyFetch(`/artists/${id}`);
}

export async function getArtistAlbums(id: string) {
  // Fetch albums, without include_groups in case it causes 400 Bad Request
  return await proxyFetch(`/artists/${id}/albums?limit=10&offset=0`);
}

/** Spotify gives an artist's releases ten at a time. */
export async function getArtistAlbumsPage(id: string, offset: number): Promise<Page | null> {
  const page = await proxyFetch(`/artists/${id}/albums?limit=10&offset=${offset}`);
  return page?.items ? { items: page.items, count: page.items.length, total: page.total ?? 0 } : null;
}
