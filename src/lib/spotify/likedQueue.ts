/* eslint-disable @typescript-eslint/no-explicit-any */
import { useSpotifyPlayerStore } from '@/store/spotifyStore';
import { pauseBetweenPages } from './pages';

/** The name of the Liked Songs list in the queue. Spotify itself does not know it, so the songs go one by one. */
export const LIKED_SONGS = 'liked-songs';
export const LIKED_PER_PAGE = 50;
/** Enough for a day of music. The queue is kept in the browser, so it can't be without end. */
const MAX_LIKED_IN_QUEUE = 500;

/** Adds the pages after the one that plays, for as long as that list is still the one that plays. */
export async function addRestOfLikedSongs(options: {
  tracks: any[];
  page: number;
  total: number;
  loadPage: (page: number) => Promise<{ tracks: any[] }>;
}): Promise<void> {
  const { page, total, loadPage } = options;
  const all = [...options.tracks];
  const extend = () =>
    useSpotifyPlayerStore
      .getState()
      .extendQueue(LIKED_SONGS, all.map((track) => ({ track, contextUri: LIKED_SONGS })));

  for (let next = page + 1; next * LIKED_PER_PAGE < total && all.length < MAX_LIKED_IN_QUEUE; next++) {
    await pauseBetweenPages(next - page - 1);
    if (!extend()) return;
    const { tracks } = await loadPage(next);
    if (tracks.length === 0) return;
    all.push(...tracks);
  }
  extend();
}
