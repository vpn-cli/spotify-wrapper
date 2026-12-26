import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';

/**
 * Waits until every image on the screen has finished loading (or failed) and is decoded.
 * A lazy image below the screen never loads, so it isn't waited for. After a cold start the
 * dev server needs more than 3 s for the first covers, so there is no silent time limit:
 * an image that is still loading fails the test with its name (8c.4).
 */
async function waitForImages(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  const onScreenLoading = () =>
    page.evaluate(() =>
      Array.from(document.images)
        .filter((img) => {
          const r = img.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
        })
        .filter((img) => !img.complete)
        .map((img) => img.currentSrc || img.src)
    );
  await expect.poll(onScreenLoading, { message: 'images on the screen still loading', timeout: 15_000 }).toEqual([]);
  await page.evaluate(() =>
    Promise.all(
      Array.from(document.images)
        .filter((img) => img.complete && img.naturalWidth > 0)
        .map((img) => img.decode().catch(() => undefined))
    )
  );
}

async function stabilizeVisuals(page: Page) {
  // Hide z-0 ambient floating notes / pulsing orbs (which would otherwise
  // cause Playwright's screen-space mask boxes to cover foreground UI),
  // and hide the rAF-driven scooter handle whose bounding box otherwise
  // shifts by 1px between screenshot frames.
  await page.addStyleTag({
    content: `
      .animate-float,
      [data-testid="music-world"] .animate-pulse,
      .progress-thumb {
        visibility: hidden !important;
      }
    `,
  });
}

