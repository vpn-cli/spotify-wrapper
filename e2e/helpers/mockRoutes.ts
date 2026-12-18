import type { Page } from '@playwright/test';

const MOCK_LYRICS = {
  status: 'found',
  synced: [
    { timeMs: 0, text: 'Karma police, arrest this man' },
    { timeMs: 65000, text: 'He talks in maths, he buzzes like a fridge' },
    { timeMs: 75000, text: "He's like a detuned radio" },
    { timeMs: 85000, text: 'Karma police, arrest this girl' },
    { timeMs: 95000, text: 'Her Hitler hairdo is making me feel ill' },
    { timeMs: 105000, text: 'And we have crashed her party' },
    { timeMs: 115000, text: 'This is what you get when you mess with us' },
  ],
  plain: null,
  instrumental: false,
  source: 'lrclib',
  notFound: false,
  offsetMs: 0,
};

const DEFAULT_PALETTE = {
  vibrant: '#C2185B',
  muted: '#F48FB1',
  darkVibrant: '#880E4F',
  darkMuted: '#4A148C',
  lightVibrant: '#FCE4EC',
  lightMuted: '#F8BBD0',
  computed: {
    bg: '#FFF5F8',
    light: '#FCE4EC',
    muted: '#F48FB1',
    vibrant: '#C2185B',
    dark: '#4A1525',
    onVibrant: '#FFFFFF',
    textMuted: '#7A4254',
    surface: '#FFFFFF',
  },
};

/**
 * 8c.4 task 1: Playwright's WebKit on Windows draws without GPU compositing, so each running
 * ambient orb or note repaints the whole page (Home at about 5 fps) and clicks time out.
 * On the WebKit projects (iphone, iphone-reduced) the tests stop the ambient layer. The app is
 * unchanged: pixel keeps the layer running and checks it. A check that must see the app's own
 * ambient CSS calls restoreAmbientAnimations(page) first.
 */
async function stopAmbientOnWebKit(page: Page) {
  if (page.context().browser()?.browserType().name() !== 'webkit') return;
  await page.addInitScript(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('.mw-ambient .animate-float, .mw-ambient .animate-pulse { animation: none !important; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    (window as unknown as { __e2eAmbientStop?: CSSStyleSheet }).__e2eAmbientStop = sheet;
  });
}

export async function restoreAmbientAnimations(page: Page) {
  await page.evaluate(() => {
    const sheet = (window as unknown as { __e2eAmbientStop?: CSSStyleSheet }).__e2eAmbientStop;
    if (sheet) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
  });
}

export async function setupMockE2ERoutes(page: Page) {
  await stopAmbientOnWebKit(page);

  // Deterministic palette so PaletteBackground settles cleanly without external fetches
  await page.route('**/api/album-palette*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(DEFAULT_PALETTE),
    });
  });

  // Deterministic lyrics for Karma Police so tests don't hit external lrclib.net
  await page.route('**/api/lyrics*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_LYRICS),
    });
  });

  // Deterministic saved-track state for baseline LikeButton visuals
  await page.route('**/api/spotify/proxy/me/library/contains*', async (route) => {
    const req = route.request();
    if (req.method() !== 'GET') {
      await route.continue();
      return;
    }
    const url = new URL(req.url());
    const uris = url.searchParams.getAll('uris').flatMap((s) => s.split(',')).filter(Boolean);
    const count = Math.max(1, uris.length);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(new Array(count).fill(true)),
    });
  });
}
