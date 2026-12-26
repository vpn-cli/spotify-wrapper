import { expect, test } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';
import { waitForHydration } from './helpers/layout';
import { sameElsewhere } from './helpers/devices';

test.describe('Weak network during initial login check', () => {
  test('keeps showing home loading with reconnecting notice until session recovers', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced', 'desktop');
    await setupMockE2ERoutes(page);
    await page.clock.install();
    let sessionRequests = 0;
    await page.route('**/api/spotify/session*', async (route) => {
      sessionRequests += 1;
      if (sessionRequests <= 2) {
        await route.abort('internetdisconnected');
        return;
      }
      await route.fallback();
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForHydration(page);

    await expect(page.getByText('Reconnecting to Spotify…')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('heading', { name: 'Put a record on.' })).toHaveCount(0);
    await page.clock.runFor(5_000); // the app looks again

    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('home-playlist-card').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Reconnecting to Spotify…')).toHaveCount(0);
  });

  test('shows the login screen once the server confirms there is no active session', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced', 'desktop');
    await setupMockE2ERoutes(page);
    await page.clock.install();
    let sessionRequests = 0;
    await page.route('**/api/spotify/session*', async (route) => {
      sessionRequests += 1;
      if (sessionRequests <= 2) {
        await route.abort('internetdisconnected');
        return;
      }
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'No active session' }),
      });
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await waitForHydration(page);

    await expect(page.getByText('Reconnecting to Spotify…')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('heading', { name: 'Put a record on.' })).toHaveCount(0);
    await page.clock.runFor(5_000); // the app looks again

    await expect(page.getByRole('heading', { name: 'Put a record on.' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Reconnecting to Spotify…')).toHaveCount(0);
  });
});
