// Performance traces (MOTION_PLAN rule 13) against a production build.
//   NEXT_DIST_DIR=.next-perf npm run build
//   NEXT_DIST_DIR=.next-perf PERF_BASE_URL=http://127.0.0.1:3010 npm run perf:trace
// perf:trace runs the np-open control, b, c, d and the morph (with dropped frames): 1 warm-up + 5 runs,
// reporting the median and the lowest run. --only=, --runs=, --warmup= and --use-existing override.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');

const tracksRaw = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, 'src/mocks/spotify/fixtures/tracks.json'), 'utf8'),
);
const playlistsRaw = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, 'src/mocks/spotify/fixtures/playlists.json'), 'utf8'),
);
const playerRaw = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, 'src/mocks/spotify/fixtures/player.json'), 'utf8'),
);
const meRaw = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, 'src/mocks/spotify/fixtures/me.json'), 'utf8'),
);
const devicesRaw = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, 'src/mocks/spotify/fixtures/devices.json'), 'utf8'),
);
const coverImageBytes = fs.readFileSync(
  path.join(ROOT_DIR, 'public/soundscape_ref/finalui.png'),
);

// Map track_mock_* IDs to realistic 22-character Spotify base62 IDs so
// SpotifyPlayerUI's production mock-track cleanup effect does not clear currentTrack.
function mapId(id) {
  if (typeof id !== 'string') return id;
  const trackMatch = id.match(/^track_mock_(\d+)$/);
  if (trackMatch) {
    return `3n3Ppam7vgaVa1iaRUc9${trackMatch[1].padStart(2, '0')}`;
  }
  const albumMatch = id.match(/^album_mock_(\d+)$/);
  if (albumMatch) {
    return `6dVIqQ8qmQ5GBnJ9shOY${albumMatch[1].padStart(2, '0')}`;
  }
  const artistMatch = id.match(/^artist_mock_(\d+)$/);
  if (artistMatch) {
    return `4Z8W4fKeB5YxbusRsdQVP${artistMatch[1]}`;
  }
  const playlistMatch = id.match(/^playlist_mock_(\d+)$/);
  if (playlistMatch) {
    return `37i9dQZF1DXcBWIGoYBM${playlistMatch[1].padStart(2, '0')}`;
  }
  return id;
}

function rewriteIds(value) {
  if (Array.isArray(value)) return value.map(rewriteIds);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = rewriteIds(v);
    }
    return out;
  }
  if (typeof value === 'string') {
    if (value.startsWith('spotify:')) {
      const parts = value.split(':');
      if (parts.length === 3) {
        return `spotify:${parts[1]}:${mapId(parts[2])}`;
      }
    }
    return mapId(value);
  }
  return value;
}

const tracksFixture = rewriteIds(tracksRaw);
const playlistsFixture = rewriteIds(playlistsRaw);
const playerFixture = rewriteIds(playerRaw);
const meFixture = rewriteIds(meRaw);
const devicesFixture = rewriteIds(devicesRaw);

const MOCK_ALBUM = {
  id: mapId('album_mock_1'),
  name: 'OK Computer',
  uri: `spotify:album:${mapId('album_mock_1')}`,
  album_group: 'album',
  album_type: 'album',
  release_date: '1997-05-21',
  total_tracks: 12,
  artists: [{ id: mapId('artist_mock_1'), name: 'Radiohead' }],
  images: [
    {
      url: 'https://i.scdn.co/image/ab67616d0000b273mockalbum',
      height: 640,
      width: 640,
    },
  ],
};

