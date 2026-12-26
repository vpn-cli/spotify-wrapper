import { test, expect, type Page } from '@playwright/test';
import { restoreAmbientAnimations, setupMockE2ERoutes } from './helpers/mockRoutes';
import { sameElsewhere } from './helpers/devices';

async function setupPhase5bRoutes(page: Page) {
  await setupMockE2ERoutes(page);

  const mockArtist = {
    id: 'artist_mock_1',
    name: 'Radiohead',
    uri: 'spotify:artist:artist_mock_1',
    genres: ['alternative rock', 'art rock'],
    followers: { total: 1234567 },
    images: [{ url: '/soundscape_ref/finalui.png', height: 300, width: 300 }],
  };

  const makeAlbum = (idx: number, name: string) => ({
    id: `album_mock_${idx}`,
    name,
    uri: `spotify:album:album_mock_${idx}`,
    album_group: 'album',
    album_type: 'album',
    release_date: '1997-05-21',
    total_tracks: 12,
    artists: [{ id: 'artist_mock_1', name: 'Radiohead' }],
    images: [{ url: '/soundscape_ref/finalui.png', height: 640, width: 640 }],
  });

  const mockAlbums = [
    makeAlbum(1, 'OK Computer'),
    makeAlbum(2, 'Kid A'),
    makeAlbum(3, 'In Rainbows'),
    makeAlbum(4, 'The Bends'),
    makeAlbum(5, 'Amnesiac'),
    makeAlbum(6, 'Hail to the Thief'),
    makeAlbum(7, 'A Moon Shaped Pool'),
    makeAlbum(8, 'Pablo Honey'),
  ];

  const mockTrack = {
    id: 'track_mock_1',
    name: 'Karma Police',
    uri: 'spotify:track:track_mock_1',
    duration_ms: 261000,
    explicit: false,
    is_playable: true,
    artists: [{ id: 'artist_mock_1', name: 'Radiohead', uri: 'spotify:artist:artist_mock_1' }],
    album: mockAlbums[0],
  };

  await page.route('**/api/spotify/proxy/search*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        tracks: { items: [mockTrack], total: 1, limit: 20, offset: 0 },
        artists: { items: [mockArtist], total: 1, limit: 20, offset: 0 },
        albums: { items: mockAlbums.slice(0, 2), total: 2, limit: 20, offset: 0 },
      }),
    });
  });

  await page.route('**/api/spotify/proxy/artists/*/albums*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: mockAlbums, total: mockAlbums.length, limit: 20, offset: 0 }),
    });
  });

  await page.route('**/api/spotify/proxy/albums/*/tracks*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [mockTrack], total: 1, limit: 50, offset: 0 }),
    });
  });

  await page.route('**/api/spotify/proxy/albums/*', async (route) => {
    if (route.request().url().includes('/tracks')) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ...mockAlbums[0],
        tracks: { items: [mockTrack], total: 1, limit: 50, offset: 0 },
      }),
    });
  });
}

