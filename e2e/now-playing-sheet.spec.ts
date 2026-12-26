import { test, expect, type Page } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';
import { sameElsewhere } from './helpers/devices';

async function loadMobileApp(page: Page) {
  await setupMockE2ERoutes(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Karma Police').first()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(850);
}

async function performTouchDrag(
  page: Page,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  steps: number,
  stepDelayMs: number,
) {
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await page.mouse.move(startX + (endX - startX) * t, startY + (endY - startY) * t);
    if (stepDelayMs > 0) await page.waitForTimeout(stepDelayMs);
  }
  await page.mouse.up();
}

type CoverSample = { scale: number; centerY: number };

/** Records the flying cover's scale and vertical centre in every frame while it shows. */
async function startCoverSampler(page: Page) {
  await page.evaluate(() => {
    const samples: Array<{ scale: number; centerY: number }> = [];
    let running = true;
    const tick = () => {
      if (!running) return;
      const el = document.querySelector<HTMLElement>('[data-testid="cover-morph-clone"]');
      if (el) {
        const cs = getComputedStyle(el);
        if (cs.visibility === 'visible' && Number(cs.opacity) > 0 && cs.transform !== 'none') {
          // translate then scale about the centre: the box's centre moves only with the translation.
          const m = new DOMMatrixReadOnly(cs.transform);
          samples.push({ scale: m.a, centerY: m.f + el.offsetHeight / 2 });
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    (window as unknown as { coverSampler: unknown }).coverSampler = { samples, stop: () => { running = false; } };
  });
}

async function stopCoverSampler(page: Page): Promise<CoverSample[]> {
  return page.evaluate(() => {
    const sampler = (window as unknown as { coverSampler: { samples: CoverSample[]; stop: () => void } }).coverSampler;
    sampler.stop();
    return sampler.samples;
  });
}

const centerYOf = (box: { y: number; height: number }) => box.y + box.height / 2;

test.describe('Phase 3: Now Playing Sheet', () => {
  test('desktop: docked panel is unchanged and always visible', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop-only check');
    await loadMobileApp(page);

    const panel = page.locator('.mw-now-playing-panel');
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute('data-sheet-state', 'desktop');
    const style = await panel.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { position: cs.position, visibility: cs.visibility, opacity: cs.opacity, inert: el.hasAttribute('inert') };
    });
    expect(style.position).toBe('static');
    expect(style.visibility).toBe('visible');
    expect(style.opacity).toBe('1');
    expect(style.inert).toBe(false);
    await expect(page.locator('.mw-content-column')).not.toHaveAttribute('aria-hidden', 'true');
  });

  test('mobile: closed sheet is laid out but hidden/inert, opens with morph, and locks background', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only check');
    await loadMobileApp(page);

    const panel = page.locator('.mw-now-playing-panel');
    await expect(panel).toBeAttached();
    await expect(panel).toHaveAttribute('data-sheet-state', 'closed');
    await expect(panel).toHaveAttribute('inert', '');

    const closedMetrics = await panel.evaluate((el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { visibility: cs.visibility, opacity: cs.opacity, pointerEvents: cs.pointerEvents, width: r.width, height: r.height };
    });
    expect(closedMetrics.visibility).toBe('hidden');
    expect(closedMetrics.opacity).toBe('0');
    expect(closedMetrics.pointerEvents).toBe('none');
    expect(closedMetrics.width).toBeGreaterThan(300);
    expect(closedMetrics.height).toBeGreaterThan(600);

    // Scroll content column before opening to verify scroll preservation
    await page.locator('.mw-content-column').evaluate((el) => { el.scrollTop = 120; });

    // Tap mini-player to open
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(panel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });
    await expect(panel).not.toHaveAttribute('inert', '');
    await expect(page.locator('.mw-content-column')).toHaveAttribute('aria-hidden', 'true');

    // Clone should be hidden again once settled
    const cloneVis = await page.locator('[data-testid="cover-morph-clone"]').evaluate((el) => getComputedStyle(el).visibility);
    expect(cloneVis).toBe('hidden');

    // Minimize back to closed
    await panel.getByRole('button', { name: 'Minimize Now Playing' }).click();
    await expect(panel).toHaveAttribute('data-sheet-state', 'closed', { timeout: 5_000 });
    await expect(page.locator('.mw-content-column')).not.toHaveAttribute('aria-hidden', 'true');
    const savedScroll = await page.locator('.mw-content-column').evaluate((el) => el.scrollTop);
    expect(savedScroll).toBe(120);
  });

  test('mobile: slow drag released halfway springs back; upward drag clamps at 0; fast flick dismisses', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only check');
    await loadMobileApp(page);

    const panel = page.locator('.mw-now-playing-panel');
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(panel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });

    const viewport = page.viewportSize()!;
    const cx = viewport.width / 2;

    // Attempt upward drag from header area (inside viewport) -> must stay >= 0
    await page.mouse.move(100, 36);
    await page.mouse.down();
    await page.mouse.move(100, 4, { steps: 5 });
    const boxUp = await panel.boundingBox();
    expect(boxUp!.y).toBeGreaterThanOrEqual(-1);
    await page.mouse.up();
    await page.waitForTimeout(200);

    // Slow drag released ~14% down (< 25% threshold) -> must spring back
    await performTouchDrag(page, 100, 32, 100, 150, 12, 25);
    await page.waitForTimeout(800);
    await expect(panel).toHaveAttribute('data-sheet-state', 'open');
    const boxAfterSpring = await panel.boundingBox();
    expect(Math.abs(boxAfterSpring!.y)).toBeLessThan(2);

    // Fast flick down -> must dismiss
    await performTouchDrag(page, 100, 32, 100, 320, 12, 20);
    await expect(panel).toHaveAttribute('data-sheet-state', 'closed', { timeout: 5_000 });
  });

  test('PR-37 mobile: a text selection does not take over the sheet drag @phone-review', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only check');
    // With a mouse, a press on selected text starts a native drag-and-drop. The browser then sends
    // drag events, not pointer events, so the sheet drag never ended and the sheet stayed stuck
    // part-way down (CI run 50547472284, shard 3: an earlier drag had left a selection).
    await loadMobileApp(page);

    const panel = page.locator('.mw-now-playing-panel');
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    // Only a precondition here. In the first page of a new WebKit browser, the first open took
    // 3.5-4.5 s in Docker (paints of 1.7-3.1 s at 3x scale with no GPU), and over 5 s with a
    // second browser running (pre-push hook, 2 workers). This test runs first in the hook.
    await expect(panel).toHaveAttribute('data-sheet-state', 'open', { timeout: 15_000 });

    await page.evaluate(() => {
      const w = window as unknown as { nativeDrags: number };
      w.nativeDrags = 0;
      window.addEventListener('dragstart', () => w.nativeDrags++, { capture: true });
      getSelection()!.selectAllChildren(document.querySelector('.mw-now-playing-panel')!);
    });
    await performTouchDrag(page, 100, 32, 100, 320, 12, 20);
    const nativeDrags = await page.evaluate(() => (window as unknown as { nativeDrags: number }).nativeDrags);
    expect(nativeDrags, 'no native drag-and-drop starts from the sheet header').toBe(0);
    await expect(panel).toHaveAttribute('data-sheet-state', 'closed', { timeout: 5_000 });
  });

  test('mobile: a slow drag just past a quarter of the screen closes the sheet', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only check');
    // Motion starts the spring back to the top when the finger lifts, and calls the app's drag-end
    // handler one frame later. The app read the sheet's place then, when the spring had moved it up
    // again, so it could leave the sheet open after a long drag (PR-37, CI run 51358787038).
    await loadMobileApp(page);

    const panel = page.locator('.mw-now-playing-panel');
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(panel).toHaveAttribute('data-sheet-state', 'open', { timeout: 15_000 });

    const height = page.viewportSize()!.height;
    // The sheet follows the finger at 0.8 of its distance, and closes past a quarter of the screen.
    const distance = Math.ceil((height * 0.25) / 0.8) + 6;
    await page.mouse.move(100, 32);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(100, 32 + (distance * i) / 12);
    // The finger rests before it lifts, so the speed is 0 and only the distance can close the sheet.
    await page.waitForTimeout(300);
    expect((await panel.boundingBox())!.y, 'the sheet is past a quarter of the screen').toBeGreaterThan(height * 0.25);
    await page.mouse.up();
    await expect(panel).toHaveAttribute('data-sheet-state', 'closed', { timeout: 5_000 });
  });

  test('mobile: rapid double-tap and Minimize mid-open never leave clone or mini cover stuck', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only check');
    await loadMobileApp(page);

    const panel = page.locator('.mw-now-playing-panel');
    const openBtn = page.locator('[data-testid="mobile-mini-player"] button').first();

    // Tap twice quickly on the mini-player -> must stay open (second tap must not close it)
    const openBox = await openBtn.boundingBox();
    expect(openBox).not.toBeNull();
    await page.mouse.click(openBox!.x + openBox!.width / 2, openBox!.y + openBox!.height / 2);
    await page.waitForTimeout(40);
    await page.mouse.click(openBox!.x + openBox!.width / 2, openBox!.y + openBox!.height / 2);
    await expect(panel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });

    // Close, then re-open and tap Minimize mid-open (~100ms)
    await panel.getByRole('button', { name: 'Minimize Now Playing' }).click();
    await expect(panel).toHaveAttribute('data-sheet-state', 'closed', { timeout: 5_000 });

    await openBtn.click();
    await page.waitForTimeout(100);
    await panel.getByRole('button', { name: 'Minimize Now Playing' }).click({ force: true });
    await expect(panel).toHaveAttribute('data-sheet-state', 'closed', { timeout: 5_000 });

    const cloneVis = await page.locator('[data-testid="cover-morph-clone"]').evaluate((el) => getComputedStyle(el).visibility);
    expect(cloneVis).toBe('hidden');
    const miniCoverOpacity = await page
      .locator('[data-testid="mobile-mini-player"] img')
      .first()
      .evaluate((el) => getComputedStyle(el.parentElement!).opacity);
    expect(miniCoverOpacity).toBe('1');
  });

  // The flying cover starts with no speed. On the first open after a page load it went down, off the
  // screen and mirrored (scale -0.39) for about 150 ms, then came back up to the record: it was put at
  // its start with set(), and Motion read the jump from 0 as a speed of about 15,000 px/s (21 Dec 2026).
  // Frames are counted on pixel only: WebKit in Docker draws too few of them (e2e-webkit-docker-facts).
  test('mobile: the first open after a page load flies the cover straight from the mini player to the record', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'pixel', 'Frame samples need Chromium; the morph is phone-only');
    await loadMobileApp(page);

    const panel = page.locator('.mw-now-playing-panel');
    const miniCover = page.locator('[data-testid="mobile-mini-player"] button').first().locator(':scope > div').first();
    const miniBox = await miniCover.boundingBox();
    expect(miniBox).not.toBeNull();

    await startCoverSampler(page);
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(panel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });
    const samples = await stopCoverSampler(page);

    const cloneWidth = await page.locator('[data-testid="cover-morph-clone"]').evaluate((el) => (el as HTMLElement).offsetWidth);
    const startScale = miniBox!.width / cloneWidth;
    expect(samples.length, 'frames sampled during the flight').toBeGreaterThanOrEqual(5);
    const lowestScale = Math.min(...samples.map((s) => s.scale));
    const lowestPoint = Math.max(...samples.map((s) => s.centerY));
    expect(lowestScale, 'the cover never gets smaller than the mini cover (or mirrored)').toBeGreaterThanOrEqual(startScale - 0.03);
    expect(lowestPoint, 'the cover never goes below the mini cover').toBeLessThanOrEqual(centerYOf(miniBox!) + 4);
  });

  // The same set() was in the close. After a drag down, the record is lower than at the end of the
  // open, so the close started with a false speed down the screen and could fly past the mini player.
  // The flight ends on the mini cover (the last samples, during the fade), so no sample may be lower.
  test('mobile: after a drag down, the cover flies to the mini player and not past it', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'pixel', 'Frame samples need Chromium; the morph is phone-only');
    await loadMobileApp(page);

    const panel = page.locator('.mw-now-playing-panel');
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(panel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });

    await startCoverSampler(page);
    // A slow drag well past the 25% line closes the sheet.
    await performTouchDrag(page, 100, 32, 100, 480, 12, 25);
    await expect(panel).toHaveAttribute('data-sheet-state', 'closed', { timeout: 5_000 });
    const samples = await stopCoverSampler(page);

    expect(samples.length, 'frames sampled during the flight').toBeGreaterThanOrEqual(5);
    const endY = samples[samples.length - 1].centerY;
    const lowestPoint = Math.max(...samples.map((s) => s.centerY));
    expect(lowestPoint, 'the cover never goes below where it lands').toBeLessThanOrEqual(endY + 4);
  });

  // Vipin, 25 Dec 2026: "in the now playing full view mode, there should be a functionality so that we can
  // actually swipe down in order to close and make sure to go into the small mini player."
  test('mobile: a swipe down that starts on the record closes the player, and the record gets no tap', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only check');
    await loadMobileApp(page);

    const panel = page.locator('.mw-now-playing-panel');
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(panel).toHaveAttribute('data-sheet-state', 'open', { timeout: 15_000 });
    const record = panel.getByRole('button', { name: /record/i }).first();
    const box = (await record.boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    const { width, height } = page.viewportSize()!;

    // To the side: the player stays where it is. (With a mouse this is a click for the browser, with a finger not.)
    await performTouchDrag(page, x, y, x + width * 0.3, y + 12, 8, 15);
    expect(Math.abs((await panel.boundingBox())!.y)).toBeLessThan(2);
    const name = await record.getAttribute('aria-label');
    // A short pull: the player springs back, and the record did not take it for a tap.
    await performTouchDrag(page, x, y, x, y + height * 0.14, 12, 25);
    await expect.poll(async () => Math.abs((await panel.boundingBox())!.y)).toBeLessThan(2);
    await expect(panel).toHaveAttribute('data-sheet-state', 'open');
    await expect(record).toHaveAttribute('aria-label', name!);
    // A real swipe.
    await performTouchDrag(page, x, y, x, y + height * 0.4, 12, 20);
    await expect(panel).toHaveAttribute('data-sheet-state', 'closed', { timeout: 5_000 });
    await expect(page.locator('html')).not.toHaveAttribute('data-sheet-moving');
  });

  test('mobile: a real finger swipe down closes the player also on a screen where it scrolls', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'pixel', 'Real touch events need the Chromium protocol');
    // The record gets smaller down to about 500px. Under that the player is higher than the screen.
    await page.setViewportSize({ width: 360, height: 440 });
    await loadMobileApp(page);
    const panel = page.locator('.mw-now-playing-panel');
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(panel).toHaveAttribute('data-sheet-state', 'open', { timeout: 15_000 });
    const lost = await panel.evaluate((el) => el.scrollHeight - el.clientHeight);
    expect(lost, 'the player is higher than this screen').toBeGreaterThan(20);

    const cdp = await page.context().newCDPSession(page);
    const swipe = async (from: number, to: number) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: from }] });
      for (let i = 1; i <= 12; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 180, y: from + ((to - from) * i) / 12 }] });
        await page.waitForTimeout(16);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    // Up: the player scrolls, as before. Down again from there: it scrolls back and stays open.
    await swipe(200, 80);
    await expect.poll(() => panel.evaluate((el) => el.scrollTop)).toBeGreaterThan(10);
    await swipe(150, 350);
    await expect.poll(() => panel.evaluate((el) => el.scrollTop)).toBe(0);
    await expect(panel).toHaveAttribute('data-sheet-state', 'open');
    // From its top, the same move closes it.
    await swipe(150, 370);
    await expect(panel).toHaveAttribute('data-sheet-state', 'closed', { timeout: 5_000 });
  });

  test('mobile: scrubbing ProgressBar and scrolling queue do not move the sheet', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only check');
    await loadMobileApp(page);

    const panel = page.locator('.mw-now-playing-panel');
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(panel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });

    // Scrub ProgressBar horizontally
    const slider = panel.getByRole('slider', { name: 'Playback progress' });
    const sliderBox = await slider.boundingBox();
    expect(sliderBox).not.toBeNull();
    await performTouchDrag(
      page,
      sliderBox!.x + 20,
      sliderBox!.y + sliderBox!.height / 2,
      sliderBox!.x + sliderBox!.width * 0.7,
      sliderBox!.y + sliderBox!.height / 2 + 40,
      6,
      15,
    );
    const boxAfterScrub = await panel.boundingBox();
    expect(Math.abs(boxAfterScrub!.y)).toBeLessThan(2);

    // On phones the queue opens as its own sheet over Now Playing (PR-11). Drag inside its list -> Now Playing must not move
    await panel.getByRole('button', { name: /Open Queue/i }).click();
    const queueList = page.getByRole('dialog', { name: /Queue/i }).locator('.overflow-y-auto').first();
    await expect(queueList).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(450);
    const queueBox = await queueList.boundingBox();
    expect(queueBox).not.toBeNull();
    await performTouchDrag(
      page,
      queueBox!.x + queueBox!.width / 2,
      queueBox!.y + 20,
      queueBox!.x + queueBox!.width / 2,
      queueBox!.y + 220,
      8,
      15,
    );
    const boxAfterQueue = await panel.boundingBox();
    expect(Math.abs(boxAfterQueue!.y)).toBeLessThan(2);
    await expect(panel).toHaveAttribute('data-sheet-state', 'open');
  });

  test('mobile: resizing across lg while sheet is open switches cleanly to desktop and back', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'pixel', 'Single mobile-to-desktop resize check');
    await loadMobileApp(page);

    const panel = page.locator('.mw-now-playing-panel');
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(panel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });

    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(panel).toHaveAttribute('data-sheet-state', 'desktop', { timeout: 5_000 });
    await expect(page.locator('.mw-content-column')).not.toHaveAttribute('aria-hidden', 'true');

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(panel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });
    await expect(page.locator('.mw-content-column')).toHaveAttribute('aria-hidden', 'true');
  });

  test('mobile: track change while closed skips sleeve transition and shows new track on open', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced');
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only check');
    await loadMobileApp(page);

    const panel = page.locator('.mw-now-playing-panel');
    await expect(panel).toHaveAttribute('data-sheet-state', 'closed');

    // Click another track on Home while Now Playing sheet is closed
    await page.locator('.mw-content-column').getByText('No Surprises').first().click();
    await expect(page.locator('[data-testid="mobile-mini-player"]')).toContainText('No Surprises', { timeout: 5_000 });
    // Sleeve transition must NOT have started while closed
    expect(await panel.locator('.vinyl-slide-into-sleeve').count()).toBe(0);

    // Now open sheet -> displays updated track cleanly
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(panel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });
    await expect(panel).toContainText('No Surprises');
  });
});
