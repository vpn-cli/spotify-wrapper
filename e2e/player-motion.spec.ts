import { test, expect, type Page } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';
import { sameElsewhere } from './helpers/devices';

/** What the player answers with: the size of its record, the star, the change of song and the queue rows. */

const isDesktop = (name: string) => name === 'desktop';
const isReduced = (name: string) => name === 'iphone-reduced';
const panel = (page: Page) => page.locator('.mw-now-playing-panel');

type Played = { id: string; from: string; to: string };

async function openPlayer(page: Page, desktop: boolean) {
  await setupMockE2ERoutes(page);
  // Every element.animate() of the app is written down, so a check does not depend on the speed of the PC.
  await page.addInitScript(() => {
    const played: { id: string; from: string; to: string }[] = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const steps = Array.isArray(frames) ? frames : [];
      const id = typeof options === 'object' ? (options.id ?? '') : '';
      played.push({ id, from: String(steps[0]?.transform ?? ''), to: String(steps.at(-1)?.transform ?? '') });
      return animate.call(this, frames, options);
    };
    Object.assign(window, { __played: played });
  });
  // The star needs the session, and so does the request for its state: wait for that request.
  const sessionReady = page.waitForRequest(/\/me\/library\/contains/, { timeout: 30_000 });
  await page.goto('/');
  await expect(page.getByText('Recently Played').first()).toBeVisible({ timeout: 15_000 });
  await sessionReady;
  await page.waitForTimeout(600);
  if (!desktop) {
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(panel(page)).toHaveAttribute('data-sheet-state', 'open', { timeout: 15_000 });
  }
}

const takePlayed = (page: Page, id: string) =>
  page.evaluate((wanted) => {
    const all = (window as unknown as { __played: Played[] }).__played;
    const found = all.filter((p) => p.id === wanted);
    all.length = 0;
    return found;
  }, id);