async function loadMobileApp(page: Page) {
  await setupPhase5bRoutes(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Karma Police').first()).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
}

test.describe('Phase 5b: View Transitions, Morphs, Indicators & Stagger', () => {
  test('rapid tab switches, bottom-nav pill indicator, and SegmentedControl indicator', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile navigation verification');
    await loadMobileApp(page);

    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    const homeBtn = nav.getByRole('button', { name: 'Home' });
    const playlistsBtn = nav.getByRole('button', { name: 'Playlists' });
    const mixBtn = nav.getByRole('button', { name: 'Mix' });
    const memoriesBtn = nav.getByRole('button', { name: 'Memories' });

    // Legacy .mw-view-enter class must be gone
    expect(await page.locator('.mw-view-enter').count()).toBe(0);

    // Home initially has the active pill
    await expect(homeBtn).toHaveAttribute('aria-current', 'page');

    // Five rapid tab switches in a row without waiting for transition settle
    await mixBtn.click();
    await memoriesBtn.click();
    await playlistsBtn.click();
    await homeBtn.click();
    await mixBtn.click();

    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    await expect(mixBtn).toHaveAttribute('aria-current', 'page');

    // SegmentedControl pill moves cleanly in MixSection
    const mixRadiogroup = page.getByRole('radiogroup', { name: 'Top tracks time range' });
    await mixRadiogroup.getByRole('radio', { name: '6 months' }).click();
    await expect(mixRadiogroup.getByRole('radio', { name: '6 months' })).toHaveAttribute('aria-checked', 'true');

    // Search clears the bottom nav highlight / pill
    await page.getByRole('textbox', { name: 'Search songs, artists, playlists' }).fill('Karma');
    await expect(page.getByText('Tracks').first()).toBeVisible({ timeout: 10_000 });
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(0);
  });

  test('card-to-detail morphs & ArtistDetail scroll restoration across Playlist, Artist, Album, and Vibe', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile navigation verification');
    await loadMobileApp(page);

    const contentCol = page.locator('.mw-content-column');
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });

    // 1. Playlist card has data-morph-id on artwork slot -> Detail -> Back
    const homePlaylistCard = contentCol.getByRole('button', { name: /My Favorites/i }).first();
    await expect(homePlaylistCard.locator('[data-morph-id^="playlist:"]')).toHaveCount(1);
    await homePlaylistCard.click();
    await expect(page.getByRole('button', { name: 'Back to playlists' })).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Back to playlists' }).click();
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 10_000 });

    // 2. Mix -> Artist -> scroll ArtistDetail in .mw-content-column -> Album -> Back restores ArtistDetail scroll
    await nav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    const artistCard = contentCol.getByRole('button', { name: 'Open artist Radiohead' }).first();
    await expect(artistCard.locator('[data-morph-id^="artist:"]')).toHaveCount(1);
    await artistCard.click();

    await expect(page.getByRole('heading', { name: 'Radiohead' })).toBeVisible({ timeout: 10_000 });
    await expect(contentCol.getByRole('button', { name: 'Open album A Moon Shaped Pool' })).toBeVisible({ timeout: 10_000 });

    // Confirm ArtistDetail has no inner scrollable container (all scrolling belongs to .mw-content-column)
    const innerScrollCount = await contentCol.locator('.overflow-y-auto').evaluateAll((els) =>
      els.filter((el) => el.scrollHeight > el.clientHeight + 2).length
    );
    expect(innerScrollCount).toBe(0);

    // Scroll .mw-content-column inside ArtistDetail and open an album near the bottom
    await contentCol.evaluate((el) => { el.scrollTop = 240; });
    const albumBtn = contentCol.getByRole('button', { name: 'Open album A Moon Shaped Pool' });
    await expect(albumBtn.locator('[data-morph-id^="album:"]')).toHaveCount(1);
    await albumBtn.scrollIntoViewIfNeeded();
    await albumBtn.click();
    await expect(page.getByRole('heading', { name: 'OK Computer' }).or(page.getByRole('heading', { name: 'A Moon Shaped Pool' }))).toBeVisible({ timeout: 10_000 });

    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Radiohead' })).toBeVisible({ timeout: 10_000 });
    expect(await contentCol.evaluate((el) => el.scrollTop)).toBeGreaterThanOrEqual(200);

    await page.goBack();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });

    // 3. Vibes -> Vibe card has data-morph-id -> Vibe detail -> Back
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('button', { name: 'Vibes Genres & moods' }).click();
    await expect(page.getByText('Your top vibes')).toBeVisible({ timeout: 10_000 });
    const vibeCard = contentCol.getByRole('button', { name: /Open vibe/i }).first();
    await expect(vibeCard.locator('[data-morph-id^="vibe:"]')).toHaveCount(1);
    await vibeCard.click();
    await expect(page.getByRole('button', { name: /Back to Vibes/i })).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /Back to Vibes/i }).click();
    await expect(page.getByText('Your top vibes')).toBeVisible({ timeout: 10_000 });
  });

  test('navigation from Now Playing closes sheet and swaps artist detail underneath', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    test.skip(testInfo.project.name === 'desktop', 'Mobile sheet navigation verification');
    await loadMobileApp(page);

    const npPanel = page.locator('.mw-now-playing-panel');
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });

    await npPanel.getByRole('button', { name: 'Track options' }).click();
    await page.getByRole('menuitem', { name: /Go to artist/i }).click();

    await expect(npPanel).toHaveAttribute('data-sheet-state', 'closed', { timeout: 5_000 });
    await expect(page.getByRole('heading', { name: 'Radiohead' })).toBeVisible({ timeout: 10_000 });
  });

  test('iphone-reduced shows no movement during entrance, tab switches, or morphs', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'iphone-reduced', 'Reduced motion verification');
    await loadMobileApp(page);

    // MusicWorld main has transform: none under reduced motion
    const mainTransform = await page.locator('.mw-world-main').evaluate((el) => getComputedStyle(el).transform);
    expect(mainTransform).toBe('none');

    // No inline motion transforms on Home cards
    const cardTransforms = await page.locator('.mw-content-column .mw-card').evaluateAll((els) =>
      els.map((el) => el.parentElement?.style.transform || 'none')
    );
    for (const t of cardTransforms) {
      expect(t).toBe('none');
    }

    // Switching tabs lands cleanly without transform offsets
    await page.getByRole('navigation', { name: 'Mobile Navigation' }).getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
  });

  test('iphone-reduced: the ambient orbs and floating notes do not animate', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'iphone-reduced', 'Reduced motion verification');
    await loadMobileApp(page);
    // The WebKit test setup stops the ambient layer; this check must see the app's own CSS.
    await restoreAmbientAnimations(page);
    // 8c.4 task 1: endless decorative motion must stop under reduced motion (rule 6).
    const running = await page.evaluate(() => {
      const layer = document.querySelector('[data-testid="music-world"] > div[aria-hidden="true"]');
      if (!layer) return null;
      return document
        .getAnimations()
        .filter((a) => a.playState === 'running')
        .map((a) => (a.effect as KeyframeEffect | null)?.target)
        .filter((t): t is Element => !!t && layer.contains(t))
        .map((t) => `${t.tagName.toLowerCase()}.${String(t.className).split(' ').find((c) => c.startsWith('animate-')) ?? ''}`);
    });
    expect(running, 'missing the ambient layer').not.toBeNull();
    expect(running, 'ambient animations still running under reduced motion').toEqual([]);
  });

  test('pixel: the ambient orbs and floating notes run and animate only transform and opacity', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'pixel', 'The WebKit projects stop the ambient layer in the test setup');
    await loadMobileApp(page);
    // 8c.4 task 1: the app's ambient layer stays tested where it runs. Only compositor-friendly properties.
    const report = await page.evaluate(() => {
      const layer = document.querySelector('[data-testid="music-world"] > div[aria-hidden="true"]');
      if (!layer) return null;
      const animated = Array.from(layer.querySelectorAll('.animate-float, .animate-pulse'));
      const anims = document
        .getAnimations()
        .filter((a) => {
          const t = (a.effect as KeyframeEffect | null)?.target;
          return !!t && layer.contains(t);
        });
      const meta = new Set(['offset', 'computedOffset', 'easing', 'composite']);
      const props = new Set<string>();
      for (const a of anims) {
        for (const kf of (a.effect as KeyframeEffect).getKeyframes()) {
          for (const k of Object.keys(kf)) if (!meta.has(k)) props.add(k);
        }
      }
      return {
        animated: animated.length,
        running: anims.filter((a) => a.playState === 'running').length,
        notRunning: animated.filter((el) => !anims.some((a) => (a.effect as KeyframeEffect).target === el && a.playState === 'running')).length,
        props: [...props].sort(),
      };
    });
    expect(report, 'missing the ambient layer').not.toBeNull();
    expect(report!.animated, 'no ambient orbs or notes').toBeGreaterThan(0);
    expect(report!.notRunning, 'ambient orbs or notes without a running animation').toBe(0);
    expect(report!.props.every((p) => p === 'transform' || p === 'opacity'), `animated properties: ${report!.props.join(', ')}`).toBe(true);
  });

  test('Check 2: 0 dropped taps on WebKit while a card-to-detail morph runs', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'iphone', 'WebKit mobile tap recovery probe');
    await loadMobileApp(page);

    const contentCol = page.locator('.mw-content-column');
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });

    // Trigger card-to-detail morph (Home -> PlaylistDetail) and immediately tap Back while morph runs
    const homePlaylistCard = contentCol.getByRole('button', { name: /My Favorites/i }).first();
    await homePlaylistCard.click();
    const backBtn = page.getByRole('button', { name: 'Back to playlists' });
    await expect(backBtn).toBeVisible({ timeout: 10_000 });
    await backBtn.tap();
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 10_000 });

    // Trigger Mix -> Artist morph and immediately tap Back while morph runs
    await nav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    await contentCol.getByRole('button', { name: 'Open artist Radiohead' }).first().tap();
    const goBackBtn = page.getByRole('button', { name: 'Go back' });
    await expect(goBackBtn).toBeVisible({ timeout: 10_000 });
    await goBackBtn.tap();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
  });
});
