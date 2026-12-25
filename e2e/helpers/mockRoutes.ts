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

/**
 * PR-4 (Lyrics): 25 made-up lines, so the list fills a phone screen and several lines wrap.
 * Lines 0-8 come 3 s apart (no interlude dots between them). Then a 180 s rest gives one dots row,
 * and lines 9-24 come 3 s apart again (the last at 250 s, inside the 261 s mock song). So a seek to
 * line 8 keeps it active for 180 s while the song plays, nothing moves while the check measures,
 * and the end of the list holds lines up to 16 away from the active line.
 * Line 10 is one drawn-out word, wider than a line at every checked width (550px at 24px): it must
 * wrap inside its line, not run past the right edge.
 * Line 8 has letters with stacked marks (Ẫ Ỗ Ễ Ḯ Ṍ, drawn by the app's own Quicksand font, so the
 * same in every browser). Their tops stand 2-4px above a 1.25 line box: the word-wipe must draw them.
 */
const PR4_LYRIC_TEXTS = [
  'One short line',
  'Two is a line that is long enough to wrap onto a second row',
  'Three',
  'Four is a middle sized line',
  'Five',
  'Six comes with quite a lot of words so that it needs two rows or three',
  'Seven',
  'Eight is short too',
  'Nine stays: tall marks like Ẫ Ỗ Ễ Ḯ Ṍ, and it is long enough for two rows',
  'Ten comes after the long rest',
  `Eleve${'n'.repeat(35)}`,
  'Twelve has an extraordinary number of syllables in it',
  'Thirteen',
  'Fourteen is a middle sized line',
  'Fifteen',
  'Sixteen is the long one near the end of the song',
  'Seventeen',
  'Eighteen is a middle sized line',
  'Nineteen',
  'Twenty has enough words in it to wrap onto a second row',
  'Twenty-one',
  'Twenty-two is short',
  'Twenty-three is long enough to need a second row on a phone',
  'Twenty-four',
  'Twenty-five is the last line',
];

/** The line that stays active for 180 s (see PR4_LYRIC_TEXTS). */
export const PR4_ANCHOR_LINE = 8;

export const PR4_LYRICS = {
  ...MOCK_LYRICS,
  synced: PR4_LYRIC_TEXTS.map((text, i) => ({
    timeMs: i <= PR4_ANCHOR_LINE ? 1000 + 3000 * i : 205_000 + 3000 * (i - PR4_ANCHOR_LINE - 1),
    text,
  })),
};

/** Serves PR4_LYRICS. Call it after setupMockE2ERoutes: the route added last wins. */
export async function routePr4Lyrics(page: Page) {
  await page.route('**/api/lyrics*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(PR4_LYRICS) })
  );
}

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
