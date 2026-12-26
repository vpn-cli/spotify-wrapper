import { test, expect, type Page } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';

/**
 * Vipin, 25 Dec 2026, in the installed app on a computer: nothing in the right column. The window had been small
 * (the Widget view), and the closed phone player left its opacity 0 on the column when the window got large.
 */
const SMALL = { width: 440, height: 800 };
const LARGE = { width: 1440, height: 900 };

async function expectPlayerColumn(page: Page) {
  const column = page.locator('.mw-now-playing-panel');
  await expect(column).toHaveAttribute('data-sheet-state', 'desktop');
  await expect(column).toHaveCSS('opacity', '1');
  await expect(column).toHaveCSS('visibility', 'visible');
  await expect(column).toHaveCSS('position', 'static');
  await expect(column).not.toHaveAttribute('inert', /.*/);
  await expect(page.locator('.mw-content-column')).not.toHaveAttribute('aria-hidden', 'true');
  await expect(column.getByRole('heading', { name: 'Karma Police' })).toBeInViewport();
}

test.describe('PR-47 the player column after a change of the window size @phone-review', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Only a computer has a window that changes its size');
    await setupMockE2ERoutes(page);
  });

  test('from the Widget view to the full window', async ({ page }) => {
    await page.setViewportSize({ width: 440, height: 210 });
    await page.goto('/?world=music&view=widget');
    await page.getByRole('button', { name: 'Expand to full player' }).click();
    // The app changes the view first, and then the window grows.
    await expect(page.locator('.mw-now-playing-panel')).toHaveAttribute('data-sheet-state', 'closed');
    await page.setViewportSize(LARGE);
    await expectPlayerColumn(page);
  });

  test('from large to small and back, also with the phone player open', async ({ page }) => {
    await page.setViewportSize(LARGE);
    await page.goto('/');
    await expectPlayerColumn(page);

    await page.setViewportSize(SMALL);
    await expect(page.locator('.mw-now-playing-panel')).toHaveCSS('opacity', '0');
    await page.setViewportSize(LARGE);
    await expectPlayerColumn(page);

    await page.setViewportSize(SMALL);
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(page.locator('.mw-now-playing-panel')).toHaveAttribute('data-sheet-state', 'open');
    await expect(page.locator('.mw-now-playing-panel')).toHaveCSS('opacity', '1');
    await page.setViewportSize(LARGE);
    await expectPlayerColumn(page);
  });
});
