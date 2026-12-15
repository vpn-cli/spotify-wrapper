import { test, expect, type Page } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';

async function loadMobileApp(page: Page) {
  await setupMockE2ERoutes(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Karma Police').first()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(850);
}

test.describe('Phase 4: Sheets, Overlays & Focus', () => {
  test('More drawer: open/close via Escape, backdrop tap, close button, swipe, and New Playlist hand-off', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only sheet check');
    await loadMobileApp(page);

    const moreBtn = page.getByRole('button', { name: 'More' });
    await moreBtn.click();

    const moreDialog = page.getByRole('dialog', { name: 'Explore & Library' });
    await expect(moreDialog).toBeVisible();
    await expect(page.locator('.mw-content-column')).toHaveAttribute('aria-hidden', 'true');

    // Accessibility: background shell is hidden from screen readers; body snapshot contains only the dialog
    const a11ySnapshot = await page.locator('body').ariaSnapshot();
    expect(a11ySnapshot).toContain('dialog "Explore & Library"');
    expect(a11ySnapshot).not.toContain('Karma Police');
    expect(a11ySnapshot).not.toContain('button "More"');

    // Focus trap: focus enters dialog, stays inside on Tab (and never lands on background elements;
    // WebKit skips <button> on plain Tab so it either stays in dialog or falls back to body without leaving to background inputs).
    await expect.poll(async () => {
      return await page.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]');
        return dialog ? {
          inDialog: dialog.contains(document.activeElement),
          activeTag: document.activeElement?.tagName,
          activeClass: (document.activeElement as HTMLElement | null)?.className?.slice(0, 40),
        } : null;
      });
    }, { timeout: 3_000 }).toMatchObject({ inDialog: true });

    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    const focusAfterTab = await page.evaluate(() => {
      const active = document.activeElement;
      const dialog = document.querySelector('[role="dialog"]');
      const inDialog = Boolean(active && dialog && dialog.contains(active));
      const isBody = active === document.body || active === null;
      return { inDialog, isBody };
    });
    if (testInfo.project.name.startsWith('iphone')) {
      expect(focusAfterTab.inDialog || focusAfterTab.isBody).toBe(true);
    } else {
      expect(focusAfterTab.inDialog).toBe(true);
    }

    // Background scroll & viewport position stay locked while sheet is open
    const scrollStateBefore = await page.evaluate(() => ({
      winY: window.scrollY,
      docOverflow: document.documentElement.scrollHeight > document.documentElement.clientHeight,
      colTop: document.querySelector('.mw-content-column')?.scrollTop ?? 0,
    }));
    expect(scrollStateBefore.docOverflow).toBe(false);
    // Touch/pointer drag inside the sheet's viewport backdrop must not scroll background or document
    await page.mouse.move(195, 160);
    await page.mouse.down();
    await page.mouse.move(195, 60, { steps: 6 });
    await page.mouse.up();
    if (!testInfo.project.name.startsWith('iphone')) {
      await page.mouse.wheel(0, 300);
    }
    const scrollStateAfter = await page.evaluate(() => ({
      winY: window.scrollY,
      colTop: document.querySelector('.mw-content-column')?.scrollTop ?? 0,
    }));
    expect(scrollStateAfter).toEqual({
      winY: scrollStateBefore.winY,
      colTop: scrollStateBefore.colTop,
    });
    // Re-open if the backdrop pointerup happened to close, before verifying Escape focus return
    if (!(await moreDialog.isVisible())) {
      await moreBtn.click();
      await expect(moreDialog).toBeVisible();
    }

    // Close via Escape -> returns focus to More button
    await page.keyboard.press('Escape');
    await expect(moreDialog).toBeHidden({ timeout: 5_000 });
    await expect(page.locator('.mw-content-column')).not.toHaveAttribute('aria-hidden', 'true');
    await expect(moreBtn).toBeFocused();

    // Reopen and close via backdrop tap
    await moreBtn.click();
    await expect(moreDialog).toBeVisible();
    await page.mouse.click(20, 40);
    await expect(moreDialog).toBeHidden({ timeout: 5_000 });

    // Reopen and close via Close button
    await moreBtn.click();
    await expect(moreDialog).toBeVisible();
    await moreDialog.getByRole('button', { name: 'Close menu' }).click();
    await expect(moreDialog).toBeHidden({ timeout: 5_000 });

    // Reopen and swipe down to dismiss
    await moreBtn.click();
    await expect(moreDialog).toBeVisible();
    await page.waitForTimeout(450);
    const box = await moreDialog.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + 24);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + 340, { steps: 10 });
    await page.mouse.up();
    await expect(moreDialog).toBeHidden({ timeout: 5_000 });

    // Hand-off: More -> New Playlist -> CreatePlaylistModal
    await moreBtn.click();
    await expect(moreDialog).toBeVisible();
    await moreDialog.getByRole('button', { name: /New Playlist/i }).click();
    const createDialog = page.getByRole('dialog', { name: 'CREATE PLAYLIST' });
    await expect(createDialog).toBeVisible({ timeout: 5_000 });
    await expect(moreDialog).toBeHidden({ timeout: 5_000 });
    await expect(page.locator('.mw-content-column')).toHaveAttribute('aria-hidden', 'true');

    await page.keyboard.press('Escape');
    await expect(createDialog).toBeHidden({ timeout: 5_000 });
    await expect(page.locator('.mw-content-column')).not.toHaveAttribute('aria-hidden', 'true');
  });

  test('Stacking: Now Playing -> TrackActionsMenu -> AddToPlaylist (1 Escape = 1 layer) and QueueModal -> nested AddToPlaylist', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only sheet check');
    await loadMobileApp(page);

    // Open Now Playing
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    const npPanel = page.locator('.mw-now-playing-panel');
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });

    // Open TrackActionsMenu inside Now Playing -> Add to playlist
    const menuTrigger = npPanel.getByRole('button', { name: 'Track options' });
    await menuTrigger.click();
    await page.getByRole('menuitem', { name: 'Add to playlist' }).click();

    const addDialog = page.getByRole('dialog', { name: 'ADD TO PLAYLIST' });
    await expect(addDialog).toBeVisible();

    // Switch to CreatePlaylistForm inside same sheet, then Cancel back
    await addDialog.getByRole('button', { name: /Create New Playlist/i }).click();
    await expect(page.getByRole('dialog', { name: 'CREATE PLAYLIST' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(addDialog).toBeVisible();

    // One Escape closes ONLY AddToPlaylist, keeping Now Playing open
    await page.keyboard.press('Escape');
    await expect(addDialog).toBeHidden({ timeout: 5_000 });
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'open');

    // Open QueueModal from Now Playing
    await npPanel.getByRole('button', { name: 'Open Queue' }).click();
    const queueDialog = page.getByRole('dialog', { name: /Playback Queue/i });
    await expect(queueDialog).toBeVisible();

    // Switch to Recently Played and trigger nested AddToPlaylist
    await queueDialog.getByRole('button', { name: /Recently Played/i }).click();
    await queueDialog.getByRole('button', { name: /Add .* to playlist/i }).first().click();

    const nestedAdd = page.getByRole('dialog', { name: 'ADD TO PLAYLIST' });
    await expect(nestedAdd).toBeVisible();
    // Base UI sets aria-hidden/inert + data-nested-drawer-open on parent QueueModal while nested sheet is open
    await expect(page.locator('[data-nested-drawer-open]')).toHaveCount(1);

    // One Escape closes ONLY nested AddToPlaylist, leaving QueueModal open
    await page.keyboard.press('Escape');
    await expect(nestedAdd).toBeHidden({ timeout: 5_000 });
    await expect(page.locator('[data-nested-drawer-open]')).toHaveCount(0);
    await expect(queueDialog).toBeVisible();

    // Next Escape closes QueueModal, leaving Now Playing open
    await page.keyboard.press('Escape');
    await expect(queueDialog).toBeHidden({ timeout: 5_000 });
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'open');
  });

  test('Stacking: Now Playing -> Lyrics -> AddLyricsModal (1 Escape = 1 layer) & MemoryEditor dismissal', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only sheet check');
    await setupMockE2ERoutes(page);
    await page.route('**/api/lyrics*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'not_found', synced: null, plain: null, instrumental: false, notFound: true }),
      });
    });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Karma Police').first()).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(850);

    // Open Now Playing
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    const npPanel = page.locator('.mw-now-playing-panel');
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });

    // Open MemoryEditor via TrackActionsMenu
    await npPanel.getByRole('button', { name: 'Track options' }).click();
    await page.getByRole('menuitem', { name: 'Add memory' }).click();
    const memoryDialog = page.getByRole('dialog', { name: /ADD MEMORY|EDIT MEMORY/i });
    await expect(memoryDialog).toBeVisible();

    // MemoryEditor closes on Escape without closing Now Playing
    await page.keyboard.press('Escape');
    await expect(memoryDialog).toBeHidden({ timeout: 5_000 });
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'open');

    // Open LyricsView with uncached/not-found lyrics & edit mode enabled -> AddLyricsModal
    await page.evaluate(() => window.localStorage.setItem('arh_edit_mode', 'true'));
    await npPanel.getByRole('button', { name: 'Toggle Lyrics' }).click();
    await expect(page.locator('.lyrics-container')).toBeVisible();

    const editBtn = page.getByRole('button', { name: /EDIT MODE/i });
    const editText = await editBtn.textContent();
    if (!editText?.includes('ON')) {
      await editBtn.click();
    }

    await page.getByRole('button', { name: '+ ADD LYRICS' }).click();
    const addLyricsDialog = page.getByRole('dialog', { name: 'ADD LYRICS (EDIT MODE)' });
    await expect(addLyricsDialog).toBeVisible();

    // One Escape closes ONLY AddLyricsModal, leaving LyricsView open
    await page.keyboard.press('Escape');
    await expect(addLyricsDialog).toBeHidden({ timeout: 5_000 });
    await expect(page.locator('.lyrics-container')).toBeVisible();

    // Next Escape closes LyricsView without closing Now Playing
    await page.keyboard.press('Escape');
    await expect(page.locator('.lyrics-container')).toBeHidden({ timeout: 5_000 });
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'open');
  });

  test('Pending states: CreatePlaylistModal cannot be dismissed while mutation is in flight', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only sheet check');
    await loadMobileApp(page);

    // Hold POST /api/spotify/proxy/users/*/playlists pending
    let releaseCreate!: () => void;
    const createHeld = new Promise<void>((res) => {
      releaseCreate = res;
    });
    await page.route('**/api/spotify/proxy/**', async (route) => {
      const req = route.request();
      if (req.method() === 'POST' && req.url().includes('/playlists')) {
        await createHeld;
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: 'new-pl', name: 'Pending Mix' }),
        });
        return;
      }
      await route.fallback();
    });

    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('button', { name: /New Playlist/i }).click();
    const createDialog = page.getByRole('dialog', { name: 'CREATE PLAYLIST' });
    await expect(createDialog).toBeVisible();

    await createDialog.getByLabel('Name').fill('Pending Mix');
    await createDialog.getByRole('button', { name: 'Save' }).click();
    await expect(createDialog.getByRole('button', { name: 'Saving...' })).toBeVisible();

    // Escape must NOT close while saving
    await page.keyboard.press('Escape');
    await expect(createDialog).toBeVisible();

    releaseCreate();
    await expect(createDialog).toBeHidden({ timeout: 5_000 });
  });

  test('iOS zoom guard: all mobile text fields have computed fontSize >= 16px and CSS bottom offset is synced', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only check');
    await loadMobileApp(page);

    // Check --mobile-bottom-offset matches MobileMiniPlayer + MobileBottomNav height
    const offsetCheck = await page.evaluate(() => {
      const varVal = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mobile-bottom-offset'));
      const mini = document.querySelector('[data-testid="mobile-mini-player"]')?.getBoundingClientRect().height || 0;
      const nav = document.querySelector('nav[aria-label="Mobile Navigation"]')?.getBoundingClientRect().height || 0;
      return { varVal, sum: Math.round(mini + nav) };
    });
    expect(offsetCheck.varVal).toBeGreaterThan(100);
    expect(Math.abs(offsetCheck.varVal - offsetCheck.sum)).toBeLessThanOrEqual(2);

    // Global search fontSize >= 16px
    const headerFont = await page.locator('#global-search').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(headerFont).toBeGreaterThanOrEqual(16);

    // Playlists filter fontSize >= 16px
    await page.getByRole('navigation', { name: 'Mobile Navigation' }).getByRole('button', { name: 'Playlists' }).click();
    const playlistFilterFont = await page.locator('#playlist-filter').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(playlistFilterFont).toBeGreaterThanOrEqual(16);

    // Queue search fontSize >= 16px
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await page.locator('.mw-now-playing-panel').getByRole('button', { name: 'Open Queue' }).click();
    const queueSearchFont = await page.locator('#queue-search').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(queueSearchFont).toBeGreaterThanOrEqual(16);
  });
});
