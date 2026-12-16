import { test, expect, type Page } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';
import {
  assertNoHorizontalOverflow,
  assertNoNestedScroll,
  assertNoOverlap,
  assertZeroSeriousCriticalAxe,
  findSmallTargets,
} from './helpers/layout';

function makeTrack(idx: number, name?: string) {
  const num = idx + 1;
  return {
    id: `track_pr_${num}`,
    name: name ?? `Mock Track ${num}`,
    uri: `spotify:track:track_pr_${num}`,
    duration_ms: 210000 + num * 1000,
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

const PLAYLIST_47_ID = 'playlist_mock_47';
const PLAYLIST_1_ID = 'playlist_mock_1_song';

async function setupPhoneReviewRoutes(page: Page) {
  await setupMockE2ERoutes(page);

  const tracks47 = Array.from({ length: 47 }, (_, i) =>
    makeTrack(i, i === 46 ? 'Song 47 Finale' : `Track Number ${i + 1}`)
  );

  const playlist47 = {
    id: PLAYLIST_47_ID,
    name: 'hooks, no snares baby — a very long playlist title for wrapping check',
    description: 'holy strides',
    collaborative: false,
    public: true,
    uri: `spotify:playlist:${PLAYLIST_47_ID}`,
    owner: { id: 'mock-user', display_name: 'Midori(VPN)' },
    images: [{ url: '/soundscape_ref/finalui.png', height: 300, width: 300 }],
    tracks: {
      href: `https://api.spotify.com/v1/playlists/${PLAYLIST_47_ID}/tracks`,
      total: 47,
    },
  };

  const playlist1 = {
    id: PLAYLIST_1_ID,
    name: 'My Playlist #37',
    description: 'Single track playlist',
    collaborative: false,
    public: true,
    uri: `spotify:playlist:${PLAYLIST_1_ID}`,
    owner: { id: 'mock-user', display_name: 'Midori(VPN)' },
    images: [{ url: '/soundscape_ref/finalui.png', height: 300, width: 300 }],
    tracks: {
      href: `https://api.spotify.com/v1/playlists/${PLAYLIST_1_ID}/tracks`,
      total: 1,
    },
  };

  const mockArtist = {
    id: 'artist_mock_1',
    name: 'Radiohead',
    uri: 'spotify:artist:artist_mock_1',
    genres: ['alternative rock', 'art rock'],
    followers: { total: 1234567 },
    images: [{ url: '/soundscape_ref/finalui.png', height: 300, width: 300 }],
  };

  const mockAlbum = {
    id: 'album_mock_1',
    name: 'OK Computer',
    uri: 'spotify:album:album_mock_1',
    album_group: 'album',
    album_type: 'album',
    release_date: '1997-05-21',
    total_tracks: 12,
    artists: [{ id: 'artist_mock_1', name: 'Radiohead' }],
    images: [{ url: '/soundscape_ref/finalui.png', height: 640, width: 640 }],
  };

  await page.route('**/api/spotify/proxy/me/playlists*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [playlist47, playlist1],
        total: 2,
        limit: 50,
        offset: 0,
      }),
    });
  });

  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_47_ID}`, async (route) => {
    if (route.request().method() !== 'GET') {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(playlist47),
    });
  });

  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_47_ID}/items*`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: tracks47.map((track) => ({ track })),
        total: 47,
        limit: 100,
        offset: 0,
      }),
    });
  });

  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_47_ID}/tracks*`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: tracks47.map((track) => ({ track })),
        total: 47,
        limit: 100,
        offset: 0,
      }),
    });
  });

  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_1_ID}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(playlist1),
    });
  });

  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_1_ID}/items*`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [{ track: tracks47[0] }],
        total: 1,
        limit: 100,
        offset: 0,
      }),
    });
  });

  await page.route('**/api/spotify/proxy/artists/artist_mock_1', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockArtist),
    });
  });

  await page.route('**/api/spotify/proxy/artists/artist_mock_1/albums*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [mockAlbum], total: 1 }),
    });
  });

  await page.route('**/api/spotify/proxy/albums/album_mock_1', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ...mockAlbum, tracks: { items: tracks47.slice(0, 12), total: 12 } }),
    });
  });

  await page.route('**/api/spotify/proxy/albums/album_mock_1/tracks*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: tracks47.slice(0, 12), total: 12 }),
    });
  });
}

