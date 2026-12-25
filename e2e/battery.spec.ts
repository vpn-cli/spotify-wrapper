import { test, expect, type Page } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';

/** What the app does while nobody can see a change: nothing. Each frame that it asks for costs battery. */

const isPhone = (name: string) => name !== 'desktop';
const panel = (page: Page) => page.locator('.mw-now-playing-panel');

/** How many frames the app asks for in one second. */
const framesInOneSecond = (page: Page) =>
  page.evaluate(async () => {
    const counter = window as unknown as { __frames: number };
    counter.__frames = 0;
    await new Promise((done) => setTimeout(done, 1000));
    return counter.__frames;
  });

async function openHome(page: Page) {
  await setupMockE2ERoutes(page);
  await page.addInitScript(() => {
    const ask = window.requestAnimationFrame.bind(window);
    Object.assign(window, { __frames: 0 });
    window.requestAnimationFrame = (callback) => {
      (window as unknown as { __frames: number }).__frames += 1;
      return ask(callback);
    };
  });
  await page.goto('/');
  await expect(page.getByText('Recently Played').first()).toBeVisible({ timeout: 15_000 });
}

async function openPlayer(page: Page) {
  await openHome(page);
  await page.locator('[data-testid="mobile-mini-player"] button').first().click();
  await expect(panel(page)).toHaveAttribute('data-sheet-state', 'open', { timeout: 15_000 });
}

/** The parts of Now Playing that move while a song plays. */
const movingParts = (page: Page) =>
  panel(page).evaluate((el) => {
    const spin = el.querySelector('.vinyl-spin')?.getAnimations().find((a) => (a as CSSAnimation).animationName === 'vinyl-spin');
    const button = el.querySelector('.kitty-play-pulse')?.getAnimations().find((a) => (a as CSSAnimation).animationName === 'kitty-play-breathe');
    return {
      record: spin?.playState ?? 'none',
      waves: el.querySelector<HTMLCanvasElement>('canvas.soundwave-tide')?.dataset.state,
      button: button?.playState ?? 'none',
    };
  });

test.describe('Battery', () => {
  test('phones: Home with a paused song asks for no frames, and the notes behind the page rest', async ({ page }, testInfo) => {
    test.skip(!isPhone(testInfo.project.name), 'phones');
    await openHome(page);
    await page.locator('[data-testid="mobile-mini-player"]').getByRole('button', { name: 'Pause' }).click();
    await expect(page.locator('.mw-ambient')).toHaveClass(/mw-ambient-covered/);
    await expect.poll(() => framesInOneSecond(page), { timeout: 15_000 }).toBe(0);
  });

  test('phones: a paused song on Now Playing asks for no frames', async ({ page }, testInfo) => {
    test.skip(!isPhone(testInfo.project.name), 'phones');
    await openPlayer(page);
    // The play button breathes while a song plays, so it is never stable for Playwright: force the tap.
    await panel(page).getByRole('button', { name: 'Pause', exact: true }).click({ force: true });
    await expect.poll(() => framesInOneSecond(page), { timeout: 15_000 }).toBe(0);
  });

  test('phones: the player rests under Lyrics, and turns again as soon as Lyrics starts to go', async ({ page }, testInfo) => {
    test.skip(!isPhone(testInfo.project.name) || testInfo.project.name === 'iphone-reduced', 'phones with motion');
    await openPlayer(page);
    await expect.poll(() => movingParts(page)).toEqual({ record: 'running', waves: 'running', button: 'running' });

    await panel(page).getByRole('button', { name: 'Toggle Lyrics' }).click();
    await expect.poll(() => movingParts(page), { timeout: 10_000 }).toEqual({ record: 'paused', waves: 'still', button: 'paused' });

    const lyrics = page.locator('[aria-label="Lyrics"]');
    await page.getByRole('button', { name: 'Close Lyrics' }).click();
    await expect.poll(() => movingParts(page)).toEqual({ record: 'running', waves: 'running', button: 'running' });
    // Full speed at once: nobody saw the record stop, so nobody sees it start.
    const speed = await panel(page).evaluate((el) => el.querySelector('.vinyl-spin')!.getAnimations()[0].playbackRate);
    expect(speed).toBe(1);
    await expect(lyrics).toHaveCount(0, { timeout: 5_000 });
  });
});