const MOCK_ARTIST = {
  id: mapId('artist_mock_1'),
  name: 'Radiohead',
  uri: `spotify:artist:${mapId('artist_mock_1')}`,
  genres: ['alternative rock', 'art rock'],
  followers: { total: 1234567 },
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
    spotifyUri: `spotify:track:${mapId('track_mock_1')}`,
    entityType: 'track',
    note: 'Late night train ride home while this played on repeat.',
    category: 'Late Night',
    dateLabel: 'Oct 2025',
    createdAt: '2025-10-14T20:00:00.000Z',
    updatedAt: '2025-10-14T20:00:00.000Z',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    spotifyUri: `spotify:track:${mapId('track_mock_4')}`,
    entityType: 'track',
    note: 'Golden hour walk around the lake.',
    category: 'Walks',
    dateLabel: 'Nov 2025',
    createdAt: '2025-11-02T17:30:00.000Z',
    updatedAt: '2025-11-02T17:30:00.000Z',
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    spotifyUri: `spotify:playlist:${mapId('playlist_mock_1')}`,
    entityType: 'playlist',
    note: 'Saved every cozy track from winter.',
    category: 'Favorites',
    dateLabel: 'Dec 2025',
    createdAt: '2025-12-21T12:00:00.000Z',
    updatedAt: '2025-12-21T12:00:00.000Z',
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    spotifyUri: `spotify:artist:${mapId('artist_mock_1')}`,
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

const SDK_STUB_JS = `
  window.Spotify = {
    Player: class MockPerfPlayer {
      constructor(opts) { this._opts = opts; this._listeners = {}; }
      addListener(ev, cb) { (this._listeners[ev] ||= []).push(cb); }
      removeListener() {}
      connect() {
        setTimeout(() => {
          (this._listeners.ready || []).forEach(fn => fn({ device_id: 'mock_device_punkrose' }));
        }, 10);
        return Promise.resolve(true);
      }
      disconnect() {}
      getCurrentState() { return Promise.resolve(null); }
      setVolume() { return Promise.resolve(); }
      pause() { return Promise.resolve(); }
      resume() { return Promise.resolve(); }
      togglePlay() { return Promise.resolve(); }
      seek() { return Promise.resolve(); }
      previousTrack() { return Promise.resolve(); }
      nextTrack() { return Promise.resolve(); }
    }
  };
  if (typeof window.onSpotifyWebPlaybackSDKReady === 'function') {
    window.onSpotifyWebPlaybackSDKReady();
  }
`;

async function setupPerfRoutes(page) {
  await page.route('https://sdk.scdn.co/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: SDK_STUB_JS,
    });
  });

  await page.route('https://i.scdn.co/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'image/png',
      body: coverImageBytes,
    });
  });

  await page.route('**/api/spotify/session*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        accessToken: 'perf-mock-access-token',
        expiresAt: Date.now() + 3600 * 1000,
      }),
    });
  });

  await page.route('**/api/album-palette*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(DEFAULT_PALETTE),
    });
  });

  await page.route('**/api/lyrics*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_LYRICS),
    });
  });

  await page.route('**/api/memories*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(route.request().method() === 'GET' ? MOCK_MEMORIES : { ok: true }),
    });
  });

  await page.route('**/api/spotify/proxy/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const proxyPath = url.pathname.replace(/^\/api\/spotify\/proxy\//, '');

    if (req.method() !== 'GET') {
      await route.fulfill({ status: 204, body: '' });
      return;
    }

    if (proxyPath === 'me') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(meFixture) });
      return;
    }

    if (proxyPath === 'me/player' || proxyPath === 'me/player/currently-playing') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(playerFixture) });
      return;
    }

    if (proxyPath === 'me/player/devices') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(devicesFixture) });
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

    if (proxyPath.startsWith('playlists/') && !proxyPath.endsWith('/items') && !proxyPath.endsWith('/tracks')) {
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

    if (proxyPath.startsWith('artists/') && proxyPath.endsWith('/albums')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [MOCK_ALBUM], total: 1, limit: 20, offset: 0 }),
      });
      return;
    }

    if (proxyPath.startsWith('artists/') && !proxyPath.endsWith('/albums')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_ARTIST) });
      return;
    }

    if (proxyPath.startsWith('albums/') && proxyPath.endsWith('/tracks')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: tracksFixture.slice(0, 3), total: 3, limit: 50, offset: 0 }),
      });
      return;
    }

    if (proxyPath.startsWith('albums/') && !proxyPath.endsWith('/tracks')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...MOCK_ALBUM,
          tracks: { items: tracksFixture.slice(0, 3), total: 3, limit: 50, offset: 0 },
        }),
      });
      return;
    }

    if (proxyPath === 'me/library/contains' || proxyPath === 'me/tracks/contains') {
      const param = url.searchParams.get('uris') || url.searchParams.get('ids') || '';
      const count = Math.max(1, param.split(',').filter(Boolean).length);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(new Array(count).fill(true)),
      });
      return;
    }

    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
}