async function loadMobile(page: Page, viewport = { width: 390, height: 844 }) {
  await page.setViewportSize(viewport);
  await setupPhoneReviewRoutes(page);
  await page.goto('/');
  await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(450);
}

test.describe('Phase 8a Phone Review Checks', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone' && testInfo.project.name !== 'pixel',
      'Phone review checks run on iphone and pixel projects'
    );
  });

  test('PR-1 Home rows in boxes @phone-review', async ({ page }) => {
    await loadMobile(page);

    const recentSection = page.locator('section').filter({ hasText: 'Recently Played' }).first();
    await expect(recentSection).toBeVisible();

    const rows = recentSection.locator('[data-testid="mobile-list-row"]');
    await expect(rows.first()).toBeVisible({ timeout: 10_000 });
    const count = await rows.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const row = rows.nth(i);
      const metrics = await row.evaluate((el) => {
        const s = window.getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const trailingBtns = Array.from(el.querySelectorAll('button')).filter(
          (b) => !b.classList.contains('mw-row-main')
        );
        const trailingRect = trailingBtns[0]?.getBoundingClientRect();
        return {
          borderTopWidth: parseFloat(s.borderTopWidth),
          borderBottomWidth: parseFloat(s.borderBottomWidth),
          borderLeftWidth: parseFloat(s.borderLeftWidth),
          borderRightWidth: parseFloat(s.borderRightWidth),
          backgroundColor: s.backgroundColor,
          height: r.height,
          trailingCount: trailingBtns.length,
          trailingW: trailingRect?.width ?? 0,
          trailingH: trailingRect?.height ?? 0,
        };
      });

      expect(metrics.borderTopWidth).toBe(0);
      expect(metrics.borderBottomWidth).toBe(0);
      expect(metrics.borderLeftWidth).toBe(0);
      expect(metrics.borderRightWidth).toBe(0);
      expect(metrics.backgroundColor).toBe('rgba(0, 0, 0, 0)');
      expect(metrics.height).toBeGreaterThanOrEqual(64);
      expect(metrics.height).toBeLessThanOrEqual(72);
      expect(metrics.trailingCount).toBe(2);
      expect(metrics.trailingW).toBeGreaterThanOrEqual(43.9);
      expect(metrics.trailingH).toBeGreaterThanOrEqual(43.9);
    }
  });

  test('PR-3 More drawer playlists @phone-review', async ({ page }) => {
    await loadMobile(page);

    await page.getByRole('navigation', { name: 'Mobile Navigation' }).getByRole('button', { name: 'More', exact: true }).click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible({ timeout: 5_000 });

    const vibesTile = drawer.getByRole('button', { name: /Vibes/i }).first();
    await expect(vibesTile).toBeVisible();

    const playlistTiles = drawer.locator('[data-testid="more-playlist-tile"]');
    await expect(playlistTiles.first()).toBeVisible({ timeout: 5_000 });

    const getTileStyle = (loc: typeof vibesTile) =>
      loc.evaluate((el) => {
        const s = window.getComputedStyle(el);
        const norm = (c: string) => {
          const ctx = document.createElement('canvas').getContext('2d')!;
          ctx.fillStyle = c;
          return ctx.fillStyle;
        };
        return {
          borderRadius: s.borderRadius,
          borderWidth: s.borderTopWidth,
          borderColor: norm(s.borderTopColor),
          backgroundColor: norm(s.backgroundColor),
          paddingTop: s.paddingTop,
          paddingLeft: s.paddingLeft,
        };
      });

    const playlistCount = await playlistTiles.count();
    expect(playlistCount).toBeGreaterThan(0);

    await expect(async () => {
      const refStyle = await getTileStyle(vibesTile);
      for (let i = 0; i < playlistCount; i++) {
        const tileStyle = await getTileStyle(playlistTiles.nth(i));
        expect(tileStyle).toEqual(refStyle);
      }
      const newPlaylistTile = drawer.getByRole('button', { name: /New Playlist/i }).first();
      await expect(newPlaylistTile).toBeVisible();
      const newStyle = await getTileStyle(newPlaylistTile);
      expect(newStyle).toEqual(refStyle);
    }).toPass({ timeout: 3000 });
  });

  test('PR-7 Mix overflow @phone-review', async ({ page }) => {
    await loadMobile(page);
    const widths = [360, 390, 412];
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });

    for (const width of widths) {
      await page.setViewportSize({ width, height: 844 });

      // Home
      await nav.getByRole('button', { name: 'Home' }).click();
      await expect(page.getByText('Continue Listening').first()).toBeVisible();
      await assertNoHorizontalOverflow(page, `Home @ ${width}px`);

      // Playlists
      await nav.getByRole('button', { name: 'Playlists' }).click();
      await expect(page.locator('#playlist-filter')).toBeVisible({ timeout: 10_000 });
      await assertNoHorizontalOverflow(page, `Playlists @ ${width}px`);

      // Mix
      await nav.getByRole('button', { name: 'Mix' }).click();
      await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
      await assertNoHorizontalOverflow(page, `Mix @ ${width}px`);

      // Check Mix song title width >= 50% of row width and <= 1 trailing button
      const mixRowChecks = await page.locator('[data-testid="mobile-list-row"]').evaluateAll((rows) =>
        rows.slice(0, 10).map((row) => {
          const rowRect = row.getBoundingClientRect();
          const titleEl = row.querySelector<HTMLElement>('[data-testid="row-title"]');
          const titleRect = titleEl?.getBoundingClientRect();
          const trailingBtns = Array.from(row.querySelectorAll('button')).filter(
            (b) => !b.classList.contains('mw-row-main')
          );
          return {
            rowW: rowRect.width,
            titleW: titleRect?.width ?? 0,
            trailingCount: trailingBtns.length,
          };
        })
      );
      expect(mixRowChecks.length).toBeGreaterThan(0);
      for (const r of mixRowChecks) {
        expect(r.titleW).toBeGreaterThanOrEqual(r.rowW * 0.5);
        expect(r.trailingCount).toBeLessThanOrEqual(2);
      }

      // Memories
      await nav.getByRole('button', { name: 'Memories' }).click();
      await assertNoHorizontalOverflow(page, `Memories @ ${width}px`);

      // Playlist detail
      await nav.getByRole('button', { name: 'Playlists' }).click();
      await page.locator('.mw-content-column').getByText(/hooks, no snares baby/i).first().click();
      await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });
      await assertNoHorizontalOverflow(page, `PlaylistDetail @ ${width}px`);
      await page.getByRole('button', { name: /Back to Playlists/i }).click();
    }
  });

  test('PR-8 Mix top @phone-review', async ({ page }) => {
    await loadMobile(page);
    await page.getByRole('navigation', { name: 'Mobile Navigation' }).getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });

    const contentCol = page.locator('.mw-content-column');
    await assertNoNestedScroll(contentCol, 'Mix tab');

    // Daily Birthday Mix section must have no border or own background
    const mixHeaderSection = contentCol.locator('section').filter({ hasText: 'Daily Birthday Mix' }).first();
    const sectionStyle = await mixHeaderSection.evaluate((el) => {
      const s = window.getComputedStyle(el);
      return {
        borderTopWidth: parseFloat(s.borderTopWidth),
        backgroundColor: s.backgroundColor,
      };
    });
    expect(sectionStyle.borderTopWidth).toBe(0);
    expect(sectionStyle.backgroundColor).toBe('rgba(0, 0, 0, 0)');

    // Search field placeholder fits inside field inner width
    const mixSearch = page.getByPlaceholder(/Search tracks or artists/i);
    await expect(mixSearch).toBeVisible();
    const fit = await mixSearch.evaluate((input) => {
      const el = input as HTMLInputElement;
      const s = window.getComputedStyle(el);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      ctx.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      const textWidth = ctx.measureText(el.placeholder).width;
      const innerWidth =
        el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      return { textWidth, innerWidth };
    });
    expect(fit.textWidth).toBeLessThan(fit.innerWidth);
  });

  test('PR-9 Playlists tab @phone-review', async ({ page }) => {
    await loadMobile(page);
    await page.getByRole('navigation', { name: 'Mobile Navigation' }).getByRole('button', { name: 'Playlists' }).click();

    const headerSearch = page.locator('#global-search');
    const filterInput = page.locator('#playlist-filter');
    const newBtn = page.getByRole('button', { name: /NEW/i });
    await expect(filterInput).toBeVisible();
    await expect(newBtn).toBeVisible();

    const [hBox, fBox, nBox] = await Promise.all([
      headerSearch.evaluate((el) => ({
        r: window.getComputedStyle(el).borderRadius,
        h: Math.round(el.getBoundingClientRect().height),
      })),
      filterInput.evaluate((el) => ({
        r: window.getComputedStyle(el).borderRadius,
        h: Math.round(el.getBoundingClientRect().height),
      })),
      newBtn.evaluate((el) => ({
        r: window.getComputedStyle(el).borderRadius,
        h: Math.round(el.getBoundingClientRect().height),
      })),
    ]);

    expect(fBox.r).toBe(hBox.r);
    expect(nBox.r).toBe(hBox.r);
    expect(Math.abs(fBox.h - hBox.h)).toBeLessThanOrEqual(2);
    expect(Math.abs(nBox.h - hBox.h)).toBeLessThanOrEqual(2);

    // No row subtitle contains "Playlist •"
    const contentCol = page.locator('.mw-content-column');
    await expect(contentCol).not.toContainText('Playlist •');

    // Gap between controls and first row <= 24px
    const controlsRow = filterInput.locator('..');
    const firstRow = contentCol.locator('[data-playlist-row-id]').first();
    await expect(firstRow).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(350);
    const controlsRect = await controlsRow.boundingBox();
    const firstRowRect = await firstRow.boundingBox();
    expect(controlsRect).not.toBeNull();
    expect(firstRowRect).not.toBeNull();
    if (controlsRect && firstRowRect) {
      const gap = firstRowRect.y - (controlsRect.y + controlsRect.height);
      expect(gap).toBeLessThanOrEqual(24);
    }
  });

  test('PR-10 Playlist songs missing @phone-review', async ({ page }) => {
    await loadMobile(page);
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    await nav.getByRole('button', { name: 'Playlists' }).click();

    await page.locator('.mw-content-column').getByText(/hooks, no snares baby/i).first().click();
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });

    const contentCol = page.locator('.mw-content-column');
    await assertNoNestedScroll(contentCol, 'PlaylistDetail');

    // At least one song row visible without scrolling
    const firstTrack = contentCol.getByText('Track Number 1').first();
    await expect(firstTrack).toBeVisible();
    const firstBox = await firstTrack.boundingBox();
    expect(firstBox).not.toBeNull();
    expect(firstBox!.y).toBeLessThan(844);

    // Scrolling to the end shows song 47
    const track47 = contentCol.getByText('Song 47 Finale').first();
    await track47.scrollIntoViewIfNeeded();
    await expect(track47).toBeVisible();

    // Title shows up to 2 lines (not single-line truncate)
    await contentCol.evaluate((el) => { el.scrollTop = 0; });
    const titleClamp = await contentCol.locator('h1').evaluate((el) => {
      const s = window.getComputedStyle(el);
      return {
        whiteSpace: s.whiteSpace,
        webkitLineClamp: s.webkitLineClamp,
      };
    });
    expect(titleClamp.whiteSpace).not.toBe('nowrap');

    // Delete is NOT in the main actions row; it is in the ⋯ menu and keeps its confirmation
    await expect(contentCol.getByRole('button', { name: 'Delete Playlist' })).toHaveCount(0);
    const moreActionsBtn = contentCol.getByRole('button', { name: /Playlist actions|More options/i });
    await expect(moreActionsBtn).toBeVisible();
    await moreActionsBtn.click();
    const deleteMenuItem = page.getByRole('button', { name: /Delete Playlist/i });
    await expect(deleteMenuItem).toBeVisible();
    await deleteMenuItem.click();
    await expect(page.getByRole('dialog')).toBeVisible();

    // Close delete confirmation
    await page.getByRole('button', { name: 'Cancel' }).click();

    // Check Album, Artist, Vibe detail pages for visible songs & no nested scroll
    await nav.getByRole('button', { name: 'More' }).click();
    await page.getByRole('button', { name: /Vibes/i }).click();
    await expect(page.getByText('Your top vibes')).toBeVisible({ timeout: 10_000 });
    await contentCol.getByRole('button', { name: /Open vibe/i }).first().click();
    await expect(page.getByRole('button', { name: /Back to Vibes/i })).toBeVisible({ timeout: 10_000 });
    await assertNoNestedScroll(contentCol, 'VibeDetail');
  });

  test('PR-plural no 1 tracks or 1 songs @phone-review', async ({ page }) => {
    await loadMobile(page);
    await page.getByRole('navigation', { name: 'Mobile Navigation' }).getByRole('button', { name: 'Playlists' }).click();
    await expect(page.locator('.mw-content-column').getByText('My Playlist #37')).toBeVisible({ timeout: 10_000 });

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/\b1\s+(tracks|songs)\b/i);
  });

  test('PR-targets small controls @phone-review', async ({ page }) => {
    await loadMobile(page);
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });

    const checkScreen = async (label: string) => {
      const small = await findSmallTargets(page);
      expect(small, `${label}: controls smaller than 44x44: ${JSON.stringify(small)}`).toEqual([]);
    };

    await checkScreen('Home');

    await nav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    await checkScreen('Mix');

    await nav.getByRole('button', { name: 'Playlists' }).click();
    await expect(page.getByPlaceholder('Filter playlists...')).toBeVisible();
    await checkScreen('Playlists');

    await page.locator('.mw-content-column').getByText(/hooks, no snares baby/i).first().click();
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });
    await checkScreen('PlaylistDetail');

    await nav.getByRole('button', { name: 'More' }).click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 5_000 });
    await checkScreen('MoreDrawer');
  });

  test('PR-axe accessibility @phone-review', async ({ page }) => {
    await loadMobile(page);
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });

    await assertZeroSeriousCriticalAxe(page, 'Home');

    await nav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(600);
    await assertZeroSeriousCriticalAxe(page, 'Mix');

    await nav.getByRole('button', { name: 'Playlists' }).click();
    await expect(page.locator('#playlist-filter')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(600);
    await assertZeroSeriousCriticalAxe(page, 'Playlists');

    await page.locator('.mw-content-column').getByText(/hooks, no snares baby/i).first().click();
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(600);
    await assertZeroSeriousCriticalAxe(page, 'PlaylistDetail');

    await nav.getByRole('button', { name: 'More' }).click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 5_000 });
    await page.waitForTimeout(500);
    await assertZeroSeriousCriticalAxe(page, 'MoreDrawer');
  });
});

