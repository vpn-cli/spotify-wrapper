import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';

async function waitForImages(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const imgs = Array.from(document.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise<void>((resolve) => {
          img.addEventListener('load', () => resolve(), { once: true });
          img.addEventListener('error', () => resolve(), { once: true });
          setTimeout(resolve, 3000);
        });
      })
    );
  });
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
    await expect(page.getByText('Playback Queue')).toBeVisible();
    await expect(page.getByText('4 Tracks', { exact: true })).toBeVisible({ timeout: 10_000 });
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
    await page.waitForTimeout(450);

    await expect(page).toHaveScreenshot('lyrics.png', {
      mask: [page.locator('.lyric-line-active')],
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
    await expect(page.getByText('RECALLING MEMORIES...')).toBeHidden({ timeout: 10_000 });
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
    await expect(nowPlayingPanel.getByRole('button', { name: 'Queue (4)' })).toBeVisible({
      timeout: 10_000,
    });
    await expect(nowPlayingPanel.getByText('No Surprises')).toBeVisible({ timeout: 10_000 });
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