function mergeIntervals(intervals) {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const merged = [sorted[0].slice()];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = sorted[i];
    if (cur[0] <= prev[1]) {
      prev[1] = Math.max(prev[1], cur[1]);
    } else {
      merged.push(cur.slice());
    }
  }
  return merged;
}

function sumMergedMs(intervals) {
  const merged = mergeIntervals(intervals);
  let totalUs = 0;
  for (const [s, e] of merged) totalUs += e - s;
  return totalUs / 1000;
}

function parseTraceEvents(events, { includeLcp = false } = {}) {
  // Find CrRendererMain threads
  const mainThreads = [];
  for (const ev of events) {
    if (ev.ph === 'M' && ev.name === 'thread_name' && ev.args?.name === 'CrRendererMain') {
      mainThreads.push({ pid: ev.pid, tid: ev.tid });
    }
  }

  // Pick the renderer main thread with the most timeline events
  let targetThread = mainThreads[0] || null;
  if (mainThreads.length > 1) {
    let bestCount = -1;
    for (const mt of mainThreads) {
      let count = 0;
      for (const ev of events) {
        if (ev.pid === mt.pid && ev.tid === mt.tid) count++;
      }
      if (count > bestCount) {
        bestCount = count;
        targetThread = mt;
      }
    }
  }

  if (!targetThread) {
    throw new Error('Could not locate CrRendererMain thread in trace events');
  }

  const runTasks = [];
  const layouts = [];
  const recalcStyles = [];
  const paints = [];
  const scripts = [];
  let navStartTs = null;
  let lcpTs = null;
  let fcpTs = null;
  let minTs = Infinity;
  let maxTs = -Infinity;

  // Track B/E stacks for events that use B/E instead of X
  const stacks = new Map();

  for (const ev of events) {
    if (typeof ev.ts === 'number' && ev.ts > 0) {
      if (ev.ts < minTs) minTs = ev.ts;
      const end = ev.ts + (ev.dur || 0);
      if (end > maxTs) maxTs = end;
    }

    if (includeLcp && ev.pid === targetThread.pid) {
      if (ev.name === 'navigationStart' && navStartTs === null) {
        navStartTs = ev.ts;
      }
      if (ev.name === 'firstContentfulPaint' && fcpTs === null) {
        fcpTs = ev.ts;
      }
      if (ev.name === 'largestContentfulPaint::Candidate') {
        lcpTs = ev.ts;
      }
    }

    if (ev.pid !== targetThread.pid || ev.tid !== targetThread.tid) continue;

    let dur = ev.dur;
    let start = ev.ts;
    if (ev.ph === 'B') {
      const key = ev.name;
      if (!stacks.has(key)) stacks.set(key, []);
      stacks.get(key).push(ev.ts);
      continue;
    } else if (ev.ph === 'E') {
      const key = ev.name;
      const stack = stacks.get(key);
      if (!stack || stack.length === 0) continue;
      start = stack.pop();
      dur = ev.ts - start;
    } else if (ev.ph !== 'X') {
      continue;
    }

    if (!dur || dur <= 0) continue;
    const end = start + dur;

    if (ev.name === 'ThreadControllerImpl::RunTask' || ev.name === 'RunTask') {
      runTasks.push([start, end]);
    } else if (ev.name === 'Layout') {
      layouts.push([start, end]);
    } else if (ev.name === 'UpdateLayoutTree') {
      recalcStyles.push([start, end]);
    } else if (ev.name === 'Paint') {
      paints.push([start, end]);
    } else if (
      ev.name === 'EvaluateScript' ||
      ev.name === 'FunctionCall' ||
      ev.name === 'v8.compile' ||
      ev.name === 'v8.run'
    ) {
      scripts.push([start, end]);
    }
  }

  const mergedRunTasks = mergeIntervals(runTasks);
  const mainThreadMs = sumMergedMs(mergedRunTasks);
  const longTasks = mergedRunTasks.filter(([s, e]) => (e - s) / 1000 > 50);
  const longTaskCount = longTasks.length;
  const totalLongTaskMs = longTasks.reduce((acc, [s, e]) => acc + (e - s) / 1000, 0);
  const maxTaskMs = mergedRunTasks.reduce((mx, [s, e]) => Math.max(mx, (e - s) / 1000), 0);

  const recalcStyleMs = sumMergedMs(recalcStyles);
  const layoutMs = sumMergedMs(layouts);
  const paintMs = sumMergedMs(paints);
  const scriptMs = sumMergedMs(scripts);
  const traceSpanMs = Number.isFinite(minTs) && Number.isFinite(maxTs) ? (maxTs - minTs) / 1000 : 0;

  let lcpMs = null;
  let fcpMs = null;
  if (includeLcp && navStartTs !== null) {
    if (lcpTs !== null) lcpMs = (lcpTs - navStartTs) / 1000;
    if (fcpTs !== null) fcpMs = (fcpTs - navStartTs) / 1000;
  }

  return {
    traceSpanMs,
    mainThreadMs,
    longTaskCount,
    totalLongTaskMs,
    maxTaskMs,
    scriptMs,
    recalcStyleMs,
    layoutMs,
    paintMs,
    fcpMs,
    lcpMs,
  };
}

