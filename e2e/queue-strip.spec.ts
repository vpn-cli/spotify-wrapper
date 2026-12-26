import { test, expect, type Page } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';

const open = async (page: Page) => {
  await setupMockE2ERoutes(page);
  await page.goto('/');
  await expect(page.locator('.mw-now-playing-panel').getByRole('heading', { name: 'Karma Police' })).toBeVisible({ timeout: 15_000 });
};

/**
 * Vipin, 25 Dec 2026: "Just have queue and recent and the Snoopy, and when the user clicks on queue, it will
 * automatically open the queue in the full view mode." 27 Dec 2026, about the button at the top: "Remove it from
 * the PC version, but don't remove it from the phone version."
 */
test.describe('PR-48 Queue and Recent under the computer player @phone-review', () => {
  test('each one opens its own part of the full view, and the focus comes back', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'The strip is only in the computer player');
    await open(page);
    const strip = page.getByTestId('np-queue-strip');
    const full = page.getByRole('dialog', { name: /Queue/ });
    await expect(strip.getByRole('button')).toHaveCount(2);
    await expect(page.locator('.mw-now-playing-panel').getByRole('button', { name: 'Open Queue' })).toHaveCount(0);

    for (const [door, part] of [[/^Queue 4 songs$/, /^Up Next/], [/^Recent /, /^Recently Played/]]) {
      await strip.getByRole('button', { name: door }).click();
      await expect(full.getByRole('button', { name: part })).toHaveAttribute('aria-pressed', 'true');
      await page.keyboard.press('Escape');
      await expect(full).toBeHidden();
      await expect(strip.getByRole('button', { name: door })).toBeFocused();
    }

    await strip.getByRole('button', { name: /^Queue/ }).click();
    await full.getByRole('button', { name: 'Clear All' }).click();
    await expect(strip.getByRole('button', { name: 'Queue Empty', includeHidden: true })).toHaveCount(1);
  });

  test('the whole player fits on low and high screens', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'The strip is only in the computer player');
    await open(page);
    for (const [width, height] of [[1280, 720], [1024, 768], [1366, 625], [1440, 900], [1920, 1080]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => page.evaluate(() => {
        const strip = document.querySelector('[data-testid="np-queue-strip"]')!.getBoundingClientRect();
        const play = document.querySelector('.mw-now-playing-panel [aria-label="Pause"]')!.getBoundingClientRect();
        return { below: Math.max(0, Math.round(strip.bottom - innerHeight)), gap: strip.top >= play.bottom };
      }), { message: `${width}x${height}` }).toEqual({ below: 0, gap: true });
    }
  });

  test('a phone keeps the button at the top', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Phones only');
    await setupMockE2ERoutes(page);
    await page.goto('/');
    await page.locator('[data-testid="mobile-mini-player"] button').first().click({ timeout: 15_000 });
    const panel = page.locator('.mw-now-playing-panel');
    await expect(panel).toHaveAttribute('data-sheet-state', 'open', { timeout: 15_000 });
    await expect(panel.getByRole('button', { name: 'Open Queue' })).toBeVisible();
    await expect(page.getByTestId('np-queue-strip')).toHaveCount(0);
  });
});

/**
 * Vipin, 27 Dec 2026: "it would be a very nice thing that we can actually add the widget in laptop too". The small
 * player gets a window of its own that stays over all other programs (Document Picture-in-Picture).
 */
test.describe('PR-49 the small player over all windows @phone-review', () => {
  test('it opens, plays and pauses, goes on while punkrose is hidden, and closes', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Computers only');
    // No mock routes here: with them Playwright holds the requests of the new window for ever, so it gets no styles.
    await page.goto('/');
    await expect(page.locator('.mw-now-playing-panel').getByRole('heading', { name: 'Karma Police' })).toBeVisible({ timeout: 15_000 });
    test.skip(!(await page.evaluate(() => 'documentPictureInPicture' in window)), 'This browser cannot float a window');
    const button = page.getByRole('button', { name: /^Widget/ });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 });

    const small = <T,>(read: string) => page.evaluate<T, string>((code) => new Function('doc', `return ${code}`)((window as unknown as { documentPictureInPicture: { window: Window } }).documentPictureInPicture.window.document), read);
    await expect.poll(() => small('doc.querySelector(".mw-widget-title")?.textContent'), { timeout: 10_000 }).toBe('Karma Police');
    // The styles are there at once.
    expect(await small('doc.defaultView.getComputedStyle(doc.querySelector(".mw-widget")).display')).toBe('grid');

    const panel = page.locator('.mw-now-playing-panel');
    await small('doc.querySelector(\'[aria-label="Pause"]\').click()');
    await expect(panel.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
    await small('doc.querySelector(\'[aria-label="Play"]\').click()');
    await expect(panel.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { get: () => true, configurable: true });
      Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const time = () => small<string>('doc.querySelector(".mw-widget-seek").textContent');
    const before = await time();
    await expect.poll(time, { message: 'the time goes on while the page of punkrose is hidden', timeout: 6_000 }).not.toBe(before);

    await small('doc.querySelector(\'[aria-label="Expand to full player"]\').click()');
    await expect(button).toHaveAttribute('aria-pressed', 'false');
  });
});
