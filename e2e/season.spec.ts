import { expect, test, type Page } from '@playwright/test';
import { assertNoHorizontalOverflow, assertZeroSeriousCriticalAxe, waitForHydration } from './helpers/layout';
import { setupMockE2ERoutes } from './helpers/mockRoutes';
import { sameElsewhere } from './helpers/devices';

// The holiday looks (Vipin, 24 Dec 2026). The test server runs with NEXT_PUBLIC_SEASON=off; `?season=` shows a look.
async function open(page: Page, season: string) {
  await setupMockE2ERoutes(page);
  await page.goto(`/?season=${season}`, { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  await expect(page.getByText('Karma Police').first()).toBeVisible({ timeout: 15_000 });
}

test.describe('Holiday looks', () => {
  test('Christmas: the scene is on Home, and the snow lets every tap through', async ({ page }, testInfo) => {
    await open(page, 'christmas');
    const card = page.getByTestId('season-card');
    await expect(card.getByRole('heading', { name: 'Merry Christmas' })).toBeVisible();
    await expect(card.getByText('New Year in 7 days')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Christmas');

    const button = card.getByRole('button', { name: 'Let it snow' });
    const box = (await button.boundingBox())!;
    expect(box.height, 'the button is large enough for a finger').toBeGreaterThanOrEqual(44);
    const title = (await card.getByRole('heading').boundingBox())!;
    expect(title.x + title.width, 'the title does not touch the button').toBeLessThanOrEqual(box.x);

    const isReduced = testInfo.project.name === 'iphone-reduced';
    await expect(page.getByTestId('season-snow')).toHaveCount(isReduced ? 0 : 1);
    await button.click();
    if (testInfo.project.name !== 'desktop') {
      await page.getByRole('navigation', { name: 'Mobile Navigation' }).getByRole('button', { name: 'Playlists' }).click();
      await expect(page.getByRole('heading', { name: 'Your playlists' })).toBeVisible();
    }
  });

  test('New Year’s Eve: the clock counts down, and the page passes the accessibility check', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    // The accessibility check waits until the page is still; without this it would wait for the snow to end.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 'eve');
    const clock = page.getByTestId('season-card').getByRole('timer');
    await expect(clock).toContainText('05');
    const before = await clock.textContent();
    await expect.poll(() => clock.textContent(), { timeout: 4_000 }).not.toBe(before);
    await assertNoHorizontalOverflow(page, 'New Year’s Eve');
    await assertZeroSeriousCriticalAxe(page, 'New Year’s Eve');
  });

  test('Midnight: the last seconds, then the fireworks; a tap does not close them the first time', async ({ page }) => {
    await page.clock.install();
    await open(page, 'midnight');
    const show = page.getByTestId('midnight-show');
    const secondsUntil = (shown: () => Promise<boolean>) =>
      expect.poll(async () => {
        if (await shown()) return true;
        await page.clock.runFor(1_000);
        return shown();
      }, { timeout: 15_000, intervals: [50] }).toBe(true);
    await secondsUntil(() => show.isVisible());
    await secondsUntil(() => show.getByText('Happy New Year').isVisible());
    await assertNoHorizontalOverflow(page, 'midnight');
    // A touch by accident must not cost the moment (Vipin, 29 Dec 2026). Escape still closes.
    const size = page.viewportSize()!;
    await page.mouse.click(size.width / 2, size.height / 2);
    await expect(show.getByText('Happy New Year')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(show).toBeHidden();
    // Nobody gets a name here: the card is there, without the button for the fireworks.
    await expect(page.getByTestId('season-card').getByRole('heading', { name: 'Happy New Year' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fireworks' })).toHaveCount(0);
  });

  test('New Year: tinsel hangs under the header on every page, and no title lies under it', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 'newyear');
    // The fireworks of the first opening come a moment after the app.
    await expect(page.getByTestId('midnight-show')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('midnight-show')).toBeHidden();
    const tinsel = page.getByTestId('tinsel');
    await expect(tinsel).toBeAttached();
    const ornaments = tinsel.locator('.mw-tinsel-drop');
    expect(await ornaments.count(), 'stars and baubles hang on Home').toBeGreaterThan(2);
    await assertNoHorizontalOverflow(page, 'the New Year look');
    await assertZeroSeriousCriticalAxe(page, 'the New Year look');
    if (testInfo.project.name === 'desktop') return;

    await expect(page.getByTestId('party-hat')).toBeVisible();
    await page.getByRole('navigation', { name: 'Mobile Navigation' }).getByRole('button', { name: 'Playlists' }).click();
    const title = page.getByRole('heading', { name: 'Your playlists' });
    await expect(title).toBeVisible();
    await expect(ornaments).toHaveCount(0);
    const string = (await tinsel.locator('.mw-tinsel-string').boundingBox())!;
    // The garland hangs 13 px down, and its needles stand out by 8 px.
    expect((await title.boundingBox())!.y, 'the title begins under the garland').toBeGreaterThanOrEqual(string.y + 20);
  });

  test('On the other days nothing of it is there', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced', 'desktop');
    await open(page, 'off');
    await expect(page.getByTestId('season-card')).toHaveCount(0);
    await expect(page.getByTestId('tinsel')).toHaveCount(0);
    await expect(page.getByTestId('party-hat')).toHaveCount(0);
    await expect(page.getByTestId('season-snow')).toHaveCount(0);
  });
});

// The greeting for a friend in another country (Vipin, 29 Dec 2026). The server answers with a made-up name here.
const friendIs = (page: Page, friend: object) => page.route('**/api/new-year*', (route) => route.fulfill({ json: { friend } }));

test.describe('New Year for a friend in Japan, on this phone in India', () => {
  test.use({ timezoneId: 'Asia/Kolkata' });

  test('the small card stands over the countdown', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await friendIs(page, { name: 'Mika', place: 'Japan', zone: 'Asia/Tokyo' });
    await open(page, 'friend');
    const card = page.getByTestId('friend-card');
    await expect(card.getByRole('heading', { name: 'Happy New Year Mika!' })).toBeVisible();
    await expect(card.getByText('in Japan now')).toBeVisible();
    const small = (await card.boundingBox())!;
    const countdown = (await page.getByTestId('season-card').boundingBox())!;
    expect(small.y + small.height, 'the card does not touch the countdown').toBeLessThan(countdown.y);
    await expect(page.getByTestId('season-card').getByRole('timer')).toContainText('03hours');
    await assertNoHorizontalOverflow(page, 'the card for a friend');
    await assertZeroSeriousCriticalAxe(page, 'the card for a friend');
  });

  test('in January this phone shows the same as the phone of the friend: the show, the card and its button', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    await friendIs(page, { name: 'Mika', place: 'Japan', zone: 'Asia/Tokyo' });
    await open(page, 'newyear');
    const show = page.getByTestId('midnight-show');
    const surprise = show.getByRole('button', { name: 'Tap for your surprise' });
    await expect(show.getByText('Mika!')).toBeVisible();
    await expect(surprise).toBeEnabled({ timeout: 10_000 });
    await page.keyboard.press('Escape');
    await expect(show).toBeHidden();
    const card = page.getByTestId('season-card');
    await expect(card.getByRole('heading', { name: 'Happy New Year Mika!' })).toBeVisible();
    await expect(card.locator('img[src*="/stickers/friend/"]')).toBeVisible();
    // The button brings the show again. That one closes with a tap beside the surprise.
    await card.getByRole('button', { name: 'Fireworks' }).click();
    await expect(surprise).toBeEnabled({ timeout: 10_000 });
    await page.mouse.click(8, 8);
    await expect(show).toBeHidden();
  });
});

test.describe('New Year on the phone of the friend in Japan', () => {
  test.use({ timezoneId: 'Asia/Tokyo' });

  test('the fireworks and Home say the name', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    await friendIs(page, { name: 'Mika' });
    await open(page, 'newyear');
    const show = page.getByTestId('midnight-show');
    await expect(show.getByText('Mika!')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'the name in the fireworks');
    const size = page.viewportSize()!;
    if (testInfo.project.name !== 'desktop') {
      await page.setViewportSize({ width: size.height, height: size.width });
      const words = (await show.getByRole('status').boundingBox())!;
      expect(words.y, 'on its side: the first word is on the screen').toBeGreaterThanOrEqual(0);
      expect(words.y + words.height, 'on its side: the friends are on the screen').toBeLessThanOrEqual(size.width);
      // Her button is on the screen too, on its side. Its place is kept before it shows.
      const go = (await show.locator('.mw-midnight-go').boundingBox())!;
      expect(go.y + go.height, 'on its side: her button is on the screen').toBeLessThanOrEqual(size.width);
      await page.setViewportSize(size);
    }
    // Her show waits for her tap on the button, and a tap beside it does nothing. Escape closes it.
    // The button comes 2.2 s after the fireworks begin, and after 6 s at the latest when Spotify's player is
    // not there yet (GO_LATEST_MS). So this wait is longer than the usual 5 s.
    await expect(show.getByRole('button', { name: 'Tap for your surprise' })).toBeEnabled({ timeout: 10_000 });
    await page.mouse.click(8, 8);
    await expect(show.getByText('Mika!')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(show).toBeHidden();
    await expect(page.getByTestId('season-card').getByRole('heading', { name: 'Happy New Year Mika!' })).toBeVisible();
  });
});