async function runWithTracing(page, cdp, actionFn, { includeLcp = false } = {}) {
  const chunks = [];
  const onData = (params) => {
    if (Array.isArray(params.value)) chunks.push(...params.value);
  };
  cdp.on('Tracing.dataCollected', onData);
  const donePromise = new Promise((resolve) => {
    cdp.once('Tracing.tracingComplete', resolve);
  });

  await cdp.send('Tracing.start', {
    categories: [
      'devtools.timeline',
      'disabled-by-default-devtools.timeline',
      'v8.execute',
      'loading',
      'blink.user_timing',
      'toplevel',
    ].join(','),
    transferMode: 'ReportEvents',
  });

  const wallStart = performance.now();
  await actionFn();
  const wallMs = performance.now() - wallStart;

  await cdp.send('Tracing.end');
  await donePromise;
  cdp.off('Tracing.dataCollected', onData);

  const parsed = parseTraceEvents(chunks, { includeLcp });
  return { wallMs, ...parsed };
}

async function waitForAppReady(page) {
  await page.getByText('Karma Police').first().waitFor({ state: 'visible', timeout: 20_000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    const imgs = Array.from(document.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
          setTimeout(resolve, 3000);
        });
      }),
    );
  });
}

async function runSingleScenario(browser, baseUrl, scenarioId) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  await setupPerfRoutes(page);

  const cdp = await context.newCDPSession(page);

  try {
    // Load once cleanly to populate browser HTTP cache & verify signed-in Home
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await waitForAppReady(page);
    await page.waitForTimeout(850);

    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    if (scenarioId === 'a') {
      return await runWithTracing(
        page,
        cdp,
        async () => {
          await page.reload({ waitUntil: 'domcontentloaded' });
          await waitForAppReady(page);
          await page.waitForTimeout(400);
        },
        { includeLcp: true },
      );
    }

    if (scenarioId === 'b') {
      return await runWithTracing(page, cdp, async () => {
        await page.locator('[data-testid="mobile-mini-player"] button').first().click();
        const panel = page.locator('.mw-now-playing-panel');
        await panel.waitFor({ state: 'visible', timeout: 10_000 });
        await page.waitForTimeout(200);
        await panel.getByRole('button', { name: 'Minimize Now Playing' }).click();
        await panel.waitFor({ state: 'hidden', timeout: 10_000 });
        await page.waitForTimeout(200);
      });
    }

    if (scenarioId === 'c') {
      const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
      return await runWithTracing(page, cdp, async () => {
        await nav.getByRole('button', { name: 'Mix' }).click();
        await page.getByText('Daily Birthday Mix').waitFor({ state: 'visible', timeout: 10_000 });

        await nav.getByRole('button', { name: 'Memories' }).click();
        await page.getByText('My memories').waitFor({ state: 'visible', timeout: 10_000 });

        await nav.getByRole('button', { name: 'Playlists' }).click();
        await page.locator('.mw-content-column').getByText('My Favorites').first().waitFor({ state: 'visible', timeout: 10_000 });

        await nav.getByRole('button', { name: 'Mix' }).click();
        await page.getByText('Daily Birthday Mix').waitFor({ state: 'visible', timeout: 10_000 });

        await nav.getByRole('button', { name: 'Home' }).click();
        await page.getByText('Continue Listening').first().waitFor({ state: 'visible', timeout: 10_000 });
        await page.waitForTimeout(150);
      });
    }

    if (scenarioId === 'd') {
      return await runWithTracing(page, cdp, async () => {
        await page.getByRole('button', { name: 'More', exact: true }).click();
        const moreDialog = page.getByRole('dialog', { name: 'Explore & Library' });
        await moreDialog.waitFor({ state: 'visible', timeout: 10_000 });
        await page.waitForTimeout(100);
        await moreDialog.getByRole('button', { name: 'Close menu' }).click();
        await moreDialog.waitFor({ state: 'hidden', timeout: 10_000 });

        await page.locator('[data-testid="mobile-mini-player"] button').first().click();
        const panel = page.locator('.mw-now-playing-panel');
        await panel.waitFor({ state: 'visible', timeout: 10_000 });
        await panel.getByRole('button', { name: 'Open Queue' }).click();
        // The Close button, not the title: the phone title changed from "Playback Queue" to "Queue"
        // (20 Dec 2026), and an A/B run must find the Queue in both builds.
        const queueClose = page.getByRole('button', { name: 'Close queue modal' });
        await queueClose.waitFor({ state: 'visible', timeout: 10_000 });
        await page.waitForTimeout(100);
        await queueClose.click();
        await queueClose.waitFor({ state: 'hidden', timeout: 10_000 });
        await panel.getByRole('button', { name: 'Minimize Now Playing' }).click();
        await panel.waitFor({ state: 'hidden', timeout: 10_000 });
        await page.waitForTimeout(150);
      });
    }

    // Rule 13 control: opening Now Playing doesn't touch the pages under test, so a shift here means
    // the machine changed between builds, not the code.
    if (scenarioId === 'np-open') {
      return await runWithTracing(page, cdp, async () => {
        await page.locator('[data-testid="mobile-mini-player"] button').first().click();
        await page.locator('.mw-now-playing-panel').waitFor({ state: 'visible', timeout: 10_000 });
        await page.waitForTimeout(300);
      });
    }

    // Home playlist card -> playlist detail (the cover morph). Besides the trace, counts frames with
    // requestAnimationFrame for 900ms from the tap: a gap over 1.5 frames counts its missing frames.
    if (scenarioId === 'morph') {
      const contentCol = page.locator('.mw-content-column');
      const card = contentCol.getByRole('button', { name: /My Favorites/i }).first();
      await card.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      const traced = await runWithTracing(page, cdp, async () => {
        await page.evaluate(() => {
          window.__perfFrames = [];
          const tick = (t) => {
            window.__perfFrames.push(t);
            if (!window.__perfFramesStop) requestAnimationFrame(tick);
          };
          window.__perfFramesStop = false;
          requestAnimationFrame(tick);
        });
        await card.click();
        await page.waitForTimeout(900);
        await page.evaluate(() => { window.__perfFramesStop = true; });
        await page.getByRole('button', { name: 'Back to playlists' }).waitFor({ state: 'visible', timeout: 10_000 });
      });
      const frames = await page.evaluate(() => window.__perfFrames);
      return { ...traced, ...countDroppedFrames(frames) };
    }

    if (scenarioId === '5b-fast-tabs') {
      const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
      return await runWithTracing(page, cdp, async () => {
        await nav.getByRole('button', { name: 'Mix' }).click();
        await page.waitForTimeout(40);
        await nav.getByRole('button', { name: 'Memories' }).click();
        await page.waitForTimeout(40);
        await nav.getByRole('button', { name: 'Playlists' }).click();
        await page.waitForTimeout(40);
        await nav.getByRole('button', { name: 'Home' }).click();
        await page.waitForTimeout(40);
        await nav.getByRole('button', { name: 'Mix' }).click();
        await page.getByText('Daily Birthday Mix').waitFor({ state: 'visible', timeout: 10_000 });
        await page.waitForTimeout(280);
      });
    }

    if (scenarioId === '5b-playlist') {
      const contentCol = page.locator('.mw-content-column');
      return await runWithTracing(page, cdp, async () => {
        await contentCol.getByRole('button', { name: /My Favorites/i }).first().click();
        await page.getByRole('button', { name: 'Back to playlists' }).waitFor({ state: 'visible', timeout: 10_000 });
        await page.waitForTimeout(260);
        await page.getByRole('button', { name: 'Back to playlists' }).click();
        await page.getByText('Continue Listening').first().waitFor({ state: 'visible', timeout: 10_000 });
        await page.waitForTimeout(260);
      });
    }

    if (scenarioId === '5b-artist') {
      const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
      const contentCol = page.locator('.mw-content-column');
      await nav.getByRole('button', { name: 'Mix' }).click();
      await page.getByText('Daily Birthday Mix').waitFor({ state: 'visible', timeout: 10_000 });
      await page.waitForTimeout(300);

      return await runWithTracing(page, cdp, async () => {
        await contentCol.getByRole('button', { name: 'Open artist Radiohead' }).first().click();
        await page.getByRole('heading', { name: 'Radiohead' }).waitFor({ state: 'visible', timeout: 10_000 });
        await page.waitForTimeout(260);
        await page.getByRole('button', { name: 'Go back' }).click();
        await page.getByText('Daily Birthday Mix').waitFor({ state: 'visible', timeout: 10_000 });
        await page.waitForTimeout(260);
      });
    }

    if (scenarioId === '5b-album') {
      const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
      const contentCol = page.locator('.mw-content-column');
      await nav.getByRole('button', { name: 'Mix' }).click();
      await page.getByText('Daily Birthday Mix').waitFor({ state: 'visible', timeout: 10_000 });
      await contentCol.getByRole('button', { name: 'Open artist Radiohead' }).first().click();
      await page.getByRole('button', { name: 'Open album OK Computer' }).first().waitFor({ state: 'visible', timeout: 10_000 });
      await page.waitForTimeout(300);

      return await runWithTracing(page, cdp, async () => {
        await contentCol.getByRole('button', { name: 'Open album OK Computer' }).first().click();
        await page.getByRole('heading', { name: 'OK Computer' }).waitFor({ state: 'visible', timeout: 10_000 });
        await page.waitForTimeout(260);
        await page.getByRole('button', { name: 'Go back' }).click();
        await page.getByRole('heading', { name: 'Radiohead' }).waitFor({ state: 'visible', timeout: 10_000 });
        await page.waitForTimeout(260);
      });
    }

    if (scenarioId === '5b-vibe') {
      const contentCol = page.locator('.mw-content-column');
      await page.getByRole('button', { name: 'More', exact: true }).click();
      await page.getByRole('button', { name: 'Vibes Genres & moods' }).click();
      await page.getByText('Your top vibes').waitFor({ state: 'visible', timeout: 10_000 });
      await page.waitForTimeout(350);

      return await runWithTracing(page, cdp, async () => {
        await contentCol.getByRole('button', { name: /Open vibe/i }).first().click();
        await page.getByRole('button', { name: /Back to Vibes/i }).waitFor({ state: 'visible', timeout: 10_000 });
        await page.waitForTimeout(260);
        await page.getByRole('button', { name: /Back to Vibes/i }).click();
        await page.getByText('Your top vibes').waitFor({ state: 'visible', timeout: 10_000 });
        await page.waitForTimeout(260);
      });
    }

    throw new Error(`Unknown scenario: ${scenarioId}`);
  } finally {
    await context.close();
  }
}

