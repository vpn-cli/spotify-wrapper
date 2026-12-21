import { test, expect } from '@playwright/test';
import { setupMockE2ERoutes } from '../helpers/mockRoutes';

// Not a check. In Playwright's Linux image, WebKit draws with Mesa's software GL, and a new shader
// cache is empty. The first frames of each screen then wait for shader compiles: on this PC the
// first Now Playing open took 9-19 s with an empty cache and 2.8 s with a filled one (21 Dec 2026).
// This opens Now Playing once with long waits, so that no check pays that cost.
test('fill the shader cache: Home, then Now Playing', async ({ page }) => {
  test.setTimeout(300_000);
  await setupMockE2ERoutes(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Karma Police').first()).toBeVisible({ timeout: 60_000 });
  await page.locator('[data-testid="mobile-mini-player"] button').first().click({ timeout: 60_000 });
  await expect(page.locator('.mw-now-playing-panel')).toHaveAttribute('data-sheet-state', 'open', {
    timeout: 120_000,
  });
});
