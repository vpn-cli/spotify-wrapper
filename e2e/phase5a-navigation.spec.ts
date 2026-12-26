import { test, expect, type Page } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';
import { waitForHydration } from './helpers/layout';
import { sameElsewhere } from './helpers/devices';

async function setupNavMockRoutes(page: Page) {
  await setupMockE2ERoutes(page);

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
    artists: [{ id: 'artist_mock_1', name: 'Radiohead' }],
    images: [{ url: '/soundscape_ref/finalui.png', height: 640, width: 640 }],
  };

  const mockTrack = {
    id: 'track_mock_1',
    name: 'Karma Police',
    uri: 'spotify:track:track_mock_1',
    duration_ms: 261000,
    explicit: false,
    is_playable: true,
    artists: [{ id: 'artist_mock_1', name: 'Radiohead', uri: 'spotify:artist:artist_mock_1' }],
    album: mockAlbum,
  };

  await page.route('**/api/spotify/proxy/search*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        tracks: { items: [mockTrack], total: 1, limit: 20, offset: 0 },
        artists: { items: [mockArtist], total: 1, limit: 20, offset: 0 },
        albums: { items: [mockAlbum], total: 1, limit: 20, offset: 0 },
      }),
    });
  });

  await page.route('**/api/spotify/proxy/artists/*/albums*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [mockAlbum], total: 1, limit: 10, offset: 0 }),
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
        ...mockAlbum,
        tracks: { items: [mockTrack], total: 1, limit: 50, offset: 0 },
      }),
    });
  });
}