test.describe('Phase 1 Baseline Screenshots', () => {
  test.beforeEach(async ({ page }) => {
    // Seed Math.random so HeroSlideshow shuffle and MemoryCard decor are deterministic.
    await page.addInitScript(() => {
      let seed = 0x1a2b3c4d;
      Math.random = () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    });
    // The mock "played" date is fixed (Nov 2023), so Home's "1130d ago" changed with the real date.
    // Start the page clock on a fixed date. Time still runs at normal speed: the playback clock and
    // timers act as before. page.clock isn't used, because it also replaces timers and rAF (8c.4).
    await page.addInitScript((start) => {
      const RealDate = Date;
      const offset = start - RealDate.now();
      const now = () => RealDate.now() + offset;
      function ShiftedDate(this: unknown, ...args: ConstructorParameters<DateConstructor>) {
        if (!new.target) return new RealDate(now()).toString();
        return args.length ? new RealDate(...args) : new RealDate(now());
      }
      Object.setPrototypeOf(ShiftedDate, RealDate);
      ShiftedDate.prototype = RealDate.prototype;
      ShiftedDate.now = now;
      globalThis.Date = ShiftedDate as unknown as DateConstructor;
    }, Date.UTC(2026, 11, 19, 12));

    await setupMockE2ERoutes(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Karma Police').first()).toBeVisible({ timeout: 15_000 });
    await waitForImages(page);
    await stabilizeVisuals(page);
    // Allow initial GSAP mount entrance (800ms) and palette cross-fade (600ms) to settle
    await page.waitForTimeout(1000);
  });

  test('mobile: Home', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only baseline');
    const miniPlayerProgress = page
      .locator('[data-testid="mobile-mini-player"] [aria-hidden="true"]')
      .first();

    await expect(page).toHaveScreenshot('home.png', {
      mask: [
        miniPlayerProgress,
        page.locator('.mw-content-column section').first(),
      ],
    });
  });

  test('mobile: Now Playing open', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only baseline');
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    const nowPlayingPanel = page.locator('.mw-now-playing-panel');
    await expect(nowPlayingPanel).toBeVisible();
    await expect(nowPlayingPanel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });
    await waitForImages(page);
    await page.waitForTimeout(200);

    await expect(page).toHaveScreenshot('now-playing.png', {
      mask: [
        nowPlayingPanel.locator('.aspect-square'),
        nowPlayingPanel.locator('.group\\/slider'),
      ],
    });
  });

  test('mobile: More drawer open', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only baseline');
    const miniPlayerProgress = page
      .locator('[data-testid="mobile-mini-player"] [aria-hidden="true"]')
      .first();

    await page.getByRole('button', { name: 'More', exact: true }).click();
    const moreDialog = page.getByRole('dialog', { name: 'Explore & Library' });
    await expect(moreDialog).toBeVisible();
    await expect(moreDialog.getByText('My Favorites')).toBeVisible({ timeout: 10_000 });
    await waitForImages(page);
    await page.waitForTimeout(450);

    await expect(page).toHaveScreenshot('more-drawer.png', {
      mask: [miniPlayerProgress],
    });
  });

  test('mobile: QueueModal open', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only baseline');
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    const nowPlayingPanel = page.locator('.mw-now-playing-panel');
    await expect(nowPlayingPanel).toBeVisible();
    await expect(nowPlayingPanel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });

    await nowPlayingPanel.getByRole('button', { name: 'Open Queue' }).click();
    // Live-test fixes (20 Dec 2026): the phone header is "Queue", and the count shows only in its tab.
    const queueDialog = page.getByRole('dialog', { name: /Queue/i });
    await expect(queueDialog).toBeVisible();
    await expect(queueDialog.getByRole('button', { name: 'Up Next 4', exact: true })).toBeVisible({ timeout: 10_000 });
    await waitForImages(page);
    await page.waitForTimeout(450);

    await expect(page).toHaveScreenshot('queue-modal.png', {
      mask: [],
    });
  });

  test('mobile: Lyrics open', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only baseline');
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    const nowPlayingPanel = page.locator('.mw-now-playing-panel');
    await expect(nowPlayingPanel).toBeVisible();
    await expect(nowPlayingPanel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });

    await nowPlayingPanel.getByRole('button', { name: 'Toggle Lyrics' }).click();
    await expect(page.locator('.lyrics-container')).toContainText('Karma police', {
      timeout: 10_000,
    });
    // The view slides in and the lines glide to their place for up to 920 ms (600 ms and a 320 ms delay).
    // Take the picture when nothing has moved for 300 ms. The active line and the dots of the current
    // pause always animate; they are masked.
    await page.waitForTimeout(450);
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            const view = document.querySelector('[aria-label="Lyrics"]')!;
            const places = () =>
              [view, ...Array.from(view.querySelectorAll('*'))]
                .filter((el) => !el.closest('.lyric-line-active') && !el.matches('[class*="interlude-dot-"]'))
                .map((el) => { const r = el.getBoundingClientRect(); return `${r.x},${r.y},${r.width}`; })
                .join(' ');
            const before = places();
            await new Promise((done) => setTimeout(done, 300));
            const gliding = view.getAnimations({ subtree: true }).some((a) => a instanceof CSSTransition && a.playState === 'running');
            return !gliding && places() === before;
          }),
        { message: 'the Lyrics view still moves', timeout: 10_000 }
      )
      .toBe(true);

    // The lines rest at a part of a pixel. With will-change, Chromium can keep the text as it was drawn
    // during the glide (432 px different in 1 of 15 runs), so draw it again where it rests.
    await page.addStyleTag({ content: '.lyrics-container, .lyrics-container * { will-change: auto !important; }' });
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

    await expect(page).toHaveScreenshot('lyrics.png', {
      // The dots of the current pause pulse and grow: their whole row is masked, so the mask keeps its size.
      mask: [page.locator('.lyric-line-active'), page.locator('.interlude-dot-1').locator('..')],
    });
  });

  test('mobile: Memories grid', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only baseline');
    const miniPlayerProgress = page
      .locator('[data-testid="mobile-mini-player"] [aria-hidden="true"]')
      .first();

    await page
      .getByRole('navigation', { name: 'Mobile Navigation' })
      .getByRole('button', { name: 'Memories' })
      .click();
    await expect(page.getByText('My memories')).toBeVisible();
    await expect(page.getByText('4 SAVED')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('RECALLING MEMORIES…')).toBeHidden({ timeout: 10_000 });
    await expect(page.locator('.mw-content-column').getByText('My Favorites').first()).toBeVisible({ timeout: 10_000 });
    await waitForImages(page);
    await page.waitForTimeout(400);

    await expect(page).toHaveScreenshot('memories.png', {
      mask: [miniPlayerProgress],
    });
  });

  test('mobile: Mix', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only baseline');
    const miniPlayerProgress = page
      .locator('[data-testid="mobile-mini-player"] [aria-hidden="true"]')
      .first();

    await page
      .getByRole('navigation', { name: 'Mobile Navigation' })
      .getByRole('button', { name: 'Mix' })
      .click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible();
    await expect(page.getByText('Play mix (8)')).toBeVisible({ timeout: 10_000 });
    await waitForImages(page);
    await page.waitForTimeout(400);

    await expect(page).toHaveScreenshot('mix.png', {
      mask: [miniPlayerProgress],
    });
  });

  test('desktop: Home with docked panel', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop-only baseline');
    const nowPlayingPanel = page.locator('.mw-now-playing-panel');
    await expect(nowPlayingPanel).toBeVisible();
    // The computer player has no song list any more, only the doors Queue and Recent (Vipin, 27 Dec 2026).
    await expect(nowPlayingPanel.getByRole('button', { name: 'Queue 4 songs' })).toBeVisible({ timeout: 10_000 });
    await expect(nowPlayingPanel.getByRole('button', { name: 'Recent Karma Police' })).toBeVisible({ timeout: 10_000 });
    await waitForImages(page);

    await expect(page).toHaveScreenshot('desktop-home.png', {
      stylePath: path.join(__dirname, 'screenshot.css'),
      mask: [
        page.locator('.mw-content-column section').first(),
        nowPlayingPanel.locator('.aspect-square'),
        nowPlayingPanel.locator('.group\\/slider'),
      ],
    });
  });
});