const FRAME_MS = 1000 / 60;

function countDroppedFrames(timestamps) {
  let droppedFrames = 0;
  let maxFrameMs = 0;
  for (let i = 1; i < timestamps.length; i++) {
    const gap = timestamps[i] - timestamps[i - 1];
    maxFrameMs = Math.max(maxFrameMs, gap);
    if (gap > FRAME_MS * 1.5) droppedFrames += Math.round(gap / FRAME_MS) - 1;
  }
  return { frames: timestamps.length, droppedFrames, maxFrameMs };
}

function median(values) {
  const valid = values.filter((v) => typeof v === 'number' && !Number.isNaN(v)).sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 1 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
}

function summarizeRuns(runs) {
  const keys = [
    'wallMs',
    'traceSpanMs',
    'mainThreadMs',
    'longTaskCount',
    'totalLongTaskMs',
    'maxTaskMs',
    'scriptMs',
    'recalcStyleMs',
    'layoutMs',
    'paintMs',
    'fcpMs',
    'lcpMs',
    'frames',
    'droppedFrames',
    'maxFrameMs',
  ];
  const med = {};
  const lowest = {};
  for (const k of keys) {
    const values = runs.map((r) => r[k]).filter((v) => typeof v === 'number' && !Number.isNaN(v));
    med[k] = median(values);
    lowest[k] = values.length ? Math.min(...values) : null;
  }
  return { runs, median: med, lowest };
}