async function loadMobileApp(page: Page) {
  await setupNavMockRoutes(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  await expect(page.getByText('Karma Police').first()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(700);
}

test.describe('Phase 5a: Navigation Stack, Scroll Memory & Back Gesture', () => {
  test('Playlist, Artist, Album, and Vibe back navigation returns to source view & restores scroll (in-app & browser back)', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    test.skip(testInfo.project.name === 'desktop', 'Mobile navigation verification');
    await loadMobileApp(page);

    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    const contentCol = page.locator('.mw-content-column');

    // 1. Playlist from Home Continue Listening -> highlights Home -> Back restores Home scroll
    await contentCol.evaluate((el) => { el.scrollTop = 180; });
    await contentCol.getByRole('button', { name: /My Favorites/i }).first().click();
    await expect(page.getByRole('button', { name: 'Back to playlists' })).toBeVisible({ timeout: 10_000 });
    await expect(nav.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    expect(await contentCol.evaluate((el) => el.scrollTop)).toBe(0);

    // In-app back button returns to Home and restores scrollTop
    await page.getByRole('button', { name: 'Back to playlists' }).click();
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 10_000 });
    // Restoration lands after the page's content has laid out, so poll instead of reading once.
    await expect.poll(() => contentCol.evaluate((el) => el.scrollTop), { timeout: 2_000 }).toBeGreaterThanOrEqual(150);

    // 2. Mix -> Artist -> Album -> browser back to Artist -> browser back to Mix
    await nav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    await contentCol.evaluate((el) => { el.scrollTop = 260; });

    await contentCol.getByRole('button', { name: 'Open artist Radiohead' }).first().click();
    await expect(page.getByRole('heading', { name: 'Radiohead' })).toBeVisible({ timeout: 10_000 });
    await expect(nav.getByRole('button', { name: 'Mix' })).toHaveAttribute('aria-current', 'page');
    expect(await contentCol.evaluate((el) => el.scrollTop)).toBe(0);

    // Open Album from ArtistDetail
    await contentCol.getByRole('button', { name: 'Open album OK Computer' }).first().click();
    await expect(page.getByRole('heading', { name: 'OK Computer' })).toBeVisible({ timeout: 10_000 });
    await expect(nav.getByRole('button', { name: 'Mix' })).toHaveAttribute('aria-current', 'page');

    // Browser back -> ArtistDetail
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Radiohead' })).toBeVisible({ timeout: 10_000 });
    await expect(nav.getByRole('button', { name: 'Mix' })).toHaveAttribute('aria-current', 'page');

    // Browser back -> Mix (with scroll restored)
    await page.goBack();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    await expect.poll(() => contentCol.evaluate((el) => el.scrollTop), { timeout: 2_000 }).toBeGreaterThanOrEqual(200);

    // 3. Mix -> Playlist -> active tab tap resets Mix to root scrolled to 0
    await contentCol.getByRole('button', { name: /My Favorites/i }).first().click();
    await expect(page.getByRole('button', { name: 'Back to playlists' })).toBeVisible({ timeout: 10_000 });
    await expect(nav.getByRole('button', { name: 'Mix' })).toHaveAttribute('aria-current', 'page');

    await nav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    expect(await contentCol.evaluate((el) => el.scrollTop)).toBe(0);

    // 4. Vibes -> Vibe detail -> Artist -> Back to Vibe -> Back to Vibes grid
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('button', { name: 'Vibes Genres & moods' }).click();
    await expect(page.getByText('Your top vibes')).toBeVisible({ timeout: 10_000 });
    await contentCol.getByRole('button', { name: /Open vibe/i }).first().click();
    await expect(page.getByRole('button', { name: /Back to Vibes/i })).toBeVisible({ timeout: 10_000 });
    const vibeArtistBtn = contentCol.getByRole('button', { name: /Play Radiohead/i }).first();
    await vibeArtistBtn.click();
    await expect(page.getByRole('heading', { name: 'Radiohead' })).toBeVisible({ timeout: 10_000 });
    await page.goBack();
    await expect(page.getByRole('button', { name: /Back to Vibes/i })).toBeVisible({ timeout: 10_000 });
    await page.goBack();
    await expect(page.getByText('Your top vibes')).toBeVisible({ timeout: 10_000 });
  });

  test('Frequencies, Playlists, Memories, and Search back navigation returns to source view', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    test.skip(testInfo.project.name === 'desktop', 'Mobile navigation verification');
    await loadMobileApp(page);

    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    const contentCol = page.locator('.mw-content-column');

    // 4b. Frequencies -> Artist -> Back returns to Frequencies
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('button', { name: 'Frequencies Top stats' }).click();
    await expect(page.getByText('Listening Profile')).toBeVisible({ timeout: 10_000 });
    await contentCol.getByRole('button', { name: /Play Radiohead/i }).first().click();
    await expect(page.getByRole('heading', { name: 'Radiohead' })).toBeVisible({ timeout: 10_000 });
    await page.goBack();
    await expect(page.getByText('Listening Profile')).toBeVisible({ timeout: 10_000 });

    // 4c. PlaylistsTab -> Playlist -> Back returns to PlaylistsTab
    await nav.getByRole('button', { name: 'Playlists' }).click();
    await expect(page.getByPlaceholder('Filter playlists...')).toBeVisible({ timeout: 10_000 });
    await contentCol.getByRole('button', { name: /Play My Favorites/i }).first().click();
    await expect(page.getByRole('button', { name: 'Back to playlists' })).toBeVisible({ timeout: 10_000 });
    await page.goBack();
    await expect(page.getByPlaceholder('Filter playlists...')).toBeVisible({ timeout: 10_000 });

    // 4d. Memories -> Artist & Playlist -> Back returns to Memories
    await nav.getByRole('button', { name: 'Memories' }).click();
    await expect(page.getByText('My memories')).toBeVisible({ timeout: 10_000 });
    await contentCol.getByRole('button', { name: /Play Radiohead/i }).first().click();
    await expect(page.getByRole('heading', { name: 'Radiohead' })).toBeVisible({ timeout: 10_000 });
    await page.goBack();
    await expect(page.getByText('My memories')).toBeVisible({ timeout: 10_000 });
    await contentCol.getByRole('button', { name: /Play My Favorites/i }).first().click();
    await expect(page.getByRole('button', { name: 'Back to playlists' })).toBeVisible({ timeout: 10_000 });
    await page.goBack();
    await expect(page.getByText('My memories')).toBeVisible({ timeout: 10_000 });

    // 5. Search highlights nothing; opening Album & Playlist from Search highlights nothing & returns to Search
    // By accessible name: PR-13 (9cf9fe5) shortened the phone placeholder to "Search".
    const searchInput = page.getByRole('textbox', { name: 'Search songs, artists, playlists' });
    await searchInput.fill('favorites');
    await expect(contentCol.getByRole('button', { name: 'Open album OK Computer' })).toBeVisible({ timeout: 10_000 });
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(0);

    await contentCol.getByRole('button', { name: 'Open album OK Computer' }).click();
    await expect(page.getByRole('heading', { name: 'OK Computer' })).toBeVisible({ timeout: 10_000 });
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Go back' }).click();
    await expect(contentCol.getByRole('button', { name: 'Open artist Radiohead' })).toBeVisible({ timeout: 10_000 });

    await contentCol.getByRole('button', { name: 'Open playlist My Favorites' }).click();
    await expect(page.getByRole('button', { name: 'Back to playlists' })).toBeVisible({ timeout: 10_000 });
    await page.goBack();
    await expect(contentCol.getByRole('button', { name: 'Open artist Radiohead' })).toBeVisible({ timeout: 10_000 });
  });

  test('Back gesture & CloseWatcher: overlays close one layer at a time without pushing history; Home root leaves app', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile back gesture verification');

    await setupNavMockRoutes(page);
    await page.goto('about:blank');
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Karma Police').first()).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(700);

    const initialHistoryLength = await page.evaluate(() => window.history.length);

    // Open More -> must not push history
    await page.getByRole('button', { name: 'More', exact: true }).click();
    const moreDialog = page.getByRole('dialog', { name: 'Explore & Library' });
    await expect(moreDialog).toBeVisible();
    expect(await page.evaluate(() => window.history.length)).toBe(initialHistoryLength);

    await page.keyboard.press('Escape');
    await expect(moreDialog).toBeHidden({ timeout: 5_000 });

    // Open Now Playing -> Queue -> one close closes Queue ONLY -> next closes Now Playing
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    const npPanel = page.locator('.mw-now-playing-panel');
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });
    expect(await page.evaluate(() => window.history.length)).toBe(initialHistoryLength);

    await npPanel.getByRole('button', { name: 'Open Queue' }).click();
    const queueDialog = page.getByRole('dialog', { name: /Queue/i });
    await expect(queueDialog).toBeVisible();
    expect(await page.evaluate(() => window.history.length)).toBe(initialHistoryLength);

    await page.keyboard.press('Escape');
    await expect(queueDialog).toBeHidden({ timeout: 5_000 });
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'open');

    // Open Lyrics over Now Playing -> one close closes Lyrics ONLY -> next closes Now Playing
    await npPanel.getByRole('button', { name: /Lyrics/i }).click();
    const lyricsCloseBtn = page.getByRole('button', { name: /Close lyrics/i });
    await expect(lyricsCloseBtn).toBeVisible({ timeout: 5_000 });
    expect(await page.evaluate(() => window.history.length)).toBe(initialHistoryLength);

    await page.keyboard.press('Escape');
    await expect(lyricsCloseBtn).toBeHidden({ timeout: 5_000 });
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'open');

    await page.keyboard.press('Escape');
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'closed', { timeout: 5_000 });

    // At root of Home, browser back leaves the app (returns to about:blank)
    await page.goBack();
    await expect(page).toHaveURL('about:blank');
  });

  test('Chromium CloseWatcher fires close on overlays (Now Playing, Lyrics, Dialog-mode sheet) without grouping across taps', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'pixel', 'CloseWatcher is Chromium-specific');

    await page.addInitScript(() => {
      const OrigCW = (window as unknown as { CloseWatcher?: new () => unknown }).CloseWatcher;
      if (typeof OrigCW !== 'function') return;
      const log: Array<{ active: boolean; destroyed: boolean; instance: { close: () => void } }> = [];
      (window as unknown as { __cwLog: typeof log }).__cwLog = log;
      class TrackedCloseWatcher extends (OrigCW as new () => { close: () => void; destroy: () => void }) {
        constructor() {
          super();
          const entry = { active: Boolean(navigator.userActivation?.isActive), destroyed: false, instance: this };
          log.push(entry);
          const origDestroy = this.destroy.bind(this);
          this.destroy = () => {
            entry.destroyed = true;
            return origDestroy();
          };
        }
      }
      (window as unknown as { CloseWatcher: unknown }).CloseWatcher = TrackedCloseWatcher;
    });

    await setupNavMockRoutes(page);
    // Test Dialog mode at sm+ (768x900) while still below lg (1024px) so Now Playing sheet is mobile
    await page.setViewportSize({ width: 768, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Karma Police').first()).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(700);

    const hasCloseWatcher = await page.evaluate(() => typeof (window as unknown as { CloseWatcher?: unknown }).CloseWatcher === 'function');
    expect(hasCloseWatcher).toBe(true);

    // Open Now Playing (tap 1), then Queue in Dialog mode (tap 2)
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    const npPanel = page.locator('.mw-now-playing-panel');
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });

    await npPanel.getByRole('button', { name: 'Open Queue' }).click();
    const queueDialog = page.getByRole('dialog', { name: /Queue/i });
    await expect(queueDialog).toBeVisible();

    // Both watchers must have been created with active user gesture (ungrouped)
    const cwLog = await page.evaluate(() =>
      ((window as unknown as { __cwLog?: Array<{ active: boolean; destroyed: boolean }> }).__cwLog || [])
        .filter((x) => !x.destroyed)
        .map((x) => x.active)
    );
    expect(cwLog).toEqual([true, true]);

    // First CloseWatcher close (simulating Android Back without keydown) closes Queue Dialog ONLY
    await page.evaluate(() => {
      const log = ((window as unknown as { __cwLog: Array<{ destroyed: boolean; instance: { close: () => void } }> }).__cwLog)
        .filter((x) => !x.destroyed);
      log[1].instance.close();
    });
    await expect(queueDialog).toBeHidden({ timeout: 5_000 });
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'open');

    // Second CloseWatcher close closes Now Playing
    await page.evaluate(() => {
      const log = ((window as unknown as { __cwLog: Array<{ destroyed: boolean; instance: { close: () => void } }> }).__cwLog)
        .filter((x) => !x.destroyed);
      log[0].instance.close();
    });
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'closed', { timeout: 5_000 });
  });

  test('Task 6 screen moves (8e): tabs slide toward the tab, a detail page slides in, Back reverses it @phone-review', async ({ page }, testInfo) => {
    // 6 screen moves, each waiting for its move to end: about 7s on Chromium, 26s on WebKit in Docker,
    // and over 30s under the pre-push hook's 2 workers. Each step keeps its own 10s limit, so a stuck
    // move still fails at that step.
    test.slow();
    const project = testInfo.project.name;
    const desktop = project === 'desktop';
    const reduced = project === 'iphone-reduced';

    // Records every view transition: its types, and the animations it runs (pseudo-element and name).
    await page.addInitScript(() => {
      type Vt = { types: string[]; anims: string[] };
      const w = window as unknown as { __vt: Vt[] };
      w.__vt = [];
      const original = document.startViewTransition?.bind(document);
      if (!original) return;
      document.startViewTransition = ((arg?: unknown) => {
        const types = arg && typeof arg === 'object' && 'types' in arg ? [...((arg as { types?: string[] }).types ?? [])] : [];
        const record: Vt = { types, anims: [] };
        w.__vt.push(record);
        const transition = original(arg as Parameters<typeof original>[0]);
        transition.ready
          .then(() => {
            record.anims = document
              .getAnimations()
              .filter((a) => (a.effect as KeyframeEffect | null)?.pseudoElement?.startsWith('::view-transition'))
              .map((a) => `${(a.effect as KeyframeEffect).pseudoElement} ${(a as CSSAnimation).animationName ?? ''}`);
          })
          .catch(() => {});
        return transition;
      }) as typeof document.startViewTransition;
    });
    await loadMobileApp(page);

    const contentCol = page.locator('.mw-content-column');
    const tabs = page.getByRole('navigation', { name: desktop ? 'Main Navigation' : 'Mobile Navigation' });
    const resetVt = () => page.evaluate(() => { (window as unknown as { __vt: unknown[] }).__vt = []; });
    const readVt = () => page.evaluate(() => (window as unknown as { __vt: { types: string[]; anims: string[] }[] }).__vt);
    /** The tab container's animation (it stays set after the animation ends) and its slide offset. */
    const tabMotion = () =>
      contentCol.evaluate((col) => {
        const el = col.querySelector('.mw-tab-fade') as HTMLElement | null;
        if (!el) return { name: '(no tab fade)', dx: '' };
        const cs = getComputedStyle(el);
        return { name: cs.animationName, dx: cs.getPropertyValue('--mw-tab-dx').trim() };
      });

    // 1. Tab switches
    await tabs.getByRole('button', { name: 'Playlists', exact: true }).first().click();
    await expect(contentCol.getByRole('button', { name: /My Favorites/i }).first()).toBeVisible({ timeout: 10_000 });
    const toRight = await tabMotion();
    await tabs.getByRole('button', { name: 'Home', exact: true }).first().click();
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 10_000 });
    const toLeft = await tabMotion();
    if (reduced) {
      expect(toRight.name, 'reduced motion: no tab animation').toBe('none');
    } else if (desktop) {
      expect(toRight.name, 'desktop keeps the plain tab fade').toBe('mw-tab-fade-in');
    } else {
      expect(toRight.name, 'phone tab switch: fade and slide').toContain('mw-tab-slide-in');
      expect(toRight.dx, 'Home -> Playlists slides in from the right').toBe('8px');
      expect(toLeft.dx, 'Playlists -> Home slides in from the left').toBe('-8px');
    }

    // 2. Open a playlist, then the in-app Back, then open again and use browser Back
    const openPlaylist = async () => {
      await page.waitForTimeout(400);
      await resetVt();
      await contentCol.getByRole('button', { name: /My Favorites/i }).first().click();
      await expect(page.getByRole('button', { name: /Back to playlists/i })).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(600);
      return readVt();
    };
    const back = async (how: 'button' | 'browser') => {
      await resetVt();
      if (how === 'button') await page.getByRole('button', { name: /Back to playlists/i }).click();
      else await page.goBack();
      await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(600);
      return readVt();
    };
    const names = (vts: { anims: string[] }[]) => vts.flatMap((v) => v.anims).join(' | ');

    const opened = await openPlaylist();
    const backButton = await back('button');
    const opened2 = await openPlaylist();
    const backBrowser = await back('browser');

    if (desktop) {
      // Rule 3: desktop keeps its fade-and-rise open and its instant Back.
      expect(opened.map((v) => v.types), `desktop open ${names(opened)}`).toEqual([[]]);
      expect(names(opened), 'desktop open keeps the rise').toContain('mw-vt-rise');
      expect(backButton, 'desktop Back has no view transition').toEqual([]);
      expect(backBrowser, 'desktop browser Back has no view transition').toEqual([]);
      return;
    }
    for (const [label, vts, type] of [
      ['open', opened, 'mw-nav-forward'],
      ['Back button', backButton, 'mw-nav-back'],
      ['open again', opened2, 'mw-nav-forward'],
      ['browser Back', backBrowser, 'mw-nav-back'],
    ] as const) {
      expect(vts.length, `${label}: one view transition ${JSON.stringify(vts)}`).toBe(1);
      expect(vts[0]?.types, `${label}: transition type`).toEqual([type]);
      const all = names(vts);
      const slide = type === 'mw-nav-forward' ? 'mw-vt-from-right' : 'mw-vt-to-right';
      if (reduced) {
        expect(all, `${label} (reduced motion): no slide`).not.toMatch(/mw-vt-from-right|mw-vt-to-right/);
        expect(all, `${label} (reduced motion): a fade`).toMatch(/mw-vt-fade-(in|out)/);
      } else {
        expect(all, `${label}: slides (${all})`).toContain(slide);
      }
    }
  });
});