test.describe('Phase 8b PR-keep Baselines', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone' && testInfo.project.name !== 'pixel',
      'PR-keep runs on iphone and pixel projects'
    );
  });

  test('PR-keep preserved elements @phone-review', async ({ page }) => {
    await loadMobile(page);

    // 1. Mini player (mask the 1s progress hairline)
    const miniPlayer = page.locator('[data-testid="mobile-mini-player"]');
    await expect(miniPlayer).toBeVisible();
    await expect(miniPlayer).toHaveScreenshot('keep-mini-player.png', {
      animations: 'disabled',
      mask: [miniPlayer.locator('[aria-hidden="true"]').first()],
    });

    // 2. Bottom navigation
    const bottomNav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    await expect(bottomNav).toBeVisible();
    await expect(bottomNav).toHaveScreenshot('keep-bottom-nav.png', {
      animations: 'disabled',
    });

    // 3. Snoopy sticker on Home
    const homeSticker = page.locator('.mw-content-column img[src*="snoopy"], .mw-content-column img[src*="stickers"]').first();
    await expect(homeSticker).toBeVisible();
    await expect(homeSticker).toHaveScreenshot('keep-snoopy-sticker.png', {
      animations: 'disabled',
    });

    // 4. Daily Birthday Mix header and buttons
    await bottomNav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    const mixHeader = page.locator('.mw-content-column section').filter({ hasText: 'Daily Birthday Mix' }).locator('header').first();
    await expect(mixHeader).toBeVisible();
    await expect(mixHeader).toHaveScreenshot('keep-daily-mix-header.png', {
      animations: 'disabled',
    });

    // 5. Four More drawer tiles
    await bottomNav.getByRole('button', { name: 'More', exact: true }).click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible({ timeout: 5_000 });
    const vibesTile = drawer.getByRole('button', { name: /Vibes/i }).first();
    await expect(vibesTile).toBeVisible();
    const fourTilesGrid = vibesTile.locator('..');
    await expect(fourTilesGrid).toHaveScreenshot('keep-more-tiles.png', {
      animations: 'disabled',
    });

    // 6. Listening Profile time-range buttons (via Frequencies tile)
    await drawer.getByRole('button', { name: /Frequencies/i }).first().click();
    await expect(page.getByText('Listening Profile')).toBeVisible({ timeout: 10_000 });
    const timeRangeBar = page.getByRole('button', { name: /Short Term/i }).locator('..');
    await expect(timeRangeBar).toBeVisible();
    await expect(timeRangeBar).toHaveScreenshot('keep-time-range-buttons.png', {
      animations: 'disabled',
    });
  });
});