function checkServer(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(true);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(url, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await checkServer(url)) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
}

async function main() {
  const args = process.argv.slice(2);
  const runsArg = args.find((a) => a.startsWith('--runs='));
  const runs = runsArg ? Math.max(1, parseInt(runsArg.split('=')[1], 10)) : 3;
  // Warm-up runs are logged but left out of the median and the lowest run.
  const warmupArg = args.find((a) => a.startsWith('--warmup='));
  const warmup = warmupArg ? Math.max(0, parseInt(warmupArg.split('=')[1], 10)) : 0;
  const useExisting = args.includes('--use-existing');
  const onlyArg = args.find((a) => a.startsWith('--only='));
  const scenarios = onlyArg ? onlyArg.split('=')[1].split(',') : ['a', 'b', 'c', 'd'];

  const baseUrl = process.env.PERF_BASE_URL || 'http://127.0.0.1:3000';
  const parsedUrl = new URL(baseUrl);
  const port = parsedUrl.port || '3000';
  const host = parsedUrl.hostname || '127.0.0.1';

  let serverProc = null;
  const alreadyUp = await checkServer(baseUrl);

  if (alreadyUp && !useExisting) {
    throw new Error(
      `Port ${port} at ${baseUrl} is already in use. Stop that server or pass --use-existing if it is a production build.`,
    );
  }

  if (!alreadyUp) {
    const nextBin = path.join(ROOT_DIR, 'node_modules/next/dist/bin/next');
    serverProc = spawn(process.execPath, [nextBin, 'start', '-H', host, '-p', port], {
      cwd: ROOT_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NODE_ENV: 'production' },
    });
    serverProc.stderr.on('data', (d) => process.stderr.write(d));
    await waitForServer(baseUrl);
  }

  const browser = await chromium.launch({ headless: true });
  const results = {};

  try {
    for (const id of scenarios) {
      const scenarioRuns = [];
      for (let i = 0; i < warmup + runs; i++) {
        const res = await runSingleScenario(browser, baseUrl, id);
        const label = i < warmup ? `warm-up ${i + 1}/${warmup}` : `run ${i - warmup + 1}/${runs}`;
        if (i >= warmup) scenarioRuns.push(res);
        console.error(
          `[trace ${id} ${label}] main=${res.mainThreadMs.toFixed(1)}ms long=${res.longTaskCount} max=${res.maxTaskMs.toFixed(1)}ms style=${res.recalcStyleMs.toFixed(1)}ms layout=${res.layoutMs.toFixed(1)}ms paint=${res.paintMs.toFixed(1)}ms${res.lcpMs !== null ? ` lcp=${res.lcpMs.toFixed(1)}ms` : ''}${res.frames !== undefined ? ` frames=${res.frames} dropped=${res.droppedFrames} maxFrame=${res.maxFrameMs.toFixed(1)}ms` : ''}`,
        );
      }
      results[id] = summarizeRuns(scenarioRuns);
    }
  } finally {
    await browser.close();
    if (serverProc) {
      serverProc.kill();
    }
  }

  console.log(JSON.stringify({ runs, warmup, baseUrl, results }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
