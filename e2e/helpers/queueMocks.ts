import type { Page } from '@playwright/test';

/** One mock song for the Queue checks. Each song has its own id, so list keys stay unique. */
export function makeQueueTrack(idx: number, prefix = 'queue') {
  const num = idx + 1;
  return {
    id: `track_${prefix}_${num}`,
    name: `${prefix === 'queue' ? 'Queue' : 'Recent'} Song ${num}`,
    uri: `spotify:track:track_${prefix}_${num}`,
    duration_ms: 180_000 + num * 1000,
    explicit: false,
    is_playable: true,
    artists: [{ id: 'artist_mock_1', name: 'Radiohead', uri: 'spotify:artist:artist_mock_1' }],
    album: {
      id: 'album_mock_1',
      name: 'OK Computer',
      uri: 'spotify:album:album_mock_1',
      images: [{ url: '/soundscape_ref/finalui.png', height: 640, width: 640 }],
    },
  };
}

/**
 * MOTION_PLAN 8d task 3 "Test data": the mock queue has 4 songs, so row counts can't be checked.
 * These route mocks give Spotify's queue and the listening history `queueLength` and `recentLength`
 * songs. They live in e2e/, not in src/mocks/.
 */
export async function setupQueueMocks(
  page: Page,
  { queueLength = 20, recentLength = 20 }: { queueLength?: number; recentLength?: number } = {}
) {
  const queue = Array.from({ length: queueLength }, (_, i) => makeQueueTrack(i, 'queue'));
  const recent = Array.from({ length: recentLength }, (_, i) => ({
    track: makeQueueTrack(i, 'recent'),
    played_at: new Date(Date.now() - (i + 2) * 3_600_000).toISOString(),
    context: null,
  }));

  await page.route('**/api/spotify/proxy/me/player/queue*', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ currently_playing: null, queue }),
    });
  });

  await page.route('**/api/spotify/proxy/me/player/recently-played*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: recent, limit: 50, next: null, cursors: null }),
    });
  });
}