test.describe('Player motion', () => {
  test('phones: the record box is as wide as the controls bar, on short screens too', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    test.skip(isDesktop(testInfo.project.name), 'the docked panel has its own size');
    await openPlayer(page, false);
    for (const [width, height] of [[360, 640], [360, 705], [390, 664], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300);
      const { stage, deck, record, hidden } = await panel(page).evaluate((el) => {
        const box = (selector: string) => {
          const { width: w, height: h } = el.querySelector(selector)!.getBoundingClientRect();
          return { w: Math.round(w), h: Math.round(h) };
        };
        return {
          stage: box('.mw-np-stage'),
          deck: box('[data-testid="np-main-controls"]'),
          record: box('.mw-np-turntable'),
          hidden: el.scrollHeight - el.clientHeight,
        };
      });
      const where = `${width}x${height}`;
      expect(Math.abs(stage.w - deck.w), `${where}: box ${stage.w}, controls ${deck.w}`).toBeLessThanOrEqual(2);
      expect(Math.abs(record.w - record.h), `${where}: the record is round`).toBeLessThanOrEqual(1);
      expect(hidden, `${where}: the sheet does not scroll`).toBeLessThanOrEqual(1);
    }
  });

  test('the star fills before Spotify answers, and empties when Spotify refuses', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    await openPlayer(page, isDesktop(testInfo.project.name));
    let answer: (status: number) => void = () => {};
    const status = new Promise<number>((resolve) => {
      answer = resolve;
    });
    await page.route(/\/me\/library\?uris=/, async (route) => route.fulfill({ status: await status, json: {} }));

    const star = panel(page).getByRole('button', { name: /(Save to|Remove from) Liked Songs/ }).first();
    const before = (await star.getAttribute('aria-label')) ?? '';
    const after = before.startsWith('Save') ? 'Remove from Liked Songs' : 'Save to Liked Songs';
    await star.click();
    await expect(star).toHaveAttribute('aria-label', after);
    answer(403);
    await expect(star).toHaveAttribute('aria-label', before);
    await expect(page.getByRole('status').filter({ hasText: "Couldn't" })).toBeVisible();
  });

  // Vipin, 26 Dec 2026, on a phone in battery saver: "the snoopy never appeared even though i unliked and liked it again".
  test('a like brings Snoopy to the record at once, on a slow phone too', async ({ page }, testInfo) => {
    test.skip(isReduced(testInfo.project.name), 'he stays away under reduced motion');
    await openPlayer(page, isDesktop(testInfo.project.name));
    const star = panel(page).getByRole('button', { name: /(Save to|Remove from) Liked Songs/ }).first();
    if ((await star.getAttribute('aria-label'))?.startsWith('Remove')) await star.click();
    await expect(star).toHaveAttribute('aria-label', 'Save to Liked Songs');
    // No other sticker of an earlier tap.
    const snoopy = panel(page).locator('.vinyl-orbit-rotator img');
    await expect(snoopy).toHaveCount(0, { timeout: 6_000 });
    if (testInfo.project.name === 'pixel') {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    }
    await star.click();
    await expect(snoopy).toBeVisible({ timeout: 1_500 });
    expect(await snoopy.evaluate((img: HTMLImageElement) => img.naturalWidth), 'his picture is there').toBeGreaterThan(0);
  });

  test('a like that finds no network stays, and goes out again by itself', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    await page.clock.install();
    await openPlayer(page, isDesktop(testInfo.project.name));
    let calls = 0;
    await page.route(/\/me\/library\?uris=/, async (route) => {
      calls += 1;
      if (calls === 1) await route.abort('internetdisconnected');
      else await route.fulfill({ status: 200, json: {} });
    });
    const star = panel(page).getByRole('button', { name: /(Save to|Remove from) Liked Songs/ }).first();
    const before = (await star.getAttribute('aria-label')) ?? '';
    const after = before.startsWith('Save') ? 'Remove from Liked Songs' : 'Save to Liked Songs';
    await star.click();
    await expect(star).toHaveAttribute('aria-label', after);
    await expect.poll(() => calls).toBeGreaterThan(0);
    await expect.poll(async () => {
      await page.clock.runFor(500);
      return calls;
    }, { timeout: 8_000 }).toBe(2);
    await expect(star).toHaveAttribute('aria-label', after);
    await expect(page.getByRole('status').filter({ hasText: "Couldn't" })).toHaveCount(0);
  });

  test('a skip moves the old song out to the left', async ({ page }, testInfo) => {
    await openPlayer(page, isDesktop(testInfo.project.name));
    const title = panel(page).locator('.mw-np-song h3').first();
    const first = await title.textContent();
    await takePlayed(page, '');

    await panel(page).getByRole('button', { name: 'Next track' }).click();
    await expect(title).not.toHaveText(first ?? '');
    const out = await takePlayed(page, 'song-out');
    if (isReduced(testInfo.project.name)) {
      expect(out.filter((p) => p.to.includes('translate'))).toEqual([]);
    } else {
      expect(out.length).toBeGreaterThan(0);
      for (const { to } of out) expect(to).toContain('translateX(-');
    }
    // The old song does not stay on the page.
    await expect(panel(page).locator('.mw-np-song [data-ghost]')).toHaveCount(0);
  });

  test('a song that leaves the Queue slides out, and the others close the gap', async ({ page }, testInfo) => {
    await openPlayer(page, isDesktop(testInfo.project.name));
    if (isDesktop(testInfo.project.name)) {
      await page.getByTestId('np-queue-strip').getByRole('button', { name: /^Queue/ }).click();
    } else {
      await panel(page).getByRole('button', { name: 'Queue menu' }).click();
      await page.getByRole('menuitem', { name: 'Queue' }).click();
    }
    const sheet = page.getByRole('dialog', { name: /Queue/ });
    const remove = sheet.getByRole('button', { name: /^Remove .*from queue$/i });
    await expect(remove.first()).toBeVisible();
    await page.waitForTimeout(500);
    // A visit to the other tab first: the list comes back as a new one.
    await sheet.getByRole('button', { name: /^Recently Played/ }).click();
    await sheet.getByRole('button', { name: /^Up Next/ }).first().click();
    await expect(remove.first()).toBeVisible();
    const count = await remove.count();
    await takePlayed(page, '');

    await remove.first().click();
    await expect(remove).toHaveCount(count - 1);
    const rows = await takePlayed(page, 'row');
    if (isReduced(testInfo.project.name)) {
      expect(rows).toEqual([]);
    } else {
      expect(rows.some((r) => r.to === 'translateX(28px)'), 'the song slides out').toBe(true);
      expect(rows.some((r) => /^translateY\(\d/.test(r.from) && r.to === 'none'), 'the others move up').toBe(true);
    }
  });
});