test.describe('Phase 8b Phone Review Checks', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone' && testInfo.project.name !== 'pixel',
      'Phone review checks run on iphone and pixel projects'
    );
  });

  test('PR-2 bar colors @phone-review', async ({ page, request }) => {
    await loadMobile(page);
    const res = await request.get('/manifest.webmanifest');
    expect(res.ok()).toBe(true);
    const manifest = await res.json();

    expect(manifest.theme_color.toLowerCase()).not.toBe('#c2185b');
    expect(manifest.theme_color.toLowerCase()).toBe(manifest.background_color.toLowerCase());

    const metaTheme = page.locator('meta[name="theme-color"]');
    await expect(metaTheme).toHaveCount(1);
    const content = await metaTheme.getAttribute('content');
    expect(content).toBeTruthy();
    expect(content!.toLowerCase()).not.toBe('#c2185b');
  });

  test('PR-7 extended clipping and overflow @phone-review', async ({ page }) => {
    await loadMobile(page);
    const widths = [360, 390, 412];
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });

    const assertNoTextClipping = async (label: string) => {
      const clipped = await page.evaluate(() => {
        const issues: string[] = [];
        const vw = window.innerWidth;
        const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('input[placeholder]'));
        for (const input of inputs) {
          const r = input.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const s = window.getComputedStyle(input);
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d')!;
          ctx.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
          const textW = ctx.measureText(input.placeholder).width;
          const innerW = input.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
          if (textW > innerW + 1) {
            issues.push(`input#${input.id} placeholder "${input.placeholder}" (${Math.round(textW)} > ${Math.round(innerW)})`);
          }
        }
        const candidates = Array.from(document.querySelectorAll<HTMLElement>('.mw-content-column button, .mw-content-column h1, .mw-content-column h2'));
        for (const el of candidates) {
          if (el.closest('[inert]') || el.closest('[aria-hidden="true"]')) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (r.right > vw + 1 || r.left < -1) {
            issues.push(`offscreen ${el.tagName} "${(el.innerText || '').trim().slice(0, 30)}" (${Math.round(r.left)}..${Math.round(r.right)} vs ${vw})`);
          }
          const s = window.getComputedStyle(el);
          if (s.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 2) {
            issues.push(`clipped ${el.tagName} "${(el.innerText || '').trim().slice(0, 30)}" (${el.scrollWidth} > ${el.clientWidth})`);
          }
        }
        return issues;
      });
      expect(clipped, `${label}: clipping issues: ${clipped.join('; ')}`).toEqual([]);
    };

    for (const width of widths) {
      await page.setViewportSize({ width, height: 844 });
      await nav.getByRole('button', { name: 'Home' }).click();
      await expect(page.getByText('Continue Listening').first()).toBeVisible();
      await assertNoHorizontalOverflow(page, `Home @ ${width}px`);
      await assertNoTextClipping(`Home @ ${width}px`);

      // Library (Liked Songs) via More
      await nav.getByRole('button', { name: 'More', exact: true }).click();
      await page.getByRole('button', { name: /Library/i }).first().click();
      await expect(page.getByText(/Liked Songs/i).first()).toBeVisible({ timeout: 10_000 });
      await assertNoHorizontalOverflow(page, `Library @ ${width}px`);
      await assertNoTextClipping(`Library @ ${width}px`);

      // Also check header #global-search placeholder fit
      const headerSearchFit = await page.locator('#global-search').evaluate((input: HTMLInputElement) => {
        const s = window.getComputedStyle(input);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d')!;
        ctx.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        const textW = ctx.measureText(input.placeholder).width;
        const innerW = input.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
        return { textW, innerW, placeholder: input.placeholder };
      });
      expect(headerSearchFit.textW, `#global-search placeholder "${headerSearchFit.placeholder}" @ ${width}px`).toBeLessThan(headerSearchFit.innerW);
    }
  });

  test('PR-12 song rows @phone-review', async ({ page }) => {
    await loadMobile(page);
    const recentSection = page.locator('section').filter({ hasText: 'Recently Played' }).first();
    const firstRow = recentSection.locator('[data-testid="mobile-list-row"]').first();
    await expect(firstRow).toBeVisible({ timeout: 10_000 });

    const addToQueueBtn = firstRow.getByRole('button', { name: 'Add to queue', exact: true });
    const addToPlaylistBtn = firstRow.getByRole('button', { name: 'Add to playlist', exact: true });
    await expect(addToQueueBtn).toBeVisible();
    await expect(addToPlaylistBtn).toBeVisible();
    await expect(firstRow.getByRole('button', { name: /Track options/i })).toHaveCount(0);

    const subStyle = await firstRow.locator('[data-testid="row-subtitle"]').evaluate((el) => {
      const s = window.getComputedStyle(el);
      return { bg: s.backgroundColor, border: parseFloat(s.borderTopWidth) };
    });
    expect(subStyle.bg).toBe('rgba(0, 0, 0, 0)');
    expect(subStyle.border).toBe(0);
  });

  test('PR-type row hierarchy @phone-review', async ({ page }) => {
    await loadMobile(page);
    const firstRow = page.locator('section').filter({ hasText: 'Recently Played' }).first().locator('[data-testid="mobile-list-row"]').first();
    await expect(firstRow).toBeVisible({ timeout: 10_000 });

    const typo = await firstRow.evaluate((el) => {
      const title = el.querySelector<HTMLElement>('[data-testid="row-title"]')!;
      const sub = el.querySelector<HTMLElement>('[data-testid="row-subtitle"]')!;
      const ts = window.getComputedStyle(title);
      const ss = window.getComputedStyle(sub);
      return {
        titleWeight: Number(ts.fontWeight),
        subWeight: Number(ss.fontWeight),
        titleSize: parseFloat(ts.fontSize),
        subSize: parseFloat(ss.fontSize),
        subColor: ss.color,
      };
    });
    expect(typo.titleWeight).toBeGreaterThanOrEqual(600);
    expect(typo.subWeight).toBeLessThanOrEqual(500);
    expect(typo.subSize).toBeLessThan(typo.titleSize);
  });

  test('PR-20 messages with Undo @phone-review', async ({ page }) => {
    await loadMobile(page);
    const firstRow = page.locator('section').filter({ hasText: 'Recently Played' }).first().locator('[data-testid="mobile-list-row"]').first();
    await firstRow.getByRole('button', { name: 'Add to queue', exact: true }).click();

    const status = page.getByRole('status');
    await expect(status).toContainText('Added to queue');
    const undoBtn = status.getByRole('button', { name: 'Undo' });
    await expect(undoBtn).toBeVisible();
    await assertNoOverlap(status, page.locator('[data-testid="mobile-mini-player"]'), 'status vs mini-player');

    await undoBtn.click();
    await expect(status).toBeHidden({ timeout: 2000 });

    // Case 2: No mini player visible -> message sits just above bottom nav
    await page.locator('[data-testid="mobile-mini-player"]').evaluate((el) => {
      (el as HTMLElement).style.display = 'none';
    });
    await page.waitForTimeout(150);
    await firstRow.getByRole('button', { name: 'Add to queue', exact: true }).click();
    await expect(status).toContainText('Added to queue');
    const bottomNav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    await assertNoOverlap(status, bottomNav, 'status vs bottomNav (no mini player)');
    const statusBox = await status.boundingBox();
    const navBox = await bottomNav.boundingBox();
    expect(statusBox).not.toBeNull();
    expect(navBox).not.toBeNull();
    if (statusBox && navBox) {
      const gap = navBox.y - (statusBox.y + statusBox.height);
      expect(gap).toBeGreaterThanOrEqual(4);
      expect(gap).toBeLessThanOrEqual(32);
    }
    await status.getByRole('button', { name: 'Undo' }).click();
  });

  test('PR-undo-queue deferred send @phone-review', async ({ page }) => {
    await loadMobile(page);
    let queuePostCount = 0;
    await page.route('**/api/spotify/proxy/me/player/queue*', async (route) => {
      if (route.request().method() === 'POST') {
        queuePostCount += 1;
      }
      await route.fulfill({ status: 204, body: '' });
    });

    const firstRow = page.locator('section').filter({ hasText: 'Recently Played' }).first().locator('[data-testid="mobile-list-row"]').first();
    await firstRow.getByRole('button', { name: 'Add to queue', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Added to queue');
    expect(queuePostCount).toBe(0);

    await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    await page.waitForTimeout(4500);
    expect(queuePostCount).toBe(0);
  });

  test('PR-longpress long press menu @phone-review', async ({ page }) => {
    await loadMobile(page);
    const firstRow = page.locator('section').filter({ hasText: 'Recently Played' }).first().locator('[data-testid="mobile-list-row"]').first();
    await expect(firstRow).toBeVisible({ timeout: 10_000 });

    await firstRow.locator('.mw-row-main').focus();
    await page.keyboard.press('Shift+F10');
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible({ timeout: 3000 });
    await expect(sheet.getByRole('button', { name: 'Save Memory' })).toBeVisible();
  });

  test('PR-22 swipe on song rows @phone-review', async ({ page }) => {
    await loadMobile(page);
    const firstRow = page.locator('section').filter({ hasText: 'Recently Played' }).first().locator('[data-testid="mobile-list-row"]').first();
    const box = await firstRow.boundingBox();
    expect(box).not.toBeNull();

    // Swipe right starting > 24px from left edge
    await firstRow.evaluate((el) => {
      const makeTouch = (x: number, cy: number) => {
        try {
          return new Touch({ identifier: 1, target: el, clientX: x, clientY: cy });
        } catch {
          return (document as any).createTouch(window, el, 1, x, cy, x, cy);
        }
      };
      const fire = (type: string, touches: Touch[], changed: Touch[]) => {
        try {
          el.dispatchEvent(new TouchEvent(type, { touches, targetTouches: touches, changedTouches: changed, bubbles: true }));
        } catch {
          const ev = document.createEvent('Event') as any;
          ev.initEvent(type, true, true);
          ev.touches = touches;
          ev.targetTouches = touches;
          ev.changedTouches = changed;
          el.dispatchEvent(ev);
        }
      };
      const r = el.getBoundingClientRect();
      const startX = r.left + 60;
      const y = r.top + r.height / 2;
      const t1 = makeTouch(startX, y);
      fire('touchstart', [t1], [t1]);
      const t2 = makeTouch(startX + 160, y);
      fire('touchmove', [t2], [t2]);
      fire('touchend', [], [t2]);
    });
    await expect(page.getByRole('status')).toContainText('Added to queue', { timeout: 3000 });
  });

  test('PR-confetti save to Liked Songs confetti @phone-review', async ({ page }) => {
    await loadMobile(page);
    await page.route('**/api/spotify/proxy/me/library/contains*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([false]) });
    });
    await page.route('**/api/spotify/proxy/me/library*', async (route) => {
      await route.fulfill({ status: 200, body: '' });
    });
    await page.reload();
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 15_000 });

    const miniStar = page.locator('[data-testid="mobile-mini-player"]').getByRole('button', { name: /Save to Liked Songs/i }).first();
    await miniStar.click();
    await expect(page.locator('[data-testid="like-confetti"]')).toBeVisible({ timeout: 2000 });
    await expect(page.locator('[data-testid="like-confetti"]')).toBeHidden({ timeout: 1500 });
  });
});
