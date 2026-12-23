import { test, expect, type Locator, type Page } from '@playwright/test';
import { setupMockE2ERoutes } from './helpers/mockRoutes';
import { waitForHydration } from './helpers/layout';

async function loadMobileApp(page: Page) {
  await setupMockE2ERoutes(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  await expect(page.getByText('Karma Police').first()).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(850);
}

test.describe('Phase 4: Sheets, Overlays & Focus', () => {
  test('More drawer: open/close via Escape, backdrop tap, close button, swipe, and New Playlist hand-off', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only sheet check');
    await loadMobileApp(page);

    const moreBtn = page.getByRole('button', { name: 'More', exact: true });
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
    // A wheel over the backdrop must not scroll the background. It runs before the drag: the drag
    // ends in a click on the backdrop, which closes the sheet. A wheel after it only passed while
    // the closing animation kept the lock on; in CI the animation was skipped and the page
    // scrolled 300px (run 50560506514, 8c.4).
    if (!testInfo.project.name.startsWith('iphone')) {
      await page.mouse.move(195, 60);
      await page.mouse.wheel(0, 300);
    }
    // Touch/pointer drag inside the sheet's viewport backdrop must not scroll background or document
    await page.mouse.move(195, 160);
    await page.mouse.down();
    await page.mouse.move(195, 60, { steps: 6 });
    await page.mouse.up();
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
    const queueDialog = page.getByRole('dialog', { name: /Queue/i });
    await expect(queueDialog).toBeVisible();

    // Switch to Recently Played and trigger nested AddToPlaylist
    await queueDialog.getByRole('button', { name: /Recently Played/i }).click();
    await queueDialog.getByRole('button', { name: /Add( .*)? to playlist/i }).first().click();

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
    await expect.poll(() =>
      page.evaluate(() => Boolean(document.querySelector('[aria-label="Lyrics"]')?.closest('[inert]')))
    ).toBe(true);
    const addLyricsSnap = await page.locator('body').ariaSnapshot();
    expect(addLyricsSnap).toContain('ADD LYRICS (EDIT MODE)');
    expect(addLyricsSnap).not.toContain('button "More"');
    await page.keyboard.press('Tab');
    expect(await addLyricsDialog.evaluate((dialog) => {
      const active = document.activeElement;
      return Boolean((active && dialog.contains(active)) || active === document.body || active === null);
    })).toBe(true);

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

    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('button', { name: /New Playlist/i }).click();
    const createDialog = page.getByRole('dialog', { name: 'CREATE PLAYLIST' });
    await expect(createDialog).toBeVisible();

    await createDialog.getByLabel('Name').fill('Pending Mix');
    await createDialog.getByRole('button', { name: 'Save' }).click();
    await expect(createDialog.getByRole('button', { name: 'Saving…' })).toBeVisible();

    // Escape must NOT close while saving
    await page.keyboard.press('Escape');
    await expect(createDialog).toBeVisible();

    releaseCreate();
    await expect(createDialog).toBeHidden({ timeout: 5_000 });
  });

  test('iOS zoom guard: all mobile text fields have computed fontSize >= 16px and CSS bottom offset is synced', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only check');
    await loadMobileApp(page);

    // Check --mobile-bottom-offset matches MobileMiniPlayer + MobileBottomNav height.
    // Since 8fa76e7 (8b perf) the variable is set on the bottom-anchored banners (the always-mounted
    // FeedbackToast container), not on <html>, so read it where it is used.
    const readOffset = () =>
      page.evaluate(() => {
        const host = document.querySelector<HTMLElement>('[style*="--mobile-bottom-offset"]');
        const val = host ? parseFloat(host.style.getPropertyValue('--mobile-bottom-offset')) : NaN;
        return Number.isFinite(val) ? val : 0;
      });
    await expect.poll(readOffset, { timeout: 3_000 }).toBeGreaterThan(100);

    const offsetCheck = await page.evaluate(() => {
      const host = document.querySelector<HTMLElement>('[style*="--mobile-bottom-offset"]');
      const varVal = host ? parseFloat(host.style.getPropertyValue('--mobile-bottom-offset')) : 0;
      const mini = document.querySelector('[data-testid="mobile-mini-player"]')?.getBoundingClientRect().height || 0;
      const nav = document.querySelector('nav[aria-label="Mobile Navigation"]')?.getBoundingClientRect().height || 0;
      return { varVal, sum: Math.round(mini + nav) };
    });
    expect(offsetCheck.varVal).toBeGreaterThan(100);
    expect(Math.abs(offsetCheck.varVal - offsetCheck.sum)).toBeLessThanOrEqual(2);

    // Every visible text field on the screen (not only the named ones) must be >= 16px, or iOS zooms
    // on focus. Returns the offenders so a failure names them.
    const textFieldsUnder16 = () =>
      page.evaluate(() => {
        const nonText = new Set(['range', 'checkbox', 'radio', 'hidden', 'button', 'submit', 'reset', 'file', 'color', 'image']);
        const fields = Array.from(document.querySelectorAll<HTMLElement>('input, textarea, select')).filter((el) => {
          if (el instanceof HTMLInputElement && nonText.has(el.type)) return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
        });
        return {
          count: fields.length,
          under16: fields
            .map((el) => ({ field: el.id || el.getAttribute('aria-label') || el.getAttribute('name') || el.tagName, px: parseFloat(getComputedStyle(el).fontSize) }))
            .filter((f) => f.px < 16),
        };
      });
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });

    // Home: the header search (its placeholder was shortened in PR-13; the size must not drop with it)
    const headerFont = await page.locator('#global-search').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(headerFont).toBeGreaterThanOrEqual(16);
    expect((await textFieldsUnder16()).under16).toEqual([]);

    // Mix: the mix search
    await nav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByRole('textbox', { name: 'Search tracks or artists in your mix' })).toBeVisible();
    const onMix = await textFieldsUnder16();
    expect(onMix.count).toBeGreaterThanOrEqual(2);
    expect(onMix.under16).toEqual([]);

    // Playlists filter fontSize >= 16px
    await nav.getByRole('button', { name: 'Playlists' }).click();
    const playlistFilterFont = await page.locator('#playlist-filter').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(playlistFilterFont).toBeGreaterThanOrEqual(16);
    expect((await textFieldsUnder16()).under16).toEqual([]);

    // Create playlist modal (More > New playlist, the first card of the round 3 shelf): name and description
    await nav.getByRole('button', { name: 'More' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'New playlist', exact: true }).click();
    const modal = page.getByRole('dialog').filter({ hasText: /create playlist/i });
    await expect(modal).toBeVisible();
    const inModal = await textFieldsUnder16();
    expect(inModal.count).toBeGreaterThanOrEqual(3);
    expect(inModal.under16).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();

    // Queue search fontSize >= 16px
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await page.locator('.mw-now-playing-panel').getByRole('button', { name: 'Open Queue' }).click();
    // On phones the Queue search field opens from the Search button in the header (PR-5, 20 Dec 2026).
    // Search sits where Open Queue was, and a sheet ignores a second tap there for 500 ms after it opens
    // (isBackdropDoubleTap). A quick runner tapped inside that time and the field never opened.
    const queueSearchButton = page.getByRole('button', { name: 'Search this list' });
    await expect(queueSearchButton).toBeVisible();
    await page.waitForTimeout(600);
    await queueSearchButton.click();
    const queueSearchFont = await page.locator('#queue-search').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(queueSearchFont).toBeGreaterThanOrEqual(16);
    expect((await textFieldsUnder16()).under16).toEqual([]);
  });

  test('Keyboard containment (check 1): 0 background Tab stops and clean ARIA snapshot across all overlays + Now Playing focus lifecycle', async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone' && testInfo.project.name !== 'pixel',
      'Check 1 runs on iphone and pixel'
    );
    test.slow();
    await loadMobileApp(page);

    const assertZeroBackgroundTabStops = async (
      overlayLocator: ReturnType<Page['locator']>,
      label: string,
      tabs = 10
    ) => {
      for (let i = 0; i < tabs; i++) {
        await page.keyboard.press('Tab');
        const check = await overlayLocator.evaluate((overlay) => {
          const active = document.activeElement as HTMLElement | null;
          const inOverlay = Boolean(active && (overlay === active || overlay.contains(active)));
          const isBody = active === document.body || active === null;
          const isFocusGuard = Boolean(active?.hasAttribute('data-base-ui-focus-guard'));
          const isNextPortal = active?.tagName?.toLowerCase() === 'nextjs-portal';
          const inBg = Boolean(
            active &&
            (active.closest('.mw-content-column') ||
              active.closest('.mw-player-header') ||
              active.closest('[data-testid="mobile-mini-player"]') ||
              active.closest('nav[aria-label="Mobile Navigation"]') ||
              active.closest('[data-testid="free-tier-notice"]'))
          );
          return {
            inOverlay,
            isBody,
            isFocusGuard,
            isNextPortal,
            inBg,
            activeTag: active?.tagName ?? null,
            activeId: active?.id ?? null,
            activeClass: active?.className?.toString?.().slice(0, 60) ?? '',
          };
        });
        expect(check.inBg, `${label} leaked Tab #${i + 1} to background (${check.activeTag}#${check.activeId})`).toBe(false);
        expect(
          check.inOverlay || check.isBody || check.isFocusGuard,
          `${label} Tab #${i + 1} landed outside overlay: ${check.activeTag}#${check.activeId} (${check.activeClass}) nextPortal=${check.isNextPortal}`
        ).toBe(true);
      }

      await page.keyboard.press('Shift+Tab');
      const shiftCheck = await overlayLocator.evaluate((overlay) => {
        const active = document.activeElement as HTMLElement | null;
        const inOverlay = Boolean(active && (overlay === active || overlay.contains(active)));
        const isBody = active === document.body || active === null;
        const isFocusGuard = Boolean(active?.hasAttribute('data-base-ui-focus-guard'));
        return { inOverlay, isBody, isFocusGuard, activeTag: active?.tagName ?? null };
      });
      expect(shiftCheck.inOverlay || shiftCheck.isBody || shiftCheck.isFocusGuard, `${label} Shift+Tab leaked (${shiftCheck.activeTag})`).toBe(true);
    };

    const assertCleanAriaSnapshot = async (expectedSubstring: string) => {
      const snap = await page.locator('body').ariaSnapshot();
      expect(snap).toContain(expectedSubstring);
      expect(snap).not.toContain('Search songs, artists, playlists');
      expect(snap).not.toContain('button "More"');
      expect(snap).not.toContain('Continue Listening');
    };

    const miniTrigger = page.locator('[data-testid="mobile-mini-player"] button').first();
    const npPanel = page.locator('.mw-now-playing-panel');

    // 1. More drawer (portal sheet -> AppShellFrame gets inert once settled)
    await page.getByRole('button', { name: 'More', exact: true }).click();
    const moreDialog = page.getByRole('dialog', { name: 'Explore & Library' });
    await expect(moreDialog).toBeVisible();
    await expect.poll(() =>
      page.evaluate(() => Boolean(document.querySelector('.mw-content-column')?.closest('[inert]')))
    ).toBe(true);
    await assertCleanAriaSnapshot('dialog "Explore & Library"');
    await assertZeroBackgroundTabStops(moreDialog, 'More drawer', 10);

    // 2. More -> New Playlist -> CreatePlaylistModal
    await moreDialog.getByRole('button', { name: /New Playlist/i }).click();
    const createDialog = page.getByRole('dialog', { name: 'CREATE PLAYLIST' });
    await expect(createDialog).toBeVisible();
    await expect(page.getByText('Explore & Library')).toHaveCount(0, { timeout: 5_000 });
    await expect.poll(() =>
      page.evaluate(() => Boolean(document.querySelector('.mw-content-column')?.closest('[inert]')))
    ).toBe(true);
    await assertCleanAriaSnapshot('dialog "CREATE PLAYLIST"');
    await assertZeroBackgroundTabStops(createDialog, 'CreatePlaylistModal', 8);
    await page.keyboard.press('Escape');
    await expect(createDialog).toBeHidden({ timeout: 5_000 });
    await expect.poll(() =>
      page.evaluate(() => Boolean(document.querySelector('.mw-content-column')?.closest('[inert]')))
    ).toBe(false);

    // 3. PlaylistDetail -> EditPlaylistModal & RemovePlaylistModal
    await page.locator('.mw-content-column').getByRole('button', { name: /My Favorites/i }).first().click();
    await expect(page.getByRole('button', { name: 'Back to playlists' })).toBeVisible({ timeout: 10_000 });

    if (testInfo.project.name !== 'desktop') {
      await page.getByRole('button', { name: 'Playlist actions' }).click();
    }
    await page.getByRole('button', { name: 'Edit Playlist' }).click();
    const editDialog = page.getByRole('dialog', { name: 'EDIT PLAYLIST' });
    await expect(editDialog).toBeVisible();
    if (testInfo.project.name !== 'desktop') {
      await page.waitForTimeout(300);
    }
    await expect.poll(() =>
      page.evaluate(() => Boolean(document.querySelector('.mw-content-column')?.closest('[inert]')))
    ).toBe(true);
    await assertCleanAriaSnapshot('dialog "EDIT PLAYLIST"');
    await assertZeroBackgroundTabStops(editDialog, 'EditPlaylistModal', 8);
    await page.keyboard.press('Escape');
    await expect(editDialog).toBeHidden({ timeout: 5_000 });

    if (testInfo.project.name !== 'desktop') {
      await page.getByRole('button', { name: 'Playlist actions' }).click();
    }
    await page.getByRole('button', { name: 'Delete Playlist' }).click();
    const removeDialog = page.getByRole('dialog', { name: 'REMOVE PLAYLIST?' });
    await expect(removeDialog).toBeVisible();
    if (testInfo.project.name !== 'desktop') {
      await page.waitForTimeout(300);
    }
    await expect.poll(() =>
      page.evaluate(() => Boolean(document.querySelector('.mw-content-column')?.closest('[inert]')))
    ).toBe(true);
    await assertCleanAriaSnapshot('dialog "REMOVE PLAYLIST?"');
    await assertZeroBackgroundTabStops(removeDialog, 'RemovePlaylistModal', 6);
    await page.keyboard.press('Escape');
    await expect(removeDialog).toBeHidden({ timeout: 5_000 });

    await page.getByRole('button', { name: 'Back to playlists' }).click();
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 10_000 });

    // 4. Now Playing: inert on .mw-content-column + bars once settled, focus moves in and returns to mini-player on close
    await miniTrigger.click();
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });
    await expect(page.locator('.mw-content-column')).toHaveAttribute('inert', '');
    await expect(page.locator('.mw-player-header')).toHaveAttribute('inert', '');
    await expect(page.locator('[data-testid="mobile-mini-player"]')).toHaveAttribute('inert', '');
    await expect(page.locator('nav[aria-label="Mobile Navigation"]')).toHaveAttribute('inert', '');
    await expect.poll(() =>
      page.evaluate(() => {
        const panel = document.querySelector('.mw-now-playing-panel');
        return Boolean(panel && (document.activeElement === panel || panel.contains(document.activeElement)));
      })
    ).toBe(true);
    await assertCleanAriaSnapshot('dialog "Now Playing"');
    await assertZeroBackgroundTabStops(npPanel, 'Now Playing', 14);

    // 5. QueueModal & nested AddToPlaylistModal over Now Playing
    await npPanel.getByRole('button', { name: 'Open Queue' }).click();
    const queueDialog = page.getByRole('dialog', { name: /Queue/i });
    await expect(queueDialog).toBeVisible();
    await expect.poll(() =>
      page.evaluate(() => Boolean(document.querySelector('.mw-now-playing-panel')?.closest('[inert]')))
    ).toBe(true);
    await assertCleanAriaSnapshot('dialog "Queue');
    await assertZeroBackgroundTabStops(queueDialog, 'QueueModal', 10);

    await queueDialog.getByRole('button', { name: /Recently Played/i }).click();
    await queueDialog.getByRole('button', { name: /Add( .*)? to playlist/i }).first().click();
    const nestedAddDialog = page.getByRole('dialog', { name: 'ADD TO PLAYLIST' });
    await expect(nestedAddDialog).toBeVisible();
    await expect.poll(() =>
      nestedAddDialog.evaluate((el) => el === document.activeElement || el.contains(document.activeElement))
    ).toBe(true);
    await assertCleanAriaSnapshot('dialog "ADD TO PLAYLIST"');
    await assertZeroBackgroundTabStops(nestedAddDialog, 'Nested AddToPlaylistModal', 8);

    await page.keyboard.press('Escape');
    await expect(nestedAddDialog).toBeHidden({ timeout: 5_000 });
    await page.keyboard.press('Escape');
    await expect(queueDialog).toBeHidden({ timeout: 5_000 });
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'open');

    // 6. MemoryEditorModal over Now Playing
    await npPanel.getByRole('button', { name: 'Track options' }).click();
    await page.getByRole('menuitem', { name: 'Add memory' }).click();
    const memoryDialog = page.getByRole('dialog', { name: /ADD MEMORY|EDIT MEMORY/i });
    await expect(memoryDialog).toBeVisible();
    await expect.poll(() =>
      page.evaluate(() => Boolean(document.querySelector('.mw-now-playing-panel')?.closest('[inert]')))
    ).toBe(true);
    await assertCleanAriaSnapshot('MEMORY');
    await assertZeroBackgroundTabStops(memoryDialog, 'MemoryEditorModal', 8);
    await page.keyboard.press('Escape');
    await expect(memoryDialog).toBeHidden({ timeout: 5_000 });

    // 7. LyricsView over Now Playing -> AddLyricsModal & SyncOffsetControl secret modal
    await page.evaluate(() => window.localStorage.setItem('arh_edit_mode', 'true'));
    await npPanel.getByRole('button', { name: 'Toggle Lyrics' }).click();
    await expect(page.locator('.lyrics-container')).toBeVisible();
    await expect(npPanel).toHaveAttribute('inert', '');
    await assertCleanAriaSnapshot('Close Lyrics');
    await assertZeroBackgroundTabStops(page.locator('[aria-label="Lyrics"]'), 'LyricsView', 8);

    const editBtn = page.getByRole('button', { name: /EDIT MODE/i });
    if (!(await editBtn.textContent())?.includes('ON')) {
      await editBtn.click();
    }
    const saveOffsetBtn = page.getByRole('button', { name: 'Save', exact: true });
    if (await saveOffsetBtn.isVisible().catch(() => false)) {
      await saveOffsetBtn.click();
      const secretDialog = page.getByRole('dialog', { name: /ADMIN SECRET/i });
      await expect(secretDialog).toBeVisible();
      await expect.poll(() =>
        page.evaluate(() => Boolean(document.querySelector('[aria-label="Lyrics"]')?.closest('[inert]')))
      ).toBe(true);
      await assertCleanAriaSnapshot('ADMIN SECRET');
      await assertZeroBackgroundTabStops(secretDialog, 'SyncOffsetControl Modal', 6);
      await page.keyboard.press('Escape');
      await expect(secretDialog).toBeHidden({ timeout: 5_000 });
    }

    // Close Lyrics -> returns to Now Playing -> close Now Playing -> returns focus to mini-player
    await page.keyboard.press('Escape');
    await expect(page.locator('.lyrics-container')).toBeHidden({ timeout: 5_000 });
    await expect(npPanel).not.toHaveAttribute('inert', '');

    await npPanel.getByRole('button', { name: 'Minimize Now Playing' }).click();
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'closed', { timeout: 5_000 });
    await expect(page.locator('.mw-content-column')).not.toHaveAttribute('inert', '');
    await expect(page.locator('[data-testid="mobile-mini-player"]')).not.toHaveAttribute('inert', '');
    await expect(miniTrigger).toBeFocused();

    // Also verify Escape on Now Playing returns focus to mini-player
    await miniTrigger.click();
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });
    await page.keyboard.press('Escape');
    await expect(npPanel).toHaveAttribute('data-sheet-state', 'closed', { timeout: 5_000 });
    await expect(miniTrigger).toBeFocused();
  });

  test('Sheet loading shell: instant feedback while chunks load, repeat-tap safe, Escape/backdrop dismiss, seamless takeover', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Mobile-only sheet check');
    await setupMockE2ERoutes(page);

    let holdLazyChunks = true;
    const heldRoutes: Array<() => Promise<void>> = [];

    await page.route('**/_next/static/chunks/**', async (route) => {
      const cleanUrl = route.request().url().split('?')[0];
      if (!holdLazyChunks || !cleanUrl.endsWith('.js')) {
        await route.continue();
        return;
      }
      const response = await route.fetch();
      const body = await response.body();
      const text = body.toString('utf8');
      const isLazySheetChunk =
        text.includes('FloatingFocusManager') ||
        text.includes('useRetainedValue');

      if (!isLazySheetChunk) {
        await route.fulfill({ response, body });
        return;
      }

      await new Promise<void>((resolve) => {
        heldRoutes.push(async () => {
          await route.fulfill({ response, body });
          resolve();
        });
      });
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Karma Police').first()).toBeVisible({ timeout: 15_000 });

    const moreBtn = page.getByRole('button', { name: 'More', exact: true });
    const moreBox = await moreBtn.boundingBox();
    expect(moreBox).not.toBeNull();

    // 1. Tap More while chunks are held -> lightweight loading shell renders immediately
    await moreBtn.click();
    const loadingShell = page.getByTestId('sheet-loading-shell');
    await expect(loadingShell).toBeVisible({ timeout: 2_000 });
    await expect(loadingShell.getByRole('heading', { name: 'Explore & Library' })).toBeVisible();
    await expect(loadingShell.locator('[aria-busy="true"]')).toBeVisible();

    // 2. Repeated tap at the trigger coordinates while still loading must NOT close the shell
    await page.mouse.click(moreBox!.x + moreBox!.width / 2, moreBox!.y + moreBox!.height / 2);
    await page.waitForTimeout(100);
    await expect(loadingShell).toBeVisible();

    // 3. Escape closes the loading shell
    await page.keyboard.press('Escape');
    await expect(loadingShell).toBeHidden({ timeout: 3_000 });

    // 4. Open again and tap upper backdrop area (away from bottom trigger) -> closes shell
    await moreBtn.click();
    await expect(loadingShell).toBeVisible({ timeout: 2_000 });
    await page.mouse.click(195, 60);
    await expect(loadingShell).toBeHidden({ timeout: 3_000 });

    // 5. Open again, then release held chunks -> real sheet takes over without data-starting-style replay
    await moreBtn.click();
    await expect(loadingShell).toBeVisible({ timeout: 2_000 });

    holdLazyChunks = false;
    await Promise.all(heldRoutes.splice(0).map((fn) => fn()));

    const realMoreDialog = page.getByRole('dialog', { name: 'Explore & Library' });
    await expect(realMoreDialog).toBeVisible({ timeout: 10_000 });
    await expect(loadingShell).toBeHidden();
    await expect(realMoreDialog).not.toHaveAttribute('data-starting-style', '');
    await expect(realMoreDialog.getByRole('button', { name: 'Vibes Genres & moods' })).toBeVisible();
  });

  test('Loaded sheet double-tap guard: repeat tap on opening trigger area does not close loaded Drawer/Dialog, while tapping elsewhere closes immediately', async ({ page }, testInfo) => {
    await loadMobileApp(page);

    // Navigate to My Favorites playlist so "Edit Playlist" button is in the upper viewport
    // where the bottom sheet backdrop (or dialog backdrop) sits directly over the trigger.
    await page.locator('.mw-content-column').getByRole('button', { name: /My Favorites/i }).first().click();
    if (testInfo.project.name !== 'desktop') {
      const actionsBtn = page.getByRole('button', { name: 'Playlist actions' });
      await expect(actionsBtn).toBeVisible({ timeout: 10_000 });
      await actionsBtn.click();
    }
    const editBtn = page.getByRole('button', { name: 'Edit Playlist' });
    await expect(editBtn).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(350);

    const editBox = await editBtn.boundingBox();
    expect(editBox).not.toBeNull();
    const cx = editBox!.x + editBox!.width / 2;
    const cy = editBox!.y + editBox!.height / 2;

    // Double-tap Edit Playlist once chunks are already loaded -> sheet must remain open
    await page.mouse.click(cx, cy);
    await page.waitForTimeout(26);
    await page.mouse.click(cx, cy);

    const editDialog = page.getByRole('dialog', { name: 'EDIT PLAYLIST' });
    await expect(editDialog).toBeVisible({ timeout: 3_000 });
    await page.waitForTimeout(300);
    await expect(editDialog).toBeVisible();

    // Tapping backdrop area away from the trigger closes immediately
    await page.mouse.click(20, 20);
    await expect(editDialog).toBeHidden({ timeout: 3_000 });

    // On mobile, also verify fast native dblclick on Edit Playlist does not close the drawer on the backdrop
    // (More button sits under the Logout item when reduced motion removes drawer slide-up delay)
    if (testInfo.project.name !== 'desktop') {
      await page.getByRole('button', { name: 'Playlist actions' }).click();
      await expect(editBtn).toBeVisible({ timeout: 3_000 });
      await page.waitForTimeout(300);
      await editBtn.dblclick();
      await expect(editDialog).toBeVisible({ timeout: 3_000 });
      await page.waitForTimeout(300);
      await expect(editDialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(editDialog).toBeHidden({ timeout: 3_000 });
    }
  });

  test('PR-21 desktop dialogs zoom and fade in and out', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop dialog check');
    test.setTimeout(120_000);
    await loadMobileApp(page);

    // Records, for every dialog (role="dialog"): its width on every frame, and every transition it
    // starts (property, duration, start and end value).
    type Run = { id: number; prop: string; duration: number; from: string; to: string };
    type ProbeResult = { before: number[]; frames: Record<number, number>[]; runs: Run[] };
    const startProbe = () =>
      page.evaluate(() => {
        type Probe = { stop: boolean; before: number[]; frames: Record<number, number>[]; runs: Run[] };
        const w = window as unknown as { __dialogIds?: WeakMap<Element, number>; __dialogNext?: number; __dialogProbe?: Probe };
        if (w.__dialogProbe) w.__dialogProbe.stop = true;
        const ids = (w.__dialogIds ??= new WeakMap());
        const idOf = (el: Element) => {
          let id = ids.get(el);
          if (!id) {
            id = w.__dialogNext = (w.__dialogNext ?? 0) + 1;
            ids.set(el, id);
          }
          return id;
        };
        const probe: Probe = { stop: false, before: [], frames: [], runs: [] };
        probe.before = Array.from(document.querySelectorAll('[role="dialog"]')).map(idOf);
        const onRun = (event: Event) => {
          const target = event.target;
          if (!(target instanceof Element) || target.getAttribute('role') !== 'dialog') return;
          const prop = (event as TransitionEvent).propertyName;
          const anim = target.getAnimations().find((a) => (a as CSSTransition).transitionProperty === prop);
          const effect = anim?.effect as KeyframeEffect | null | undefined;
          let from = '';
          let to = '';
          try {
            const frames = effect?.getKeyframes() ?? [];
            from = String(frames[0]?.[prop] ?? '');
            to = String(frames[frames.length - 1]?.[prop] ?? '');
          } catch {
            // keyframes unreadable: from and to stay empty
          }
          probe.runs.push({ id: idOf(target), prop, duration: Number(effect?.getComputedTiming().duration ?? 0), from, to });
        };
        document.addEventListener('transitionrun', onRun, true);
        const tick = () => {
          const widths: Record<number, number> = {};
          for (const el of Array.from(document.querySelectorAll('[role="dialog"]'))) widths[idOf(el)] = el.getBoundingClientRect().width;
          probe.frames.push(widths);
          if (probe.stop) document.removeEventListener('transitionrun', onRun, true);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        w.__dialogProbe = probe;
      });
    const stopProbe = () =>
      page.evaluate(() => {
        const probe = (window as unknown as { __dialogProbe: { stop: boolean } & ProbeResult }).__dialogProbe;
        probe.stop = true;
        return { before: probe.before, frames: probe.frames, runs: probe.runs } as ProbeResult;
      });
    const dialogIsGone = (id: number) =>
      page.evaluate((dialogId) => {
        const w = window as unknown as { __dialogIds: WeakMap<Element, number> };
        return !Array.from(document.querySelectorAll('[role="dialog"]')).some((el) => w.__dialogIds.get(el) === dialogId);
      }, id);

    /** The dialog's width on its first frame, at full size, and at its smallest; and the frames in between: the zoom itself. */
    const zoom = (frames: Record<number, number>[], id: number, fullAt: 'first' | 'last') => {
      const widths = frames.map((f) => f[id]).filter((v): v is number => v !== undefined);
      if (widths.length === 0) return { frames: 0, first: 0, full: 0, least: 0, between: 0 };
      const full = fullAt === 'last' ? widths[widths.length - 1] : widths[0];
      const least = Math.min(...widths);
      return { frames: widths.length, first: widths[0], full, least, between: widths.filter((v) => v > least + 1 && v < full - 1).length };
    };
    /** The zoom: a scale or transform transition on the dialog, at least `min` ms, that changes its value. */
    const zoomRuns = (runs: Run[], id: number, min: number) =>
      runs.filter((r) => r.id === id && (r.prop === 'scale' || r.prop === 'transform') && r.duration >= min && r.from !== r.to);

    const measure = async (label: string, open: () => Promise<void>, reduced: boolean) => {
      await startProbe();
      await open();
      await page.waitForTimeout(900);
      const opened = await stopProbe();
      const ids = Object.keys(opened.frames[opened.frames.length - 1] ?? {}).map(Number).filter((id) => !opened.before.includes(id));
      expect(ids.length, `${label}: a dialog opened`).toBeGreaterThan(0);
      const id = Math.max(...ids);
      const enter = zoom(opened.frames, id, 'last');

      await startProbe();
      await page.keyboard.press('Escape');
      await expect.poll(() => dialogIsGone(id), { timeout: 5_000, message: `${label}: the dialog closes` }).toBe(true);
      await page.waitForTimeout(100);
      const closed = await stopProbe();
      const exit = zoom(closed.frames, id, 'first');

      const runs = [...opened.runs, ...closed.runs].filter((r) => r.id === id);
      const props = [...new Set(runs.map((r) => r.prop))].sort();
      if (reduced) {
        // Under reduced motion the dialog does not zoom: it only fades.
        expect.soft(props.filter((p) => p !== 'opacity'), `${label} (reduced motion): only opacity changes`).toEqual([]);
        expect.soft(enter.full - enter.least, `${label} (reduced motion): no zoom in ${JSON.stringify(enter)}`).toBeLessThanOrEqual(1);
        expect.soft(exit.full - exit.least, `${label} (reduced motion): no zoom out ${JSON.stringify(exit)}`).toBeLessThanOrEqual(1);
      } else {
        // `scale` is the CSS individual transform property (Tailwind's scale-* utilities).
        expect.soft(props.filter((p) => !['transform', 'scale', 'opacity'].includes(p)), `${label}: only transform and opacity change`).toEqual([]);
        expect.soft(zoomRuns(opened.runs, id, 250).length, `${label}: the dialog zooms in ${JSON.stringify(opened.runs.filter((r) => r.id === id))}`).toBeGreaterThan(0);
        expect.soft(zoomRuns(closed.runs, id, 180).length, `${label}: the dialog zooms out ${JSON.stringify(closed.runs.filter((r) => r.id === id))}`).toBeGreaterThan(0);
        // Docker's software renderer draws this page at about 15 frames a second, so the 280 ms zoom in
        // shows about 2 frames and the 200 ms zoom out 0 to 2. So: the zoom in shows at least one frame
        // between the small and the full size, and the zoom out starts at full size and gets smaller before
        // the dialog goes. Before the fix the dialog was already small on the first frame of the close.
        expect.soft(enter.between, `${label}: frames of the zoom in ${JSON.stringify(enter)}`).toBeGreaterThanOrEqual(1);
        expect.soft(exit.first, `${label}: the zoom out starts at full size ${JSON.stringify({ enter, exit })}`).toBeGreaterThanOrEqual(enter.full - 1);
        expect.soft(exit.least, `${label}: the dialog gets smaller before it goes ${JSON.stringify(exit)}`).toBeLessThan(exit.first - 1);
      }
      await page.waitForTimeout(300);
    };

    const col = page.locator('.mw-content-column');
    const toPlaylist = async () => {
      if (await page.getByRole('button', { name: 'Edit Playlist' }).count()) return;
      await col.getByRole('button', { name: /My Favorites/i }).first().click();
      await expect(page.getByRole('button', { name: 'Edit Playlist' })).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(600);
    };
    const dialogs: { label: string; open: () => Promise<void>; before?: () => Promise<void> }[] = [
      {
        label: 'Queue',
        open: () => page.locator('.mw-now-playing-panel').getByRole('button', { name: 'Open Queue' }).click(),
      },
      {
        label: 'Edit Playlist',
        before: toPlaylist,
        open: () => page.getByRole('button', { name: 'Edit Playlist' }).click(),
      },
      {
        label: 'Delete Playlist',
        before: toPlaylist,
        open: () => page.getByRole('button', { name: 'Delete Playlist' }).click(),
      },
    ];

    for (const reduced of [false, true]) {
      if (reduced) {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.waitForTimeout(300);
      }
      for (const dialog of dialogs) {
        await dialog.before?.();
        if (!reduced) {
          // Warm-up: the first open can come from the loading shell; measure the real dialog.
          await dialog.open();
          await page.waitForTimeout(900);
          await page.keyboard.press('Escape');
          await page.waitForTimeout(700);
        }
        await measure(dialog.label, dialog.open, reduced);
      }
    }
  });

  test('PR-40 press shrinks ease, and stay still under reduced motion', async ({ page }, testInfo) => {
    const project = testInfo.project.name;
    test.skip(project !== 'pixel' && project !== 'desktop', 'Runs on pixel and desktop: Chromium sets :active on a mouse press');
    test.setTimeout(120_000);
    await loadMobileApp(page);

    type Run = { prop: string; duration: number; from: string; to: string };
    type Held = { scale: string; runs: Run[]; background: string; restingBackground: string };
    const unscaled = /^(none|1)$/;
    /**
     * Holds the mouse down on the button and returns the `scale` transitions it started and its scale while
     * held. The scale is read again for up to 2 s until it changes: Docker draws the desktop page at about
     * 15 frames a second, and a transition that has not drawn a frame yet still reads as its start value.
     * The click on release is stopped at the window, so the button's action (open, save, shuffle, clear)
     * never runs. `shrinker` is the element that presses in, when that is not the button itself (a row).
     */
    const press = async (button: Locator, shrinker: Locator = button): Promise<Held> => {
      await expect(button).toBeVisible({ timeout: 10_000 });
      await button.scrollIntoViewIfNeeded();
      const restingBackground = await shrinker.evaluate((el) => getComputedStyle(el).backgroundColor);
      await shrinker.evaluate((el) => {
        const runs: Run[] = [];
        (window as unknown as { __pressRuns: Run[] }).__pressRuns = runs;
        el.addEventListener('transitionrun', (event) => {
          if (event.target !== el) return;
          const prop = (event as TransitionEvent).propertyName;
          const anim = el.getAnimations().find((a) => (a as CSSTransition).transitionProperty === prop);
          const effect = anim?.effect as KeyframeEffect | null | undefined;
          let from = '';
          let to = '';
          try {
            const frames = effect?.getKeyframes() ?? [];
            from = String(frames[0]?.[prop] ?? '');
            to = String(frames[frames.length - 1]?.[prop] ?? '');
          } catch {
            // keyframes unreadable: from and to stay empty
          }
          runs.push({ prop, duration: Number(effect?.getComputedTiming().duration ?? 0), from, to });
        });
      });
      const box = await button.boundingBox();
      if (!box) throw new Error('the button has no box');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(250);
      await page.mouse.down();
      await page.waitForTimeout(250);
      const read = async (): Promise<Held> => ({
        ...(await shrinker.evaluate((el) => ({
          scale: getComputedStyle(el).scale,
          background: getComputedStyle(el).backgroundColor,
          runs: (window as unknown as { __pressRuns: Run[] }).__pressRuns,
        }))),
        restingBackground,
      });
      let held = await read();
      for (let tries = 0; tries < 20 && unscaled.test(held.scale); tries++) {
        await page.waitForTimeout(100);
        held = await read();
      }
      await page.evaluate(() => {
        const swallow = (event: Event) => {
          event.stopPropagation();
          event.preventDefault();
        };
        (window as unknown as { __swallow: (event: Event) => void }).__swallow = swallow;
        window.addEventListener('click', swallow, true);
      });
      await page.mouse.up();
      await page.waitForTimeout(100);
      await page.evaluate(() => window.removeEventListener('click', (window as unknown as { __swallow: (event: Event) => void }).__swallow, true));
      await page.mouse.move(1, 1);
      await page.waitForTimeout(250);
      return held;
    };

    const check = (label: string, held: Held, reduced: boolean) => {
      const scaleRuns = held.runs.filter((r) => r.prop === 'scale');
      if (reduced) {
        // Rule 6: under reduced motion the button does not shrink at all.
        expect.soft(held.scale, `${label} (reduced motion): no shrink while pressed ${JSON.stringify(held)}`).toMatch(unscaled);
        expect.soft(scaleRuns.filter((r) => !unscaled.test(r.from) || !unscaled.test(r.to)), `${label} (reduced motion): no size change`).toEqual([]);
      } else {
        expect.soft(held.scale, `${label}: smaller while pressed ${JSON.stringify(held)}`).not.toMatch(unscaled);
        expect.soft(scaleRuns.filter((r) => r.duration > 0 && r.from !== r.to).length, `${label}: the shrink eases ${JSON.stringify(held)}`).toBeGreaterThan(0);
      }
    };

    const np = page.locator('.mw-now-playing-panel');
    const openNowPlaying = async () => {
      if (project === 'desktop') return; // docked
      await page.locator('[data-testid="mobile-mini-player"] button').first().click();
      await expect(np).toHaveAttribute('data-sheet-state', 'open', { timeout: 5_000 });
      await page.waitForTimeout(500);
    };
    const closeNowPlaying = async () => {
      if (project === 'desktop') return;
      await np.getByRole('button', { name: 'Minimize Now Playing' }).click();
      await expect(np).toHaveAttribute('data-sheet-state', 'closed', { timeout: 10_000 });
      await page.waitForTimeout(400);
    };
    const withQueue = async (fn: (queue: Locator) => Promise<void>) => {
      await openNowPlaying();
      await np.getByRole('button', { name: 'Open Queue' }).click();
      const queue = page.getByRole('dialog', { name: /Queue/i });
      await expect(queue).toBeVisible();
      await page.waitForTimeout(700);
      await fn(queue);
      await page.keyboard.press('Escape');
      await expect(queue).toBeHidden({ timeout: 5_000 });
      await closeNowPlaying();
    };
    const withMemoryEditor = async (fn: (editor: Locator) => Promise<void>) => {
      await openNowPlaying();
      await np.getByRole('button', { name: 'Track options' }).click();
      await page.getByRole('menuitem', { name: 'Add memory' }).click();
      const editor = page.getByRole('dialog', { name: /ADD MEMORY|EDIT MEMORY/i });
      await expect(editor).toBeVisible();
      await page.waitForTimeout(700);
      await editor.locator('#memory-note').fill('PR-40 press check'); // Save is disabled without a note
      await fn(editor);
      await page.keyboard.press('Escape');
      await expect(editor).toBeHidden({ timeout: 5_000 });
      await closeNowPlaying();
    };

    for (const reduced of [false, true]) {
      if (reduced) {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.waitForTimeout(300);
      }
      if (project === 'pixel') {
        // The phone press-ins that were missing: a bottom bar tab, a row and the detail page's Back text.
        const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
        check('Bottom bar tab', await press(nav.getByRole('button', { name: 'Mix', exact: true })), reduced);
        await nav.getByRole('button', { name: 'Playlists', exact: true }).click();
        const row = page.locator('.mw-content-column .mw-row').filter({ has: page.locator(':scope > .mw-row-main') }).first();
        const rowMain = row.locator(':scope > .mw-row-main');
        const rowHeld = await press(rowMain, row);
        check('Row', rowHeld, reduced);
        expect.soft(rowHeld.background, `Row: the tint shows while held ${JSON.stringify(rowHeld)}`).not.toBe(rowHeld.restingBackground);
        // Rows and Back use tap recovery: with the click stopped, pointerup still runs the action.
        // So the press may already have opened the playlist, and the Back press may already have gone back.
        // Wait for that move before tapping again: on a slow server the page is still changing, and a
        // tap on "the first row" then lands on a song of the opened playlist.
        const back = page.getByRole('button', { name: /^Back to playlists$/i }).filter({ visible: true }).first();
        const list = page.getByRole('textbox', { name: 'Filter playlists' });
        const shows = (target: typeof back) => target.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false);
        if (!(await shows(back)) && (await list.isVisible())) await rowMain.click();
        await expect(back).toBeVisible({ timeout: 5_000 });
        check('Back text button', await press(back), reduced);
        if (!(await shows(list))) await back.click();
        await expect(list).toBeVisible({ timeout: 5_000 });
        await nav.getByRole('button', { name: 'Home', exact: true }).click();
        await page.waitForTimeout(500);
        check('Mini player', await press(page.locator('[data-testid="mobile-mini-player"] button').first()), reduced);
        await withQueue(async (queue) => {
          check('Queue tab', await press(queue.getByTestId('queue-tabs').locator('button[aria-pressed="false"]')), reduced);
        });
      } else {
        await withQueue(async (queue) => {
          check('Shuffle Queue', await press(queue.getByRole('button', { name: 'Shuffle Queue' })), reduced);
          check('Clear All', await press(queue.getByRole('button', { name: 'Clear All' })), reduced);
        });
      }
      await withMemoryEditor(async (editor) => {
        check('Memory Save', await press(editor.getByRole('button', { name: 'SAVE', exact: true })), reduced);
      });
    }
  });
});
