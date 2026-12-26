import { test, expect, type Page } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';
import { sameElsewhere } from './helpers/devices';

/** The song menu, the sleep timer, the keys of a computer, Memories search and a playlist from the queue. */

const isDesktop = (name: string) => name === 'desktop';
const panel = (page: Page) => page.locator('.mw-now-playing-panel');
const message = (page: Page) => page.getByRole('status');

async function openApp(page: Page, prepare?: () => Promise<unknown>) {
  await setupMockE2ERoutes(page);
  await prepare?.();
  await page.goto('/');
  await expect(page.getByText('Recently Played').first()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(600);
}

async function openTrackMenu(page: Page, desktop: boolean) {
  if (!desktop && (await panel(page).getAttribute('data-sheet-state')) !== 'open') {
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(panel(page)).toHaveAttribute('data-sheet-state', 'open', { timeout: 15_000 });
  }
  await panel(page).getByRole('button', { name: 'Track options' }).click();
  return page.getByRole('menu', { name: 'Track options' });
}

test.describe('Song tools', () => {
  test('song menu on phones: like with Undo, and Go to Artist', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    test.skip(isDesktop(testInfo.project.name), 'a long press is for phones');
    const saves: string[] = [];
    await openApp(page, () =>
      page.route(/\/me\/library\?uris=/, (route) => {
        saves.push(route.request().method());
        return route.fulfill({ status: 200, json: {} });
      })
    );
    const row = page.locator('[data-testid="mobile-list-row"]').nth(1);
    const openSheet = async () => {
      await row.locator('.mw-row-main').focus();
      await page.keyboard.press('Shift+F10');
      const sheet = page.getByRole('dialog');
      await expect(sheet.getByRole('button', { name: 'Share' })).toBeVisible();
      return sheet;
    };

    await (await openSheet()).getByRole('button', { name: /^(Save to|Remove from) Liked Songs$/ }).click();
    await expect(message(page)).toContainText(/Liked Songs/);
    await message(page).getByRole('button', { name: 'Undo' }).click();
    await expect.poll(() => [...saves].sort()).toEqual(['DELETE', 'PUT']);

    await (await openSheet()).getByRole('button', { name: 'Go to Artist' }).click();
    await expect(page.getByRole('heading', { name: 'Radiohead' }).first()).toBeVisible({ timeout: 10_000 });
  });

  test('the menu of Now Playing stays on the screen', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    const desktop = isDesktop(testInfo.project.name);
    await page.setViewportSize(desktop ? { width: 1024, height: 768 } : { width: 360, height: 740 });
    await openApp(page);
    const menu = await openTrackMenu(page, desktop);
    await expect(menu.getByRole('menuitem', { name: 'Open in Spotify' })).toBeVisible();
    await page.waitForTimeout(400);
    const box = (await menu.boundingBox())!;
    const { width, height } = page.viewportSize()!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  });

  test('sleep timer: at the end of the song the music stops, and no other song starts', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    await openApp(page);
    const menu = await openTrackMenu(page, isDesktop(testInfo.project.name));
    await menu.getByRole('menuitem', { name: 'Sleep timer' }).click();
    await page.getByRole('dialog', { name: 'Sleep timer' }).getByRole('button', { name: 'At the end of this song' }).click();
    await expect(message(page)).toContainText('Music stops after this song');
    await expect(page.getByRole('dialog', { name: 'Sleep timer' })).toBeHidden();

    // End goes to one second before the end.
    await panel(page).getByRole('slider', { name: 'Playback progress' }).press('End');
    await expect(message(page)).toContainText('Sleep timer paused the music', { timeout: 5_000 });
    await expect(panel(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible();
    await page.waitForTimeout(3_000);
    await expect(panel(page).locator('h3').first()).toHaveText('Karma Police');
    await expect(panel(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  });

  test('keys of a computer: Space, arrows and Ctrl+K, and the song in the tab title', async ({ page }, testInfo) => {
    test.skip(!isDesktop(testInfo.project.name), 'phones have no keyboard');
    await openApp(page);
    await expect(page).toHaveTitle('Karma Police by Radiohead');
    await page.keyboard.press('Space');
    await expect(page).toHaveTitle(/punkrose\.fm/);

    const progress = panel(page).getByRole('slider', { name: 'Playback progress' });
    await page.keyboard.press('ArrowRight');
    const before = Number(await progress.getAttribute('aria-valuenow'));
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => Number(await progress.getAttribute('aria-valuenow')) - before).toBeGreaterThan(4_000);
    await expect(progress).toHaveAttribute('aria-valuetext', /^\d:\d\d of 4:21$/);

    // Typed text stays text.
    await page.keyboard.press('Control+k');
    const search = page.getByRole('textbox', { name: 'Search songs, artists, playlists' });
    await expect(search).toBeFocused();
    await page.keyboard.type('a b');
    await expect(search).toHaveValue('a b');
    await expect(page).toHaveTitle(/punkrose\.fm/);
  });

  test('Memories: search, sort, and this day in an earlier year', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    const notes = ['Road trip', 'First dance', 'Late study night', 'Rain on the balcony', 'Sunday pancakes', 'Birthday morning'];
    const now = new Date();
    const memories = notes.map((note, i) => {
      const createdAt = (i === 2 ? new Date(now.getFullYear() - 1, now.getMonth(), now.getDate(), 12) : new Date(2020, i, 10, 12)).toISOString();
      return { id: `m${i}`, spotifyUri: `spotify:track:track_mock_${i + 1}`, entityType: 'track', note, createdAt, updatedAt: createdAt };
    });
    await setupMockE2ERoutes(page);
    await page.route('**/api/memories', (route) =>
      route.request().method() === 'GET' ? route.fulfill({ json: memories }) : route.fallback()
    );
    await page.goto('/?screen=memories');
    const cards = page.getByText(/^“.+”$/);
    await expect(cards).toHaveCount(6, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'On this day, a year ago' })).toBeVisible();
    await expect(cards.first()).toHaveText('“Late study night”');

    await page.getByRole('radio', { name: 'Oldest' }).click();
    await expect(cards.nth(1)).toHaveText('“Road trip”');

    const search = page.getByRole('textbox', { name: 'Search your memories' });
    await search.fill('balcony RAIN');
    await expect(cards).toHaveText(['“Rain on the balcony”']);
    await search.fill('nothing like this');
    await expect(page.getByText('No memory matches')).toBeVisible();
  });

  test('a new playlist takes the songs of the queue', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    const desktop = isDesktop(testInfo.project.name);
    const added: string[][] = [];
    await openApp(page, async () => {
      await page.route(/\/proxy\/me\/playlists$/, (route) =>
        route.request().method() === 'POST' ? route.fulfill({ status: 201, json: { id: 'new' } }) : route.fallback()
      );
      await page.route(/\/playlists\/new\/items/, (route) => {
        added.push(route.request().postDataJSON().uris);
        return route.fulfill({ status: 201, json: {} });
      });
    });
    const row = desktop ? page.locator('.mw-panel-rows button').nth(1) : page.locator('[data-testid="mobile-list-row"] .mw-row-main').nth(1);
    await row.click();
    await expect(panel(page).locator('h3').first()).toHaveText('No Surprises');
    if (!desktop) await page.getByRole('button', { name: 'More' }).last().click();
    await page.getByRole('button', { name: /new playlist|create playlist/i }).first().click();
    const dialog = page.getByRole('dialog', { name: 'CREATE PLAYLIST' });
    await expect(dialog).toBeVisible();
    // The app ignores a tap in the first 500 ms after a dialog opens (its guard against a double tap).
    await page.waitForTimeout(600);
    await dialog.getByLabel('Name').fill('Evening');
    await dialog.getByRole('switch', { name: /^Add the \d+ songs in the queue$/ }).check();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });
    expect(added).toHaveLength(1);
    expect(added[0].length).toBeGreaterThan(1);
    expect(added[0].every((uri) => uri.startsWith('spotify:track:'))).toBe(true);
  });
});
