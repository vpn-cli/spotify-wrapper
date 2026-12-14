import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import tracksFixture from '../../src/mocks/spotify/fixtures/tracks.json';
import playlistsFixture from '../../src/mocks/spotify/fixtures/playlists.json';
import playerFixture from '../../src/mocks/spotify/fixtures/player.json';

const COVER_IMAGE_PATH = path.resolve(__dirname, '../../public/soundscape_ref/finalui.png');
const coverImageBytes = fs.readFileSync(COVER_IMAGE_PATH);

const MOCK_ARTIST = {
  id: 'artist_mock_1',
  name: 'Radiohead',
  uri: 'spotify:artist:artist_mock_1',
  genres: ['alternative rock', 'art rock'],
  images: [
    {
      url: 'https://i.scdn.co/image/ab67616d0000b273mockradiohead',
      height: 300,
      width: 300,
    },
  ],
};

const MOCK_MEMORIES = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    spotifyUri: 'spotify:track:track_mock_1',
    entityType: 'track',
    note: 'Late night train ride home while this played on repeat.',
    category: 'Late Night',
    dateLabel: 'Oct 2025',
    createdAt: '2025-10-14T20:00:00.000Z',
    updatedAt: '2025-10-14T20:00:00.000Z',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    spotifyUri: 'spotify:track:track_mock_4',
    entityType: 'track',
    note: 'Golden hour walk around the lake.',
    category: 'Walks',
    dateLabel: 'Nov 2025',
    createdAt: '2025-11-02T17:30:00.000Z',
    updatedAt: '2025-11-02T17:30:00.000Z',
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    spotifyUri: 'spotify:playlist:playlist_mock_1',
    entityType: 'playlist',
    note: 'Saved every cozy track from winter.',
    category: 'Favorites',
    dateLabel: 'Dec 2025',
    createdAt: '2025-12-21T12:00:00.000Z',
    updatedAt: '2025-12-21T12:00:00.000Z',
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    spotifyUri: 'spotify:artist:artist_mock_1',
    entityType: 'artist',
    note: 'First vinyl record we picked up together.',
    category: 'Vinyl',
    dateLabel: 'Jan 2026',
    createdAt: '2026-01-08T15:00:00.000Z',
    updatedAt: '2026-01-08T15:00:00.000Z',
  },
];

const MOCK_LYRICS = {
  status: 'found',
  synced: [
    { timeMs: 0, text: 'Karma police, arrest this man' },
    { timeMs: 65000, text: 'He talks in maths, he buzzes like a fridge' },
    { timeMs: 75000, text: "He's like a detuned radio" },
    { timeMs: 85000, text: 'Karma police, arrest this girl' },
    { timeMs: 95000, text: 'Her Hitler hairdo is making me feel ill' },
    { timeMs: 105000, text: 'And we have crashed her party' },
    { timeMs: 115000, text: 'This is what you get when you mess with us' },
  ],
  plain: null,
  instrumental: false,
  source: 'lrclib',
  notFound: false,
  offsetMs: 0,
};

const DEFAULT_PALETTE = {
  vibrant: '#C2185B',
  muted: '#F48FB1',
  darkVibrant: '#880E4F',
  darkMuted: '#4A148C',
  lightVibrant: '#FCE4EC',
  lightMuted: '#F8BBD0',
  computed: {
    bg: '#FFF5F8',
    light: '#FCE4EC',
    muted: '#F48FB1',
    vibrant: '#C2185B',
    dark: '#4A1525',
    onVibrant: '#FFFFFF',
    textMuted: '#7A4254',
    surface: '#FFFFFF',
  },
};

export async function setupMockE2ERoutes(page: Page) {
  // Serve fake mock Spotify CDN album/playlist/artist art from local public asset
  await page.route('https://i.scdn.co/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'image/png',
      body: coverImageBytes,
    });
  });

  // Deterministic palette so PaletteBackground settles cleanly without 404 warnings
  await page.route('**/api/album-palette*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(DEFAULT_PALETTE),
    });
  });

  // Deterministic lyrics for Karma Police
  await page.route('**/api/lyrics*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_LYRICS),
    });
  });

  // Deterministic memories for Memories grid
  await page.route('**/api/memories*', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_MEMORIES),
      });
      return;
    }
    await route.continue();
  });

  // Populate mock Spotify proxy lists from existing src/mocks/spotify/fixtures
  await page.route('**/api/spotify/proxy/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const proxyPath = url.pathname.replace(/^\/api\/spotify\/proxy\//, '');

    if (req.method() !== 'GET') {
      await route.continue();
      return;
    }

    if (proxyPath === 'me/playlists') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: playlistsFixture,
          total: playlistsFixture.length,
          limit: 50,
          offset: 0,
        }),
      });
      return;
    }

    if (proxyPath.startsWith('playlists/') && !proxyPath.endsWith('/items')) {
      const playlistId = proxyPath.slice('playlists/'.length);
      const pl = playlistsFixture.find((p) => p.id === playlistId) || playlistsFixture[0];
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...pl,
          tracks: {
            items: tracksFixture.slice(0, 3).map((t, i) => ({
              added_at: `2025-10-0${i + 1}T00:00:00.000Z`,
              track: t,
            })),
            total: 3,
          },
        }),
      });
      return;
    }

    if (proxyPath === 'me/player/recently-played') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: tracksFixture.slice(0, 6).map((t, i) => ({
            track: t,
            played_at: new Date(1700000000000 - i * 180000).toISOString(),
            context: null,
          })),
          total: 6,
          limit: 50,
          cursors: null,
        }),
      });
      return;
    }

    if (proxyPath === 'me/tracks') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: tracksFixture.slice(0, 5).map((t, i) => ({
            added_at: new Date(1700000000000 + i * 3600000).toISOString(),
            track: t,
          })),
          total: 5,
          limit: 50,
          offset: 0,
        }),
      });
      return;
    }

    if (proxyPath === 'me/top/tracks') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: tracksFixture.slice(0, 8),
          total: 8,
          limit: 20,
          offset: 0,
        }),
      });
      return;
    }

    if (proxyPath === 'me/top/artists') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [MOCK_ARTIST],
          total: 1,
          limit: 20,
          offset: 0,
        }),
      });
      return;
    }

    if (proxyPath === 'me/player/queue') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          currently_playing: playerFixture.item,
          queue: tracksFixture.slice(1, 5),
        }),
      });
      return;
    }

    if (proxyPath.startsWith('artists/') && !proxyPath.endsWith('/albums')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_ARTIST),
      });
      return;
    }

    if (proxyPath === 'me/library/contains') {
      const uris = url.searchParams.getAll('uris').flatMap((s) => s.split(',')).filter(Boolean);
      const count = Math.max(1, uris.length);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(new Array(count).fill(true)),
      });
      return;
    }

    await route.continue();
  });
}
