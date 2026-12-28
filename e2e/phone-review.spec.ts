import { test, expect, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { PR4_ANCHOR_LINE, PR4_LYRICS, routePr4Lyrics, setupMockE2ERoutes } from './helpers/mockRoutes';
import { setupQueueMocks } from './helpers/queueMocks';
import AxeBuilder from '@axe-core/playwright';
import { generatePalette } from '../src/lib/palette';
import {
  CHECK_PALETTES,
  applyCheckPalette,
  assertNoHorizontalOverflow,
  bestDrawnContrast,
  assertNoNestedScroll,
  assertNoOverlap,
  assertZeroSeriousCriticalAxe,
  clearCheckPalette,
  contrastShot,
  findSmallTargets,
  missingInk,
  rectsOverlap,
  waitForHydration,
  waitForSheetStill,
  worstContrastOnRenderedBackground,
  type ContrastPart,
} from './helpers/layout';
import { sameElsewhere } from './helpers/devices';

function makeTrack(idx: number, name?: string) {
  const num = idx + 1;
  return {
    id: `track_pr_${num}`,
    name: name ?? `Mock Track ${num}`,
    uri: `spotify:track:track_pr_${num}`,
    duration_ms: 210000 + num * 1000,
    explicit: false,
    is_playable: true,
    artists: [{ id: 'artist_mock_1', name: 'Radiohead', uri: 'spotify:artist:artist_mock_1' }],
    album: {
      id: 'album_mock_1',
      name: 'OK Computer',
      uri: 'spotify:album:album_mock_1',
      images: [{ url: '/soundscape_ref/finalui.png', height: 640, width: 640 }],
    },
  };
}

const PLAYLIST_47_ID = 'playlist_mock_47';
const PLAYLIST_1_ID = 'playlist_mock_1_song';
const PLAYLIST_3_ALBUMS_ID = 'playlist_mock_3_albums';
const PLAYLIST_4_ALBUMS_ID = 'playlist_mock_4_albums';

async function setupPhoneReviewRoutes(page: Page) {
  await setupMockE2ERoutes(page);

  const tracks47 = Array.from({ length: 47 }, (_, i) =>
    makeTrack(i, i === 46 ? 'Song 47 Finale' : `Track Number ${i + 1}`)
  );

  const playlist47 = {
    id: PLAYLIST_47_ID,
    name: 'hooks, no snares baby — a very long playlist title for wrapping check',
    description: 'holy strides',
    collaborative: false,
    public: true,
    uri: `spotify:playlist:${PLAYLIST_47_ID}`,
    owner: { id: 'mock-user', display_name: 'Midori(VPN)' },
    images: [{ url: '/soundscape_ref/finalui.png', height: 300, width: 300 }],
    tracks: {
      href: `https://api.spotify.com/v1/playlists/${PLAYLIST_47_ID}/tracks`,
      total: 47,
    },
  };

  const playlist1 = {
    id: PLAYLIST_1_ID,
    name: 'My Playlist #37',
    description: 'Single track playlist',
    collaborative: false,
    public: true,
    uri: `spotify:playlist:${PLAYLIST_1_ID}`,
    owner: { id: 'mock-user', display_name: 'Midori(VPN)' },
    images: [{ url: '/soundscape_ref/finalui.png', height: 300, width: 300 }],
    tracks: {
      href: `https://api.spotify.com/v1/playlists/${PLAYLIST_1_ID}/tracks`,
      total: 1,
    },
  };

  const mockArtist = {
    id: 'artist_mock_1',
    name: 'Radiohead',
    uri: 'spotify:artist:artist_mock_1',
    genres: ['alternative rock', 'art rock'],
    followers: { total: 1234567 },
    images: [{ url: '/soundscape_ref/finalui.png', height: 300, width: 300 }],
  };

  const mockAlbum = {
    id: 'album_mock_1',
    name: 'OK Computer',
    uri: 'spotify:album:album_mock_1',
    album_group: 'album',
    album_type: 'album',
    release_date: '1997-05-21',
    total_tracks: 12,
    artists: [{ id: 'artist_mock_1', name: 'Radiohead' }],
    images: [{ url: '/soundscape_ref/finalui.png', height: 640, width: 640 }],
  };

  const playlist3Albums = {
    id: PLAYLIST_3_ALBUMS_ID,
    name: 'Three Albums Mix',
    description: 'Playlist with 3 distinct albums',
    collaborative: false,
    public: true,
    uri: `spotify:playlist:${PLAYLIST_3_ALBUMS_ID}`,
    owner: { id: 'mock-user', display_name: 'Midori(VPN)' },
    images: [{ url: '/soundscape_ref/finalui.png', height: 300, width: 300 }],
    tracks: {
      href: `https://api.spotify.com/v1/playlists/${PLAYLIST_3_ALBUMS_ID}/tracks`,
      total: 3,
    },
  };

  const playlist4Albums = {
    id: PLAYLIST_4_ALBUMS_ID,
    name: 'Four Albums Mix',
    description: 'Playlist with 4 distinct albums',
    collaborative: false,
    public: true,
    uri: `spotify:playlist:${PLAYLIST_4_ALBUMS_ID}`,
    owner: { id: 'mock-user', display_name: 'Midori(VPN)' },
    images: [{ url: '/soundscape_ref/finalui.png', height: 300, width: 300 }],
    tracks: {
      href: `https://api.spotify.com/v1/playlists/${PLAYLIST_4_ALBUMS_ID}/tracks`,
      total: 4,
    },
  };

  function makeAlbumTrack(idx: number, img: string) {
    return {
      ...makeTrack(idx, `Album Track ${idx + 1}`),
      id: `track_alb_${idx + 1}`,
      uri: `spotify:track:track_alb_${idx + 1}`,
      album: {
        id: `album_distinct_${idx + 1}`,
        name: `Distinct Album ${idx + 1}`,
        uri: `spotify:album:album_distinct_${idx + 1}`,
        images: [{ url: img, height: 640, width: 640 }],
      },
    };
  }

  const distinctImgs = [
    '/soundscape_ref/finalui.png',
    '/icons/nav/home.png',
    '/icons/nav/playlists.png',
    '/icons/nav/mix.png',
  ];

  await page.route('**/api/spotify/proxy/me/playlists*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [playlist47, playlist1],
        total: 2,
        limit: 50,
        offset: 0,
      }),
    });
  });

  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_3_ALBUMS_ID}`, async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(playlist3Albums) });
  });
  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_3_ALBUMS_ID}/items*`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [0, 1, 2].map((i) => ({ track: makeAlbumTrack(i, distinctImgs[i]) })),
        total: 3,
        limit: 100,
        offset: 0,
      }),
    });
  });
  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_3_ALBUMS_ID}/tracks*`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [0, 1, 2].map((i) => ({ track: makeAlbumTrack(i, distinctImgs[i]) })),
        total: 3,
        limit: 100,
        offset: 0,
      }),
    });
  });

  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_4_ALBUMS_ID}`, async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(playlist4Albums) });
  });
  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_4_ALBUMS_ID}/items*`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [0, 1, 2, 3].map((i) => ({ track: makeAlbumTrack(i, distinctImgs[i]) })),
        total: 4,
        limit: 100,
        offset: 0,
      }),
    });
  });
  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_4_ALBUMS_ID}/tracks*`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [0, 1, 2, 3].map((i) => ({ track: makeAlbumTrack(i, distinctImgs[i]) })),
        total: 4,
        limit: 100,
        offset: 0,
      }),
    });
  });

  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_47_ID}`, async (route) => {
    if (route.request().method() !== 'GET') {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(playlist47),
    });
  });

  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_47_ID}/items*`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: tracks47.map((track) => ({ track })),
        total: 47,
        limit: 100,
        offset: 0,
      }),
    });
  });

  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_47_ID}/tracks*`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: tracks47.map((track) => ({ track })),
        total: 47,
        limit: 100,
        offset: 0,
      }),
    });
  });

  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_1_ID}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(playlist1),
    });
  });

  await page.route(`**/api/spotify/proxy/playlists/${PLAYLIST_1_ID}/items*`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [{ track: tracks47[0] }],
        total: 1,
        limit: 100,
        offset: 0,
      }),
    });
  });

  await page.route('**/api/spotify/proxy/artists/artist_mock_1', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockArtist),
    });
  });

  await page.route('**/api/spotify/proxy/artists/artist_mock_1/albums*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [mockAlbum], total: 1 }),
    });
  });

  await page.route('**/api/spotify/proxy/albums/album_mock_1', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ...mockAlbum, tracks: { items: tracks47.slice(0, 12), total: 12 } }),
    });
  });

  await page.route('**/api/spotify/proxy/albums/album_mock_1/tracks*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: tracks47.slice(0, 12), total: 12 }),
    });
  });

  await page.route('**/api/spotify/proxy/search*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        tracks: { items: tracks47.slice(0, 3), total: 3 },
        albums: { items: [mockAlbum], total: 1 },
        artists: { items: [mockArtist], total: 1 },
        playlists: { items: [playlist47], total: 1 },
      }),
    });
  });
}

/**
 * Checks that measure boxes need a page that stands still: <main> enters with a spring (y 20 -> 0,
 * it overshoots) and list rows slide up in a stagger when they first render. On WebKit the spring
 * can start 3 s after load, and a box measured mid-way gets fractional edges (PR-1: 63.99994 < 64, 8c.4).
 * Still means: no entrance animation runs, and no entrance box moves across two frames.
 */
async function waitForStill(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const main = document.querySelector('main.mw-world-main');
          const items = [main, ...Array.from(document.querySelectorAll('.mw-stagger-item'))].filter(
            (el): el is Element => !!el
          );
          const boxes = () => items.map((el) => { const r = el.getBoundingClientRect(); return `${r.x},${r.y}`; }).join(' ');
          const before = boxes();
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          return {
            mainMoving: !!main && getComputedStyle(main).transform !== 'none',
            rowsMoving: items.some((el) => el.getAnimations().some((a) => a.playState === 'running')),
            boxesMoved: boxes() !== before,
          };
        }),
      { message: 'entrance animations still running', timeout: 15_000 }
    )
    .toEqual({ mainMoving: false, rowsMoving: false, boxesMoved: false });
}

/** `prepare` runs after the shared routes and before the page loads, so a route it adds wins. */
async function loadMobile(
  page: Page,
  viewport = { width: 390, height: 844 },
  prepare?: (page: Page) => Promise<void>
) {
  await page.setViewportSize(viewport);
  await setupPhoneReviewRoutes(page);
  await prepare?.(page);
  await page.goto('/');
  await waitForHydration(page);
  await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(450);
  await waitForStill(page);
}

/**
 * PR-4 (Lyrics). The synced list is the first child of `.lyrics-container`. Its rows are lyric lines
 * (they hold `.lyric-word` spans) and interlude-dots rows. Boxes are read as drawn, so the scale of
 * the active line counts.
 */
interface LyricRow {
  /** The line number, or -1 for a dots row. */
  index: number;
  isLine: boolean;
  active: boolean;
  top: number;
  bottom: number;
  textAlign: string;
  fontSize: number;
  fontWeight: string;
  /** In px; NaN for `normal`. */
  lineHeight: number;
  letterSpacing: number;
  wordSpacing: number;
  /** The left edge of each row of text (its first word). */
  rowStarts: number[];
  /** The right edge of each row of text (its last word). */
  rowEnds: number[];
  /** Layout px, without the scale of the depth. */
  layoutTop: number;
  layoutBottom: number;
  /** The depth of the line: how big it is drawn, how strong, and how soft (blur in px). */
  scale: number;
  opacity: number;
  blur: number;
  /**
   * The distance from each row of text to the next, in layout px (`offsetTop` of the first words,
   * whole pixels), so the scale of the active line and the lift of the word-wipe don't count.
   */
  rowPitches: number[];
  wordsLeft: number;
  wordsRight: number;
  overflowX: number;
  overflowY: number;
  transitionProperty: string;
  transitionDuration: string;
}

interface LyricsRead {
  /**
   * `sideways` is the scrollLeft the Lyrics box takes when it is asked to scroll to its full width:
   * how far it can scroll sideways, whatever clips its content. `scrollLeft` is its position at rest.
   */
  container: { left: number; right: number; top: number; bottom: number; sideways: number; scrollLeft: number };
  /** The list of rows. It clips sideways at its own edges, 24px inside the Lyrics box. */
  list: { left: number; right: number };
  rows: LyricRow[];
}

function readLyricRows(page: Page): Promise<LyricsRead> {
  return page.evaluate(() => {
    const container = document.querySelector('.lyrics-container')!;
    const c = container.getBoundingClientRect();
    const l = container.firstElementChild!.getBoundingClientRect();
    let lineIndex = 0;
    const rows = Array.from(container.firstElementChild!.children).map((el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      const fontSize = parseFloat(s.fontSize);
      const wordEls = Array.from(el.querySelectorAll<HTMLElement>(':scope > .lyric-word'));
      const words = wordEls.map((w) => w.getBoundingClientRect());
      const isLine = words.length > 0;
      const rowStarts: number[] = [];
      const rowEnds: number[] = [];
      const rowTops: number[] = [];
      words.forEach((w, i) => {
        if (i === 0 || Math.abs(w.top - words[i - 1].top) > fontSize / 2) {
          rowStarts.push(w.left);
          rowEnds.push(w.right);
          rowTops.push(wordEls[i].offsetTop);
        } else {
          rowEnds[rowEnds.length - 1] = w.right;
        }
      });
      const box = el as HTMLElement;
      return {
        index: isLine ? lineIndex++ : -1,
        isLine,
        active: el.classList.contains('lyric-line-active'),
        top: r.top,
        bottom: r.bottom,
        textAlign: s.textAlign,
        fontSize,
        fontWeight: s.fontWeight,
        lineHeight: parseFloat(s.lineHeight),
        letterSpacing: parseFloat(s.letterSpacing),
        wordSpacing: parseFloat(s.wordSpacing),
        rowStarts,
        rowEnds,
        layoutTop: box.offsetTop,
        layoutBottom: box.offsetTop + box.offsetHeight,
        scale: r.width / box.offsetWidth,
        opacity: parseFloat(s.opacity),
        blur: parseFloat(s.filter.match(/blur\((.+?)px\)/)?.[1] ?? '0'),
        rowPitches: rowTops.slice(1).map((top, i) => top - rowTops[i]),
        wordsLeft: isLine ? Math.min(...words.map((w) => w.left)) : NaN,
        wordsRight: isLine ? Math.max(...words.map((w) => w.right)) : NaN,
        overflowX: el.scrollWidth - el.clientWidth,
        overflowY: el.scrollHeight - el.clientHeight,
        transitionProperty: s.transitionProperty,
        transitionDuration: s.transitionDuration,
      };
    });
    // After the rows are read: push the box to its far right, read where it went, put it back.
    const scrollLeft = container.scrollLeft;
    container.scrollLeft = container.scrollWidth;
    const sideways = container.scrollLeft;
    container.scrollLeft = scrollLeft;
    return {
      container: { left: c.left, right: c.right, top: c.top, bottom: c.bottom, sideways, scrollLeft },
      list: { left: l.left, right: l.right },
      rows,
    };
  });
}

const rowName = (r: LyricRow) => (r.isLine ? `line ${r.index}${r.active ? ' (active)' : ''}` : 'dots');
const round2 = (n: number) => Math.round(n * 100) / 100;
const rowGaps = (rows: LyricRow[]) =>
  rows.slice(1).map((lower, i) => ({ upper: rows[i], lower, gap: lower.top - rows[i].bottom }));

/** Lyrics is open: its first words are drawn and the view has faded in. */
async function waitForLyricsOpen(page: Page) {
  await expect(page.locator('.lyrics-container .lyric-word').first()).toBeVisible({ timeout: 15_000 });
  await expect
    .poll(() => page.locator('[aria-label="Lyrics"]').evaluate((el) => getComputedStyle(el).opacity), {
      message: 'Lyrics has opened',
      timeout: 10_000,
    })
    .toBe('1');
}

/** A tap on a line seeks there. Then wait until that line is active and no row moves. */
async function anchorLyrics(page: Page, index: number) {
  const isActive = () =>
    page.evaluate((i) => {
      const lines = Array.from(document.querySelector('.lyrics-container')!.firstElementChild!.children).filter((el) =>
        el.querySelector(':scope > .lyric-word')
      );
      return lines[i].classList.contains('lyric-line-active');
    }, index);
  await page.evaluate((i) => {
    const lines = Array.from(document.querySelector('.lyrics-container')!.firstElementChild!.children).filter((el) =>
      el.querySelector(':scope > .lyric-word')
    );
    // A dispatched click: the line can sit outside the shown part of the list (and at opacity 0 on the
    // old code), where a pointer can't reach it. The app seeks on the click either way.
    lines[i].dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }, index);
  await expect.poll(isActive, { message: `line ${index} becomes active`, timeout: 15_000 }).toBe(true);
  await waitForLyricRowsStill(page);
}

/** No lyric row moves: every drawn row top is the same at 0, 150 and 300 ms. */
async function waitForLyricRowsStill(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const rows = Array.from(document.querySelector('.lyrics-container')!.firstElementChild!.children);
          const tops = () => rows.map((el) => Math.round(el.getBoundingClientRect().top * 10) / 10).join();
          const first = tops();
          await new Promise((done) => setTimeout(done, 150));
          const second = tops();
          await new Promise((done) => setTimeout(done, 150));
          return first === second && second === tops();
        }),
      { message: 'the lyric rows still move', timeout: 10_000 }
    )
    .toBe(true);
}

/**
 * Browses to the end of the lyrics: a 120px wheel event a frame until no row moves for 3 frames, then
 * until the rows stand still. Then a 0px wheel event every 250 ms keeps the browsing on without moving
 * the list ("Back to now" ends it 3 s after the last event), until stopBrowsingLyrics.
 * page.mouse.wheel throws in mobile WebKit, so the events are sent.
 */
async function browseLyricsToEnd(page: Page) {
  await page.evaluate(async () => {
    const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));
    const container = document.querySelector<HTMLElement>('.lyrics-container')!;
    const rows = Array.from(container.firstElementChild!.children);
    const tops = () => rows.map((el) => Math.round(el.getBoundingClientRect().top * 10) / 10).join();
    const wheel = (deltaY: number) =>
      container.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }));
    let last = tops();
    for (let k = 0, still = 0; k < 240 && still < 3; k++) {
      wheel(120);
      await frame();
      const now = tops();
      still = now === last ? still + 1 : 0;
      last = now;
    }
    (window as unknown as { __pr4Browsing?: number }).__pr4Browsing = window.setInterval(() => wheel(0), 250);
  });
  await waitForLyricRowsStill(page);
}

/** Ends the browsing of browseLyricsToEnd: a tap on the anchor line goes back to it. */
async function stopBrowsingLyrics(page: Page) {
  await page.evaluate(() => window.clearInterval((window as unknown as { __pr4Browsing?: number }).__pr4Browsing));
  await anchorLyrics(page, PR4_ANCHOR_LINE);
}

/**
 * PR-4, the look with depth. Vipin, 24 Dec 2026: "there is a depth and there is actually a blur on both
 * extremities". So the lines far from the current one are faint on purpose. What must stay readable
 * (at least 3:1 against the real background, on the pink, yellow, blue-gray and dark palettes):
 * - `next`: at rest, the line that comes next. The current line has its own check.
 * - `all`: while browsing by hand, every line, with no blur. The words under the soft edges at the top
 *   and the bottom of the list count by color, not as drawn: the edges fade them out.
 * The color at its real alpha (color alpha x every opacity up to
 * <html>) is mixed over each pixel drawn behind it. A blur or a mask would change the drawn text, so
 * none may apply. Lines that show in part count, with the box cut to the Lyrics edges.
 * And as drawn: every inactive word fully on the screen has a pixel at 3:1 or more against the same
 * pixel with the text gone, so anything drawn over the text (an overlay, a fade) counts too.
 */
async function expectInactiveLinesReadable(page: Page, state: string, which: 'next' | 'all') {
  for (const [n, palette] of CHECK_PALETTES.entries()) {
    await applyCheckPalette(page, palette.base);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const shown = await page.evaluate((only) => {
      const container = document.querySelector('.lyrics-container')!;
      const c = container.getBoundingClientRect();
      // The soft edges lie over the list. Between them nothing may cover a word.
      const view = container.closest('[aria-label="Lyrics"]')!;
      const clearTop = view.querySelector('.lyrics-edge-top')!.getBoundingClientRect().bottom;
      const clearBottom = view.querySelector('.lyrics-edge-bottom')!.getBoundingClientRect().top;
      const lines = Array.from(container.firstElementChild!.children).filter((el) => !!el.querySelector(':scope > .lyric-word'));
      const parts: Array<ContrastPart & { effects: string[] }> = [];
      const words: Array<{ label: string; box: { x: number; y: number; width: number; height: number } }> = [];
      const activeIndex = lines.findIndex((line) => line.classList.contains('lyric-line-active'));
      lines.forEach((line, index) => {
        if (index === activeIndex || (only === 'next' && index !== activeIndex + 1)) return;
        const r = line.getBoundingClientRect();
        const top = Math.max(r.top, c.top);
        const bottom = Math.min(r.bottom, c.bottom);
        if (bottom - top < 1) return;
        const word = line.querySelector(':scope > .lyric-word')!;
        const ws = getComputedStyle(word);
        let opacity = 1;
        const effects: string[] = [];
        for (let node: Element | null = word; node; node = node.parentElement) {
          const s = getComputedStyle(node);
          opacity *= parseFloat(s.opacity);
          if (s.filter !== 'none') effects.push(`filter ${s.filter}`);
          const mask = s.maskImage || s.webkitMaskImage;
          if (mask && mask !== 'none') {
            effects.push(`mask on ${node.classList.contains('lyrics-container') ? '.lyrics-container' : node.tagName.toLowerCase()}`);
          }
        }
        parts.push({
          label: `line ${index}`,
          box: { x: r.left, y: top, width: r.width, height: bottom - top },
          color: ws.webkitTextFillColor || ws.color,
          opacity,
          effects,
        });
        line.querySelectorAll(':scope > .lyric-word').forEach((el) => {
          const w = el.getBoundingClientRect();
          if (w.width < 1 || w.top < clearTop - 0.5 || w.bottom > clearBottom + 0.5) return;
          words.push({ label: `line ${index} "${el.textContent}"`, box: { x: w.left, y: w.top, width: w.width, height: w.height } });
        });
        line.setAttribute('data-pr4-measured', '');
      });
      return { clip: { x: c.left, y: c.top, width: c.width, height: c.height }, parts, words };
    }, which);
    const drawn = await contrastShot(page, shown.clip);
    // The measured text goes transparent by one style rule, so the app's own styles stay as they are.
    await page.evaluate(() => {
      const style = document.createElement('style');
      style.id = 'pr4-transparent-text';
      style.textContent =
        '[data-pr4-measured], [data-pr4-measured] .lyric-word { color: transparent !important; -webkit-text-fill-color: transparent !important; }';
      document.head.append(style);
    });
    const background = await contrastShot(page, shown.clip);
    if (which === 'next') {
      expect(shown.parts.length, `${state}, ${palette.name}: the next line is on the screen`).toBe(1);
    } else {
      expect(shown.parts.length, `${state}, ${palette.name}: at least 4 inactive lines on the screen`).toBeGreaterThanOrEqual(4);
    }
    if (n === 0 && which === 'all') {
      expect
        .soft(
          shown.parts.filter((p) => p.effects.length > 0).map((p) => `${p.label}: ${p.effects.join(', ')}`),
          `${state}: inactive lines have no blur and no mask`
        )
        .toEqual([]);
    }
    const worst = await worstContrastOnRenderedBackground(page, background, shown.parts);
    const best = await bestDrawnContrast(page, drawn, background, shown.words);
    await page.evaluate(() => {
      document.getElementById('pr4-transparent-text')?.remove();
      document.querySelectorAll('[data-pr4-measured]').forEach((el) => el.removeAttribute('data-pr4-measured'));
    });
    expect
      .soft(
        worst
          .filter((w) => !(w.worst >= 3))
          .map((w) => {
            const part = shown.parts.find((p) => p.label === w.label)!;
            return `${w.label}: ${round2(w.worst)} (${part.color}, opacity ${round2(part.opacity)})`;
          }),
        `${state}, ${palette.name}: ${which === 'next' ? 'the next line' : 'every inactive line'} has at least 3:1`
      )
      .toEqual([]);
    const wordsNeeded = which === 'next' ? 1 : 8;
    expect(shown.words.length, `${state}, ${palette.name}: at least ${wordsNeeded} of the words clear of the soft edges`).toBeGreaterThanOrEqual(wordsNeeded);
    expect
      .soft(
        best.filter((b) => !(b.best >= 3)).map((b) => `${b.label}: ${round2(b.best)}`),
        `${state}, ${palette.name}: every word clear of the soft edges is drawn at 3:1 or more (whatever is drawn over it counts)`
      )
      .toEqual([]);
  }
  await clearCheckPalette(page);
}

/**
 * PR-4 on one read of the rows: centred with at least 24px on both sides, line height, weight and size,
 * and the gap between rows. `phone`: the text is about 24px.
 */
function expectLyricsLayout({ container, list, rows }: LyricsRead, label: string, phone: boolean) {
  const lines = rows.filter((r) => r.isLine);

  // Centred: every row of text, wrapped rows too, has its middle on the middle of the list.
  expect
    .soft(lines.filter((r) => r.textAlign !== 'center').map((r) => `${rowName(r)}: ${r.textAlign}`), `${label}: every line has text-align center`)
    .toEqual([]);
  const middle = (list.left + list.right) / 2;
  expect
    .soft(
      lines.flatMap((r) =>
        r.rowStarts
          .map((x, i) => round2((x + r.rowEnds[i]) / 2 - middle))
          .filter((off) => Math.abs(off) > 1)
          .map((off) => `${rowName(r)}: ${off}px off`)
      ),
      `${label}: every row of text is centred`
    )
    .toEqual([]);
  expect
    .soft(
      round2(Math.min(...lines.map((r) => r.wordsLeft)) - container.left),
      `${label}: the text starts at least 24px from the left edge`
    )
    .toBeGreaterThanOrEqual(23.5);
  expect
    .soft(
      round2(container.right - Math.max(...lines.map((r) => r.wordsRight))),
      `${label}: the text ends at least 24px before the right edge`
    )
    .toBeGreaterThanOrEqual(23.5);
  // A blur paints past the box of its line. It must not make the Lyrics box scrollable sideways:
  // a click there would scroll it and move the text off its middle.
  expect
    .soft(container.sideways, `${label}: the Lyrics box can't scroll sideways (scrollLeft after a push to its full width)`)
    .toBeLessThanOrEqual(1);
  expect.soft(container.scrollLeft, `${label}: the Lyrics box is not scrolled sideways`).toBe(0);

  // Line height 1.3x the font size or less (`normal` fails).
  expect
    .soft(
      lines.filter((r) => !(r.lineHeight / r.fontSize <= 1.301)).map((r) => `${rowName(r)}: ${round2(r.lineHeight / r.fontSize)}`),
      `${label}: line height is 1.3x the font size or less`
    )
    .toEqual([]);
  // The same as laid out inside a wrapped line: padding or a line height of the words can't add space.
  // offsetTop is in whole pixels, so 1px of slack.
  expect(lines.some((r) => r.rowPitches.length > 0), `${label}: at least one line wraps`).toBe(true);
  expect
    .soft(
      lines.flatMap((r) =>
        r.rowPitches.filter((p) => p > 1.3 * r.fontSize + 1).map((p) => `${rowName(r)}: ${p}px (${round2(p / r.fontSize)}x)`)
      ),
      `${label}: the rows of text inside a line are 1.3x the font size apart or less`
    )
    .toEqual([]);

  // 8d task 4: weight 700 on every line and one size, so nothing reflows when the active line changes.
  expect.soft([...new Set(lines.map((r) => r.fontWeight))], `${label}: every line has weight 700`).toEqual(['700']);
  const sizes = [...new Set(lines.map((r) => r.fontSize))];
  expect.soft(sizes, `${label}: one font size on every line`).toHaveLength(1);
  if (phone) expect.soft(Math.abs(sizes[0] - 24), `${label}: the size is about 24px (${sizes[0]}px)`).toBeLessThanOrEqual(2);

  // 16px between lyric rows on phones and 20px on computers, as laid out, next to the dots row too. The
  // depth draws the other lines smaller, so as drawn the gap is never less than that.
  const wanted = phone ? 16 : 20;
  const gaps = rowGaps(rows);
  expect(gaps.filter((g) => g.upper.isLine && g.lower.isLine).length, `${label}: at least 10 pairs of lines`).toBeGreaterThanOrEqual(10);
  const activeAt = rows.findIndex((r) => r.active);
  expect(activeAt > 0 && activeAt < rows.length - 1, `${label}: the active line has a row above and below`).toBe(true);
  const dotsAt = rows.findIndex((r) => !r.isLine);
  expect(dotsAt > 0 && dotsAt < rows.length - 1, `${label}: the dots row has a row above and below`).toBe(true);
  expect
    .soft(
      gaps
        .filter((g) => Math.abs(g.lower.layoutTop - g.upper.layoutBottom - wanted) > 1 || g.gap < wanted - 1)
        .map((g) => `${rowName(g.upper)} / ${rowName(g.lower)}: ${g.lower.layoutTop - g.upper.layoutBottom}, drawn ${round2(g.gap)}`),
      `${label}: ${wanted}px between lyric lines`
    )
    .toEqual([]);
}

/**
 * The depth of the lyrics (Vipin, 24 Dec 2026): the current line is drawn sharp, in full strength and
 * biggest. Each of the 5 steps away from it, up and down, is softer and smaller, and never stronger.
 */
function expectLyricsDepth({ rows }: LyricsRead, label: string) {
  const lines = rows.filter((r) => r.isLine);
  const active = lines.findIndex((r) => r.active);
  const depthOf = (r: LyricRow) => ({ scale: round2(r.scale), opacity: r.opacity, blur: r.blur });
  expect.soft(depthOf(lines[active]), `${label}: the current line is sharp, strong and biggest`).toEqual({ scale: 1, opacity: 1, blur: 0 });
  for (const side of [-1, 1]) {
    for (let step = 1; step <= 5; step++) {
      const near = lines[active + side * (step - 1)];
      const far = lines[active + side * step];
      const name = `${label}: ${rowName(far)} against ${rowName(near)}`;
      expect.soft(far.blur, `${name}, softer`).toBeGreaterThan(near.blur);
      expect.soft(far.scale, `${name}, smaller`).toBeLessThan(near.scale);
      expect.soft(far.opacity, `${name}, not stronger`).toBeLessThanOrEqual(near.opacity);
    }
  }
}

/** WCAG 1.4.12: with line height 1.5, letter spacing 0.12em and word spacing 0.16em forced, nothing overlaps or is cut. */
async function expectForcedSpacingFits(page: Page, label: string) {
  const forced = await page.addStyleTag({
    content: '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }',
  });
  await anchorLyrics(page, PR4_ANCHOR_LINE);
  // The forced spacing makes the app place the list again. On a slow machine that starts after the rows
  // stood still for a moment: rows up to 12 away glide, and rows further away jump, so they overlap
  // until the glide ends. Read again until the rows are in place; an overlap that stays still fails.
  const overlaps = (read: LyricsRead) =>
    rowGaps(read.rows).filter((g) => g.gap < -0.5).map((g) => `${rowName(g.upper)} / ${rowName(g.lower)}: ${round2(g.gap)}`);
  let read = await readLyricRows(page);
  for (const end = Date.now() + 5_000; overlaps(read).length > 0 && Date.now() < end; ) {
    await waitForLyricRowsStill(page);
    read = await readLyricRows(page);
  }
  const { list, rows } = read;
  const lines = rows.filter((r) => r.isLine);
  expect(
    lines
      .filter(
        (r) =>
          Math.abs(r.lineHeight / r.fontSize - 1.5) > 0.01 ||
          Math.abs(r.letterSpacing - 0.12 * r.fontSize) > 0.05 ||
          Math.abs(r.wordSpacing - 0.16 * r.fontSize) > 0.05
      )
      .map(rowName),
    `${label}, 1.4.12: the forced spacing applies to every line`
  ).toEqual([]);
  expect
    .soft(overlaps(read), `${label}, 1.4.12: no two lines overlap`)
    .toEqual([]);
  // The list clips at its own edges, so a word drawn past them is cut. The words are read as drawn
  // (the scale of the active line counts); the line's own overflow is in layout px.
  expect
    .soft(
      lines
        .filter((r) => r.wordsLeft < list.left - 0.5 || r.wordsRight > list.right + 0.5 || r.overflowX > 1 || r.overflowY > 1)
        .map((r) => `${rowName(r)}: words ${round2(r.wordsLeft)}-${round2(r.wordsRight)}, overflow ${r.overflowX}x${r.overflowY}`),
      `${label}, 1.4.12: no line is clipped (the list spans ${round2(list.left)}-${round2(list.right)})`
    )
    .toEqual([]);
  await forced.evaluate((el) => (el as Element).remove());
  await anchorLyrics(page, PR4_ANCHOR_LINE);
}

/**
 * 8d task 4: the active line keeps the word-wipe, and no line is clipped. The wipe paints the text
 * only inside each word box (`background-clip: text`), and the anchor line has letters whose marks
 * stand above a 1.25 line box (PR4_LYRICS). Sung to its end (`animations: 'disabled'`), the wiped line
 * must draw every pixel that the same line draws as plain text in --color-dark.
 */
async function expectActiveLineDrawnInFull(page: Page, label: string) {
  await page.evaluate(() => document.fonts.ready);
  const clip = await page.evaluate(() => {
    const line = document.querySelector('.lyric-line-active')!;
    const c = document.querySelector('.lyrics-container')!.getBoundingClientRect();
    const r = line.getBoundingClientRect();
    const half = parseFloat(getComputedStyle(line).fontSize) / 2;
    const top = Math.max(c.top, r.top - half);
    return { x: c.left, y: top, width: c.width, height: Math.min(c.bottom, r.bottom + half) - top };
  });
  const wiped = await contrastShot(page, clip);
  const plain = await page.addStyleTag({
    content:
      '.lyric-line-active .lyric-word { background: none !important; color: var(--color-dark) !important; -webkit-text-fill-color: var(--color-dark) !important; }',
  });
  const plainText = await contrastShot(page, clip);
  await plain.evaluate((el) => (el as Element).remove());
  const gone = await page.addStyleTag({
    content:
      '.lyric-line-active, .lyric-line-active .lyric-word { background: none !important; color: transparent !important; -webkit-text-fill-color: transparent !important; }',
  });
  const empty = await contrastShot(page, clip);
  await gone.evaluate((el) => (el as Element).remove());
  const ink = await missingInk(page, wiped, plainText, empty);
  expect(ink.reference, `${label}: the active line draws text`).toBeGreaterThan(500);
  // Edge pixels can blend differently through the wipe: a few may count, never a whole band.
  expect
    .soft(
      ink.missing,
      `${label}: the word-wipe draws every glyph of the active line (text pixels left out, of ${ink.reference}; rows ${ink.rows.join(', ')} of the shot)`
    )
    .toBeLessThanOrEqual(Math.ceil(ink.reference * 0.002));
}

/** 8c.4 task 5: the detail header cover is clamp(96px, min(42vw, 100svh − 620px), 160px). */
function expectedDetailCover(width: number, height: number): number {
  return Math.min(160, Math.max(96, Math.min(width * 0.42, height - 620)));
}

test.describe('Phase 8a Phone Review Checks', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone' && testInfo.project.name !== 'pixel',
      'Phone review checks run on iphone and pixel projects'
    );
  });

  test('PR-1 Home rows in boxes @phone-review', async ({ page }) => {
    await loadMobile(page);

    const recentSection = page.locator('section').filter({ hasText: 'Recently Played' }).first();
    await expect(recentSection).toBeVisible();

    const rows = recentSection.locator('[data-testid="mobile-list-row"]');
    await expect(rows.first()).toBeVisible({ timeout: 10_000 });
    // The rows render after loadMobile returns, so their slide-up may still run.
    await waitForStill(page);
    const count = await rows.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const row = rows.nth(i);
      const metrics = await row.evaluate((el) => {
        const s = window.getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const trailingBtns = Array.from(el.querySelectorAll('button')).filter(
          (b) => !b.classList.contains('mw-row-main')
        );
        const trailingRect = trailingBtns[0]?.getBoundingClientRect();
        return {
          borderTopWidth: parseFloat(s.borderTopWidth),
          borderBottomWidth: parseFloat(s.borderBottomWidth),
          borderLeftWidth: parseFloat(s.borderLeftWidth),
          borderRightWidth: parseFloat(s.borderRightWidth),
          backgroundColor: s.backgroundColor,
          height: r.height,
          trailingCount: trailingBtns.length,
          trailingW: trailingRect?.width ?? 0,
          trailingH: trailingRect?.height ?? 0,
        };
      });

      expect(metrics.borderTopWidth).toBe(0);
      expect(metrics.borderBottomWidth).toBe(0);
      expect(metrics.borderLeftWidth).toBe(0);
      expect(metrics.borderRightWidth).toBe(0);
      expect(metrics.backgroundColor).toBe('rgba(0, 0, 0, 0)');
      expect(metrics.height).toBeGreaterThanOrEqual(64);
      expect(metrics.height).toBeLessThanOrEqual(72);
      expect(metrics.trailingCount).toBe(2);
      expect(metrics.trailingW).toBeGreaterThanOrEqual(43.9);
      expect(metrics.trailingH).toBeGreaterThanOrEqual(43.9);
    }
  });

  // v33 (round 3, 23 Dec 2026): the playlists are a sticker shelf. Before v33 each playlist was a tile
  // in the style of the four top tiles; Vipin approved the shelf ("ok i like this") and the new PR-3 row.
  test('PR-3 More drawer playlists @phone-review', async ({ page }) => {
    await loadMobile(page);

    await page.getByRole('navigation', { name: 'Mobile Navigation' }).getByRole('button', { name: 'More', exact: true }).click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible({ timeout: 5_000 });
    await expect(drawer.getByRole('heading', { name: 'Your playlists' })).toBeVisible();

    const playlistCards = drawer.locator('[data-testid="more-playlist-tile"]');
    await expect(playlistCards.first()).toBeVisible({ timeout: 5_000 });
    const newCard = drawer.getByRole('button', { name: /New playlist/i });
    await expect(newCard).toBeVisible();

    await expect(async () => {
      const facts = await drawer.evaluate((dialog) => {
        const cards = Array.from(dialog.querySelectorAll<HTMLElement>('[data-testid="more-playlist-tile"]'));
        const shelf = cards[0]?.parentElement;
        const items = shelf ? Array.from(shelf.children) as HTMLElement[] : [];
        const card = (el: HTMLElement) => {
          const s = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return {
            label: el.getAttribute('aria-label') ?? (el.textContent ?? '').trim(),
            sticker: el.classList.contains('mw-card') && el.classList.contains('mw-sticker-card'),
            stickerCover: !!el.querySelector('[data-sticker-shadow]'),
            background: s.backgroundColor,
            borderWidth: s.borderTopWidth,
            width: r.width,
            height: r.height,
            text: (el.textContent ?? '').trim(),
          };
        };
        const logout = Array.from(dialog.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === 'Logout');
        const title = Array.from(dialog.querySelectorAll('h3')).find((h) => (h.textContent ?? '').trim() === 'Your playlists');
        const lr = logout?.getBoundingClientRect();
        return {
          shelfOverflowX: shelf ? getComputedStyle(shelf).overflowX : '',
          itemTops: items.map((el) => Math.round(el.getBoundingClientRect().top)),
          items: items.map(card),
          playlistCount: cards.length,
          pageFits: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          dialogFits: (dialog as HTMLElement).scrollWidth <= (dialog as HTMLElement).clientWidth,
          logout: logout && lr
            ? {
                height: lr.height,
                round: parseFloat(getComputedStyle(logout).borderTopLeftRadius) >= lr.height / 2 - 0.5,
                color: getComputedStyle(logout).color,
                belowShelf: !!shelf && lr.top >= shelf.getBoundingClientRect().bottom - 0.5,
              }
            : null,
          titleColor: title ? getComputedStyle(title).color : '',
        };
      });

      // One row that scrolls sideways; the page and the drawer don't.
      expect(facts.shelfOverflowX, 'the shelf scrolls sideways').toBe('auto');
      expect(new Set(facts.itemTops).size, 'all cards in one row').toBe(1);
      expect(facts.pageFits, 'the page does not scroll sideways').toBe(true);
      expect(facts.dialogFits, 'the drawer does not scroll sideways').toBe(true);

      // "New playlist" first, then every playlist.
      expect(facts.items.length).toBe(facts.playlistCount + 1);
      expect(facts.items[0].label).toMatch(/New playlist/i);
      for (const [i, item] of facts.items.entries()) {
        expect(item.sticker, `card ${i}: the Home sticker card`).toBe(true);
        expect(item.stickerCover, `card ${i}: a sticker cover`).toBe(true);
        expect(item.background, `card ${i}: no card box`).toBe('rgba(0, 0, 0, 0)');
        expect(item.borderWidth, `card ${i}: no border`).toBe('0px');
        expect(item.width, `card ${i}: at least 104px wide`).toBeGreaterThanOrEqual(103.5);
        expect(item.height, `card ${i}: at least 44px to tap`).toBeGreaterThanOrEqual(44);
        if (i > 0) expect(item.text, `card ${i}: name and song count`).toMatch(/\S.*\d+ songs?$/);
      }

      // Logout: a round pill under the row, in the ink color of the title.
      expect(facts.logout, 'Logout').not.toBeNull();
      expect(facts.logout!.height).toBeGreaterThanOrEqual(44);
      expect(facts.logout!.round, 'Logout is a pill').toBe(true);
      expect(facts.logout!.belowShelf, 'Logout is under the row').toBe(true);
      expect(facts.logout!.color, 'Logout text is ink, not pink').toBe(facts.titleColor);
    }).toPass({ timeout: 3000 });
  });

  test('PR-7 Mix overflow @phone-review', async ({ page }) => {
    // 3 widths x 6 screens, each waiting for its move to end: 21-29s on WebKit, over 30s on a cold first page.
    test.slow();
    // Count running view transitions. On phones Back runs one (task 6). A viewport resize during it
    // makes Chromium abort it, and React 19.3 reports that abort as an uncaught error (its ignore list
    // misses Chromium's message "...invalid state. Viewport size changed"). The Next dev overlay then
    // covers the Home tab. So each width change waits for the transition to end.
    await page.addInitScript(() => {
      const original = document.startViewTransition?.bind(document);
      if (!original) return;
      const w = window as unknown as { __mwVtRunning: number };
      w.__mwVtRunning = 0;
      document.startViewTransition = ((arg?: unknown) => {
        const vt = original(arg as Parameters<typeof original>[0]);
        w.__mwVtRunning++;
        const done = () => { w.__mwVtRunning--; };
        vt.finished.then(done, done);
        return vt;
      }) as typeof document.startViewTransition;
    });
    await loadMobile(page);
    const widths = [360, 390, 412];
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    // The tab slide (8px from the side) must never let the page scroll sideways.
    expect(await page.locator('.mw-content-column').evaluate((el) => getComputedStyle(el).overflowX), 'column overflow-x').toBe('hidden');

    for (const width of widths) {
      await page.setViewportSize({ width, height: 844 });

      // Home
      await nav.getByRole('button', { name: 'Home' }).click();
      await expect(page.getByText('Continue Listening').first()).toBeVisible();
      await assertNoHorizontalOverflow(page, `Home @ ${width}px`);

      // Playlists
      await nav.getByRole('button', { name: 'Playlists' }).click();
      await expect(page.locator('#playlist-filter')).toBeVisible({ timeout: 10_000 });
      await assertNoHorizontalOverflow(page, `Playlists @ ${width}px`);

      // Mix
      await nav.getByRole('button', { name: 'Mix' }).click();
      await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
      await assertNoHorizontalOverflow(page, `Mix @ ${width}px`);

      // Check Mix song title width >= 50% of row width and <= 2 trailing buttons (Add to queue, More)
      const mixRowChecks = await page.locator('[data-testid="mobile-list-row"]').evaluateAll((rows) =>
        rows.slice(0, 10).map((row) => {
          const rowRect = row.getBoundingClientRect();
          const titleEl = row.querySelector<HTMLElement>('[data-testid="row-title"]');
          const titleRect = titleEl?.getBoundingClientRect();
          const trailingBtns = Array.from(row.querySelectorAll('button')).filter(
            (b) => !b.classList.contains('mw-row-main')
          );
          return {
            rowW: rowRect.width,
            titleW: titleRect?.width ?? 0,
            trailingCount: trailingBtns.length,
          };
        })
      );
      expect(mixRowChecks.length).toBeGreaterThan(0);
      for (const r of mixRowChecks) {
        expect(r.titleW).toBeGreaterThanOrEqual(r.rowW * 0.5);
        expect(r.trailingCount).toBeLessThanOrEqual(2);
      }

      // Memories
      await nav.getByRole('button', { name: 'Memories' }).click();
      await assertNoHorizontalOverflow(page, `Memories @ ${width}px`);

      // Playlist detail
      await nav.getByRole('button', { name: 'Playlists' }).click();
      await page.locator('.mw-content-column').getByText(/hooks, no snares baby/i).first().click();
      await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });
      await assertNoHorizontalOverflow(page, `PlaylistDetail @ ${width}px`);
      await page.getByRole('button', { name: /Back to Playlists/i }).click();
      // The list comes back inside the transition's update, so the transition has started by now.
      await expect(page.locator('#playlist-filter')).toBeVisible({ timeout: 10_000 });
      await expect
        .poll(() => page.evaluate(() => (window as unknown as { __mwVtRunning?: number }).__mwVtRunning ?? 0), { timeout: 5_000 })
        .toBe(0);
    }
  });

  test('PR-8 Mix top @phone-review', async ({ page }) => {
    await loadMobile(page);
    await page.getByRole('navigation', { name: 'Mobile Navigation' }).getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });

    const contentCol = page.locator('.mw-content-column');
    await assertNoNestedScroll(contentCol, 'Mix tab');

    // Daily Birthday Mix section must have no border or own background
    const mixHeaderSection = contentCol.locator('section').filter({ hasText: 'Daily Birthday Mix' }).first();
    const sectionStyle = await mixHeaderSection.evaluate((el) => {
      const s = window.getComputedStyle(el);
      return {
        borderTopWidth: parseFloat(s.borderTopWidth),
        backgroundColor: s.backgroundColor,
      };
    });
    expect(sectionStyle.borderTopWidth).toBe(0);
    expect(sectionStyle.backgroundColor).toBe('rgba(0, 0, 0, 0)');

    // Search field placeholder fits inside field inner width
    const mixSearch = page.getByPlaceholder(/Search tracks or artists/i);
    await expect(mixSearch).toBeVisible();
    const fit = await mixSearch.evaluate((input) => {
      const el = input as HTMLInputElement;
      const s = window.getComputedStyle(el);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      ctx.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      const textWidth = ctx.measureText(el.placeholder).width;
      const innerWidth =
        el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      return { textWidth, innerWidth };
    });
    expect(fit.textWidth).toBeLessThan(fit.innerWidth);
  });

  test('PR-9 Playlists tab @phone-review', async ({ page }) => {
    await loadMobile(page);
    await page.getByRole('navigation', { name: 'Mobile Navigation' }).getByRole('button', { name: 'Playlists' }).click();

    const headerSearch = page.locator('#global-search');
    const filterInput = page.locator('#playlist-filter');
    const newBtn = page.getByRole('button', { name: /NEW/i });
    await expect(filterInput).toBeVisible();
    await expect(newBtn).toBeVisible();

    const [hBox, fBox, nBox] = await Promise.all([
      headerSearch.evaluate((el) => ({
        r: window.getComputedStyle(el).borderRadius,
        h: Math.round(el.getBoundingClientRect().height),
      })),
      filterInput.evaluate((el) => ({
        r: window.getComputedStyle(el).borderRadius,
        h: Math.round(el.getBoundingClientRect().height),
      })),
      newBtn.evaluate((el) => ({
        r: window.getComputedStyle(el).borderRadius,
        h: Math.round(el.getBoundingClientRect().height),
      })),
    ]);

    expect(fBox.r).toBe(hBox.r);
    expect(nBox.r).toBe(hBox.r);
    expect(Math.abs(fBox.h - hBox.h)).toBeLessThanOrEqual(2);
    expect(Math.abs(nBox.h - hBox.h)).toBeLessThanOrEqual(2);

    // No row subtitle contains "Playlist •"
    const contentCol = page.locator('.mw-content-column');
    await expect(contentCol).not.toContainText('Playlist •');

    // Gap between controls and first row <= 24px
    const controlsRow = filterInput.locator('..');
    const firstRow = contentCol.locator('[data-playlist-row-id]').first();
    await expect(firstRow).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(350);
    const controlsRect = await controlsRow.boundingBox();
    const firstRowRect = await firstRow.boundingBox();
    expect(controlsRect).not.toBeNull();
    expect(firstRowRect).not.toBeNull();
    if (controlsRect && firstRowRect) {
      const gap = firstRowRect.y - (controlsRect.y + controlsRect.height);
      expect(gap).toBeLessThanOrEqual(24);
    }
  });

  test('PR-10 Playlist songs missing @phone-review', async ({ page }) => {
    await loadMobile(page);
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    await nav.getByRole('button', { name: 'Playlists' }).click();

    await page.locator('.mw-content-column').getByText(/hooks, no snares baby/i).first().click();
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });

    const contentCol = page.locator('.mw-content-column');
    await assertNoNestedScroll(contentCol, 'PlaylistDetail');

    // At least one song row visible without scrolling
    const firstTrack = contentCol.getByText('Track Number 1').first();
    await expect(firstTrack).toBeVisible();
    const firstBox = await firstTrack.boundingBox();
    expect(firstBox).not.toBeNull();
    expect(firstBox!.y).toBeLessThan(844);

    // Scrolling to the end shows song 47
    const track47 = contentCol.getByText('Song 47 Finale').first();
    await track47.scrollIntoViewIfNeeded();
    await expect(track47).toBeVisible();

    // Title shows up to 2 lines (not single-line truncate)
    await contentCol.evaluate((el) => { el.scrollTop = 0; });
    const titleClamp = await contentCol.locator('h1').evaluate((el) => {
      const s = window.getComputedStyle(el);
      return {
        whiteSpace: s.whiteSpace,
        webkitLineClamp: s.webkitLineClamp,
      };
    });
    expect(titleClamp).toEqual({ whiteSpace: 'normal', webkitLineClamp: '2' });

    // Delete is NOT in the main actions row; it is in the ⋯ menu and keeps its confirmation
    await expect(contentCol.getByRole('button', { name: 'Delete Playlist' })).toHaveCount(0);
    const moreActionsBtn = contentCol.getByRole('button', { name: /Playlist actions|More options/i });
    await expect(moreActionsBtn).toBeVisible();
    await moreActionsBtn.click();
    const deleteMenuItem = page.getByRole('button', { name: /Delete Playlist/i });
    await expect(deleteMenuItem).toBeVisible();
    await deleteMenuItem.click();
    await expect(page.getByRole('dialog')).toBeVisible();

    // Close delete confirmation
    await page.getByRole('button', { name: 'Cancel' }).click();

    // Check Album, Artist, Vibe detail pages for visible songs & no nested scroll
    const searchInput = page.getByPlaceholder(/Search/i).first();
    await searchInput.fill('OK Computer');
    await searchInput.press('Enter');
    await contentCol.getByRole('button', { name: /OK Computer/i }).first().click();
    await expect(page.getByRole('button', { name: /Back/i }).first()).toBeVisible({ timeout: 10_000 });
    await assertNoNestedScroll(contentCol, 'AlbumDetail');
    const albumTrack1 = contentCol.getByText('Track Number 1').first();
    await expect(albumTrack1).toBeVisible();
    expect((await albumTrack1.boundingBox())!.y).toBeLessThan(844);
    const albumH1 = await contentCol.locator('h1').evaluate((el) => window.getComputedStyle(el).whiteSpace);
    expect(albumH1).not.toBe('nowrap');

    await searchInput.fill('Radiohead');
    await searchInput.press('Enter');
    await contentCol.getByRole('button', { name: /Open artist Radiohead/i }).first().click();
    await expect(page.getByRole('button', { name: /Back/i }).first()).toBeVisible({ timeout: 10_000 });
    await assertNoNestedScroll(contentCol, 'ArtistDetail');
    const artistH1 = await contentCol.locator('h1').evaluate((el) => window.getComputedStyle(el).whiteSpace);
    expect(artistH1).not.toBe('nowrap');

    await nav.getByRole('button', { name: 'More' }).click();
    await page.getByRole('button', { name: /Vibes Genres/i }).click();
    await expect(page.getByText('Your top vibes')).toBeVisible({ timeout: 10_000 });
    await contentCol.getByRole('button', { name: /Open vibe/i }).first().click();
    await expect(page.getByRole('button', { name: /Back to Vibes/i })).toBeVisible({ timeout: 10_000 });
    await assertNoNestedScroll(contentCol, 'VibeDetail');
  });

  test('PR-plural no 1 tracks or 1 songs @phone-review', async ({ page }) => {
    await loadMobile(page);
    await page.getByRole('navigation', { name: 'Mobile Navigation' }).getByRole('button', { name: 'Playlists' }).click();
    await expect(page.locator('.mw-content-column').getByText('My Playlist #37')).toBeVisible({ timeout: 10_000 });

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/\b1\s+(tracks|songs)\b/i);
  });

  test('PR-targets small controls @phone-review', async ({ page }) => {
    await loadMobile(page);
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });

    const checkScreen = async (label: string) => {
      const small = await findSmallTargets(page);
      expect(small, `${label}: controls smaller than 44x44: ${JSON.stringify(small)}`).toEqual([]);
    };

    await checkScreen('Home');

    await nav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    await checkScreen('Mix');

    await nav.getByRole('button', { name: 'Playlists' }).click();
    await expect(page.getByPlaceholder('Filter playlists...')).toBeVisible();
    await checkScreen('Playlists');

    await page.locator('.mw-content-column').getByText(/hooks, no snares baby/i).first().click();
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });
    await checkScreen('PlaylistDetail');

    await nav.getByRole('button', { name: 'More' }).click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 5_000 });
    await checkScreen('MoreDrawer');
  });

  test('PR-axe accessibility @phone-review', async ({ page }) => {
    await loadMobile(page);
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });

    await assertZeroSeriousCriticalAxe(page, 'Home');

    await nav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(600);
    await assertZeroSeriousCriticalAxe(page, 'Mix');

    await nav.getByRole('button', { name: 'Playlists' }).click();
    await expect(page.locator('#playlist-filter')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(600);
    await assertZeroSeriousCriticalAxe(page, 'Playlists');

    await page.locator('.mw-content-column').getByText(/hooks, no snares baby/i).first().click();
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(600);
    await assertZeroSeriousCriticalAxe(page, 'PlaylistDetail');

    await nav.getByRole('button', { name: 'More' }).click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 5_000 });
    await page.waitForTimeout(500);
    await assertZeroSeriousCriticalAxe(page, 'MoreDrawer');
  });
});

test.describe('Phase 8b PR-keep Baselines', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone' && testInfo.project.name !== 'pixel',
      'PR-keep runs on iphone and pixel projects'
    );
  });

  test('PR-keep preserved elements @phone-review', async ({ page }) => {
    await loadMobile(page);

    // 1. Mini player (mask the 1s progress hairline)
    const miniPlayer = page.locator('[data-testid="mobile-mini-player"]');
    await expect(miniPlayer).toBeVisible();
    await expect(miniPlayer).toHaveScreenshot('keep-mini-player.png', {
      animations: 'disabled',
      mask: [miniPlayer.locator('[aria-hidden="true"]').first()],
    });

    // 2. Bottom navigation
    const bottomNav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    await expect(bottomNav).toBeVisible();
    await expect(bottomNav).toHaveScreenshot('keep-bottom-nav.png', {
      animations: 'disabled',
    });

    // 3. Snoopy sticker on Home
    const homeSticker = page.locator('.mw-content-column img[src*="snoopy"], .mw-content-column img[src*="stickers"]').first();
    await expect(homeSticker).toBeVisible();
    await expect(homeSticker).toHaveScreenshot('keep-snoopy-sticker.png', {
      animations: 'disabled',
    });

    // 4. Daily Birthday Mix header and buttons
    await bottomNav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    const mixHeader = page.locator('.mw-content-column section').filter({ hasText: 'Daily Birthday Mix' }).locator('header').first();
    await expect(mixHeader).toBeVisible();
    await expect(mixHeader).toHaveScreenshot('keep-daily-mix-header.png', {
      animations: 'disabled',
    });

    // 5. Four More drawer tiles
    await bottomNav.getByRole('button', { name: 'More', exact: true }).click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible({ timeout: 5_000 });
    const vibesTile = drawer.getByRole('button', { name: /Vibes/i }).first();
    await expect(vibesTile).toBeVisible();
    const fourTilesGrid = vibesTile.locator('..');
    // With enough rows under the tiles, the sheet reaches its 82dvh limit (692.08px) and starts on a part
    // of a pixel. That is not a change of the tiles, so they go to a whole pixel before the picture.
    // The place counts only when the sheet has stopped: it still slides up when it is "visible".
    await expect(fourTilesGrid).toBeInViewport({ ratio: 1 });
    await expect
      .poll(
        async () => {
          const before = await fourTilesGrid.boundingBox();
          await page.waitForTimeout(250);
          const after = await fourTilesGrid.boundingBox();
          return before !== null && before.y === after?.y;
        },
        { message: 'the More sheet still moves' }
      )
      .toBe(true);
    await fourTilesGrid.evaluate((grid) => {
      const { top } = grid.getBoundingClientRect();
      grid.style.position = 'relative';
      grid.style.top = `${Math.round(top) - top}px`;
    });
    await expect(fourTilesGrid).toHaveScreenshot('keep-more-tiles.png', {
      animations: 'disabled',
    });

    // 6. Listening Profile time-range buttons (via Frequencies tile)
    await drawer.getByRole('button', { name: /Frequencies/i }).first().click();
    await expect(page.getByText('Listening Profile')).toBeVisible({ timeout: 10_000 });
    const timeRangeBar = page.getByRole('button', { name: /Short Term/i }).locator('..');
    await expect(timeRangeBar).toBeVisible();
    await expect(timeRangeBar).toHaveScreenshot('keep-time-range-buttons.png', {
      animations: 'disabled',
    });
  });
});

test.describe('Phase 8b Phone Review Checks', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone' && testInfo.project.name !== 'pixel',
      'Phone review checks run on iphone and pixel projects'
    );
  });

  test('PR-7 extended clipping and overflow @phone-review', async ({ page }) => {
    await loadMobile(page);
    const widths = [360, 390, 412];
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });

    const assertNoTextClipping = async (label: string) => {
      const clipped = await page.evaluate(() => {
        const issues: string[] = [];
        const vw = window.innerWidth;
        const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('input[placeholder]'));
        for (const input of inputs) {
          const r = input.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const s = window.getComputedStyle(input);
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d')!;
          ctx.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
          const textW = ctx.measureText(input.placeholder).width;
          const innerW = input.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
          if (textW > innerW + 1) {
            issues.push(`input#${input.id} placeholder "${input.placeholder}" (${Math.round(textW)} > ${Math.round(innerW)})`);
          }
        }
        const candidates = Array.from(document.querySelectorAll<HTMLElement>('.mw-content-column button, .mw-content-column h1, .mw-content-column h2'));
        for (const el of candidates) {
          if (el.closest('[inert]') || el.closest('[aria-hidden="true"]')) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (r.right > vw + 1 || r.left < -1) {
            issues.push(`offscreen ${el.tagName} "${(el.innerText || '').trim().slice(0, 30)}" (${Math.round(r.left)}..${Math.round(r.right)} vs ${vw})`);
          }
          const s = window.getComputedStyle(el);
          if (s.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 2) {
            issues.push(`clipped ${el.tagName} "${(el.innerText || '').trim().slice(0, 30)}" (${el.scrollWidth} > ${el.clientWidth})`);
          }
        }
        return issues;
      });
      expect(clipped, `${label}: clipping issues: ${clipped.join('; ')}`).toEqual([]);
    };

    for (const width of widths) {
      await page.setViewportSize({ width, height: 844 });
      await nav.getByRole('button', { name: 'Home' }).click();
      await expect(page.getByText('Continue Listening').first()).toBeVisible();
      await assertNoHorizontalOverflow(page, `Home @ ${width}px`);
      await assertNoTextClipping(`Home @ ${width}px`);

      // Library (Liked Songs) via More
      await nav.getByRole('button', { name: 'More', exact: true }).click();
      await page.getByRole('button', { name: /Library/i }).first().click();
      await expect(page.getByText(/Liked Songs/i).first()).toBeVisible({ timeout: 10_000 });
      await assertNoHorizontalOverflow(page, `Library @ ${width}px`);
      await assertNoTextClipping(`Library @ ${width}px`);

      // Also check header #global-search placeholder fit
      const headerSearchFit = await page.locator('#global-search').evaluate((input: HTMLInputElement) => {
        const s = window.getComputedStyle(input);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d')!;
        ctx.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        const textW = ctx.measureText(input.placeholder).width;
        const innerW = input.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
        return { textW, innerW, placeholder: input.placeholder };
      });
      expect(headerSearchFit.textW, `#global-search placeholder "${headerSearchFit.placeholder}" @ ${width}px`).toBeLessThan(headerSearchFit.innerW);
    }
  });

  test('PR-12 song rows @phone-review', async ({ page }) => {
    await loadMobile(page);
    const recentSection = page.locator('section').filter({ hasText: 'Recently Played' }).first();
    const firstRow = recentSection.locator('[data-testid="mobile-list-row"]').first();
    await expect(firstRow).toBeVisible({ timeout: 10_000 });

    const addToQueueBtn = firstRow.getByRole('button', { name: 'Add to queue', exact: true });
    const addToPlaylistBtn = firstRow.getByRole('button', { name: 'Add to playlist', exact: true });
    await expect(addToQueueBtn).toBeVisible();
    await expect(addToPlaylistBtn).toBeVisible();
    await expect(firstRow.getByRole('button', { name: /Track options/i })).toHaveCount(0);

    const subStyle = await firstRow.locator('[data-testid="row-subtitle"]').evaluate((el) => {
      const s = window.getComputedStyle(el);
      return { bg: s.backgroundColor, border: parseFloat(s.borderTopWidth) };
    });
    expect(subStyle.bg).toBe('rgba(0, 0, 0, 0)');
    expect(subStyle.border).toBe(0);

    // v27 (8c.4 task 2): "every song list" includes the album and artist pages.
    const contentCol = page.locator('.mw-content-column');
    const searchInput = page.getByPlaceholder(/Search/i).first();
    async function checkEveryRowHasBothIcons(label: string) {
      const rows = contentCol.locator('[data-testid="mobile-list-row"]');
      await expect(rows.first(), `${label}: no song rows`).toBeVisible({ timeout: 10_000 });
      const labels = await rows.evaluateAll((els) =>
        els.map((row) => Array.from(row.querySelectorAll('button[aria-label]')).map((b) => b.getAttribute('aria-label')))
      );
      for (const [i, l] of labels.entries()) {
        expect(l, `${label} row ${i + 1}: trailing icons`).toEqual(['Add to queue', 'Add to playlist']);
      }
    }

    await searchInput.fill('OK Computer');
    await searchInput.press('Enter');
    await contentCol.getByRole('button', { name: /OK Computer/i }).first().click();
    await expect(page.getByRole('button', { name: 'Play album' })).toBeVisible({ timeout: 10_000 });
    await checkEveryRowHasBothIcons('Album');

    await searchInput.fill('Radiohead');
    await searchInput.press('Enter');
    await contentCol.getByRole('button', { name: /Open artist Radiohead/i }).first().click();
    await expect(page.getByRole('button', { name: 'Play artist' })).toBeVisible({ timeout: 10_000 });
    await checkEveryRowHasBothIcons('Artist');
  });

  test('PR-type row hierarchy @phone-review', async ({ page }) => {
    await loadMobile(page);
    const firstRow = page.locator('section').filter({ hasText: 'Recently Played' }).first().locator('[data-testid="mobile-list-row"]').first();
    await expect(firstRow).toBeVisible({ timeout: 10_000 });

    const typo = await firstRow.evaluate((el) => {
      const title = el.querySelector<HTMLElement>('[data-testid="row-title"]')!;
      const sub = el.querySelector<HTMLElement>('[data-testid="row-subtitle"]')!;
      const ts = window.getComputedStyle(title);
      const ss = window.getComputedStyle(sub);
      return {
        titleWeight: Number(ts.fontWeight),
        subWeight: Number(ss.fontWeight),
        titleSize: parseFloat(ts.fontSize),
        subSize: parseFloat(ss.fontSize),
        subColor: ss.color,
        // paletteContrast.test.ts proves at least 4.5:1 for this color, on every palette and under the grain.
        readableColor: (() => {
          const probe = el.appendChild(document.createElement('i'));
          probe.style.color = 'var(--color-text-muted)';
          const { color } = window.getComputedStyle(probe);
          probe.remove();
          return color;
        })(),
      };
    });
    expect(typo.subColor, 'line 2 has the color with at least 4.5:1').toBe(typo.readableColor);
    expect(typo.titleWeight).toBeGreaterThanOrEqual(600);
    expect(typo.subWeight).toBeLessThanOrEqual(500);
    expect(typo.subSize).toBeLessThan(typo.titleSize);
  });

  test('PR-20 messages with Undo @phone-review', async ({ page }) => {
    await loadMobile(page);
    const firstRow = page.locator('section').filter({ hasText: 'Recently Played' }).first().locator('[data-testid="mobile-list-row"]').first();
    await firstRow.getByRole('button', { name: 'Add to queue', exact: true }).click();

    const status = page.getByRole('status');
    await expect(status).toContainText('Added to queue');
    const undoBtn = status.getByRole('button', { name: 'Undo' });
    await expect(undoBtn).toBeVisible();
    await assertNoOverlap(status, page.locator('[data-testid="mobile-mini-player"]'), 'status vs mini-player');

    await undoBtn.click();
    await expect(status).toBeHidden({ timeout: 2000 });

    // Case 2: No mini player visible -> message sits just above bottom nav
    await page.locator('[data-testid="mobile-mini-player"]').evaluate((el) => {
      (el as HTMLElement).style.display = 'none';
    });
    await page.waitForTimeout(150);
    await firstRow.getByRole('button', { name: 'Add to queue', exact: true }).click();
    await expect(status).toContainText('Added to queue');
    const bottomNav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    await assertNoOverlap(status, bottomNav, 'status vs bottomNav (no mini player)');
    // The message slides in on a spring, so measure it when it has stopped (Vipin, 24 Dec 2026). The limits are the same.
    const readGap = async () => {
      const statusBox = await status.boundingBox();
      const navBox = await bottomNav.boundingBox();
      expect(statusBox).not.toBeNull();
      expect(navBox).not.toBeNull();
      return navBox!.y - (statusBox!.y + statusBox!.height);
    };
    let gap = await readGap();
    await expect
      .poll(async () => {
        const before = gap;
        gap = await readGap();
        return Math.abs(gap - before);
      }, { intervals: [100] })
      .toBeLessThan(0.05);
    expect(gap).toBeGreaterThanOrEqual(4);
    expect(gap).toBeLessThanOrEqual(32);
    await status.getByRole('button', { name: 'Undo' }).click();
  });

  // The list of songs is the app's own: Spotify's queue can't be changed afterwards, so nothing is sent there.
  test('PR-undo-queue the song is in Up Next at once, and gone after Undo @phone-review', async ({ page }) => {
    await loadMobile(page, undefined, (p) => p.clock.install());
    let queuePostCount = 0;
    await page.route('**/api/spotify/proxy/me/player/queue*', async (route) => {
      if (route.request().method() === 'POST') {
        queuePostCount += 1;
      }
      await route.fulfill({ status: 204, body: '' });
    });

    const firstRow = page.locator('section').filter({ hasText: 'Recently Played' }).first().locator('[data-testid="mobile-list-row"]').first();
    const upNext = () =>
      page.evaluate(() => {
        const saved = JSON.parse(localStorage.getItem('kawaii_spotify_player_cache') ?? '{}');
        return ((saved.state?.queue ?? []) as Array<{ track: { name: string } }>).map((item) => item.track.name);
      });
    const name = (await firstRow.getByTestId('row-title').innerText()).trim();
    const before = (await upNext()).filter((song) => song === name).length;
    await firstRow.getByRole('button', { name: 'Add to queue', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Added to queue');
    await expect.poll(async () => (await upNext()).at(-1), { message: 'the song is the last one of Up Next' }).toBe(name);

    await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    await expect.poll(async () => (await upNext()).filter((song) => song === name).length, { message: 'Undo takes it out again' }).toBe(before);
    // Longer than the message stays: a song that is sent late counts too.
    await page.clock.runFor(4_500);
    expect(queuePostCount, 'nothing goes to the queue of Spotify after Undo').toBe(0);

    // Without Undo the song stays in Up Next, and still nothing is sent.
    await firstRow.getByRole('button', { name: 'Add to queue', exact: true }).click();
    await expect.poll(async () => (await upNext()).at(-1), { message: 'the song is the last one of Up Next again' }).toBe(name);
    await page.clock.runFor(4_500);
    expect(queuePostCount, 'nothing goes to the queue of Spotify without Undo').toBe(0);
  });

  test('PR-longpress long press menu @phone-review', async ({ page }) => {
    await loadMobile(page);
    const firstRow = page.locator('section').filter({ hasText: 'Recently Played' }).first().locator('[data-testid="mobile-list-row"]').first();
    const main = firstRow.locator('.mw-row-main');
    await expect(main).toBeVisible({ timeout: 10_000 });
    const sheet = page.getByRole('dialog');
    const box = (await main.boundingBox())!;
    const finger = (type: string, dx = 0) =>
      main.dispatchEvent(type, { bubbles: true, pointerType: 'touch', isPrimary: true, clientX: box.x + 60 + dx, clientY: box.y + 20 });

    // A finger that moves more than 8px scrolls or swipes: no menu.
    await finger('pointerdown');
    await finger('pointermove', 9);
    await page.waitForTimeout(700);
    await expect(sheet).toHaveCount(0);
    await finger('pointerup', 9);

    // Held still for 500 ms: the menu.
    await finger('pointerdown');
    await expect(sheet).toBeVisible({ timeout: 3000 });
    await finger('pointerup');
    await expect(sheet.getByRole('button', { name: 'Save Memory' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0, { timeout: 5_000 });

    // The same menu with a keyboard.
    await main.focus();
    await page.keyboard.press('Shift+F10');
    await expect(sheet.getByRole('button', { name: 'Save Memory' })).toBeVisible();
  });

  test('PR-22 swipe on song rows @phone-review', async ({ page }) => {
    await loadMobile(page);
    const firstRow = page.locator('section').filter({ hasText: 'Recently Played' }).first().locator('[data-testid="mobile-list-row"]').first();
    const box = await firstRow.boundingBox();
    expect(box).not.toBeNull();

    // Swipe right starting > 24px from left edge
    await firstRow.evaluate((el) => {
      const makeTouch = (x: number, cy: number) => {
        try {
          return new Touch({ identifier: 1, target: el, clientX: x, clientY: cy });
        } catch {
          return (document as any).createTouch(window, el, 1, x, cy, x, cy);
        }
      };
      const fire = (type: string, touches: Touch[], changed: Touch[]) => {
        try {
          el.dispatchEvent(new TouchEvent(type, { touches, targetTouches: touches, changedTouches: changed, bubbles: true }));
        } catch {
          const ev = document.createEvent('Event') as any;
          ev.initEvent(type, true, true);
          ev.touches = touches;
          ev.targetTouches = touches;
          ev.changedTouches = changed;
          el.dispatchEvent(ev);
        }
      };
      const r = el.getBoundingClientRect();
      const startX = r.left + 60;
      const y = r.top + r.height / 2;
      const t1 = makeTouch(startX, y);
      fire('touchstart', [t1], [t1]);
      const t2 = makeTouch(startX + 160, y);
      fire('touchmove', [t2], [t2]);
      fire('touchend', [], [t2]);
    });
    await expect(page.getByRole('status')).toContainText('Added to queue', { timeout: 3000 });
  });
});

const FREDOKA_CODEPOINTS = new Set<number>(
  (JSON.parse(
    fs.readFileSync(path.join(__dirname, 'helpers', 'fredoka-codepoints.json'), 'utf8')
  ) as { codepoints: number[] }).codepoints
);

function findDisallowedChars(text: string): Array<{ char: string; cp: string }> {
  const bad: Array<{ char: string; cp: string }> = [];
  const seen = new Set<number>();
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp <= 0x20 || cp === 0x00A0 || cp === 0x200B || cp === 0xFE0F) continue;
    if (!FREDOKA_CODEPOINTS.has(cp) && !seen.has(cp)) {
      seen.add(cp);
      bad.push({ char: ch, cp: `U+${cp.toString(16).toUpperCase().padStart(4, '0')}` });
    }
  }
  return bad;
}

test.describe('Phase 8c Phone Review Checks', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone' && testInfo.project.name !== 'pixel',
      'Phone review checks run on iphone and pixel projects'
    );
  });

  test('PR-15 playlist menu @phone-review', async ({ page }) => {
    await loadMobile(page);
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    await nav.getByRole('button', { name: 'Playlists' }).click();
    await page.locator('.mw-content-column').getByText('My Playlist #37').first().click();
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });

    const menuBtn = page.locator('.mw-content-column').getByRole('button', { name: /Playlist actions|More options/i });
    await menuBtn.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Header shows cover, name, and "N songs"
    await expect(dialog.locator('img').first()).toBeVisible();
    await expect(dialog.getByText('My Playlist #37')).toBeVisible();
    await expect(dialog.getByText('1 song')).toBeVisible();

    // Actions in order: Add to queue, Edit, divider, Delete (in red)
    const addQueueBtn = dialog.getByRole('button', { name: /Add to queue/i });
    const editBtn = dialog.getByRole('button', { name: /Edit playlist/i });
    const deleteBtn = dialog.getByRole('button', { name: /Delete playlist/i });
    await expect(addQueueBtn).toBeVisible();
    await expect(editBtn).toBeVisible();
    await expect(deleteBtn).toBeVisible();
    await waitForSheetStill(dialog);

    const [qBox, eBox, dBox] = await Promise.all([
      addQueueBtn.boundingBox(),
      editBtn.boundingBox(),
      deleteBtn.boundingBox(),
    ]);
    expect(qBox!.y).toBeLessThan(eBox!.y);
    expect(eBox!.y).toBeLessThan(dBox!.y);
    expect(qBox!.height).toBeGreaterThanOrEqual(48);
    expect(eBox!.height).toBeGreaterThanOrEqual(48);
    expect(dBox!.height).toBeGreaterThanOrEqual(48);

    // Delete is red
    const deleteRgb = await deleteBtn.evaluate((el) => {
      const color = window.getComputedStyle(el).color;
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      return { r, g, b };
    });
    expect(deleteRgb.r).toBeGreaterThan(deleteRgb.g + 40);

    // Add to queue grows queue and shows Undo status
    await addQueueBtn.click();
    const status = page.getByRole('status');
    await expect(status).toContainText(/Added 1 song to queue/i, { timeout: 3000 });
    await expect(status.getByRole('button', { name: 'Undo' })).toBeVisible();
  });

  test('PR-16/18 and PR-32 detail headers, their buttons, and album rows @phone-review', async ({ page }) => {
    await loadMobile(page);
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    const contentCol = page.locator('.mw-content-column');

    async function checkDetailHeader(label: string, opts: { isArtist?: boolean; isAlbum?: boolean } = {}) {
      const header = contentCol.locator('[data-testid="detail-header"]');
      await expect(header, `${label}: missing detail-header`).toBeVisible();

      const cover = header.locator('[data-testid="detail-cover"]');
      await expect(cover, `${label}: missing detail-cover`).toBeVisible();
      // One frame: the column's scrollbar can appear between two separate reads as rows load.
      const [coverBox, headerBox] = await header.evaluate((h) => {
        const box = (el: Element) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
        return [box(h.querySelector('[data-testid="detail-cover"]')!), box(h)];
      });
      expect(coverBox).not.toBeNull();
      expect(headerBox).not.toBeNull();
      // Centered within 2px of detail header
      const centerDelta = Math.abs((coverBox!.x + coverBox!.width / 2) - (headerBox!.x + headerBox!.width / 2));
      expect(centerDelta, `${label}: cover not centered`).toBeLessThanOrEqual(2);
      // v27 (Review 3): the size follows the 8c.4 formula, clamp(96px, min(42vw, 100svh − 620px), 160px).
      expect(coverBox!.width, `${label}: cover size`).toBeCloseTo(expectedDetailCover(390, 844), 0);

      if (opts.isArtist) {
        const br = await cover.evaluate((el) => parseFloat(window.getComputedStyle(el).borderTopLeftRadius));
        expect(br, `${label}: artist photo not round`).toBeGreaterThanOrEqual(coverBox!.width / 2 - 2);
      }

      // Title up to 2 lines (not nowrap)
      const h1Style = await header.locator('h1').evaluate((el) => window.getComputedStyle(el).whiteSpace);
      expect(h1Style).not.toBe('nowrap');

      // Action row: Play (round, >= 56px) rightmost, Shuffle next to it
      const playBtn = header.getByRole('button', { name: /Play/i }).last();
      const shuffleBtn = header.getByRole('button', { name: /Shuffle/i });
      await expect(playBtn).toBeVisible();
      await expect(shuffleBtn).toBeVisible();
      const playBox = await playBtn.boundingBox();
      const shuffleBox = await shuffleBtn.boundingBox();
      expect(playBox!.width).toBeGreaterThanOrEqual(56);
      expect(playBox!.height).toBeGreaterThanOrEqual(56);
      expect(shuffleBox!.x + shuffleBox!.width).toBeLessThanOrEqual(playBox!.x + 1);

      if (opts.isAlbum) {
        const rowImgs = await contentCol.locator('[data-testid="mobile-list-row"] img').count();
        expect(rowImgs, 'Album rows should have no cover images').toBe(0);
      }
    }

    /** PR-32: Shuffle and Play are both 56px round. Gives the number of buttons on the left. */
    async function checkActions(label: string) {
      const header = contentCol.locator('[data-testid="detail-header"]');
      await expect(header.getByRole('button', { name: 'Shuffle' }), `${label}: Shuffle`).toBeVisible();
      const m = await header.evaluate((h) => {
        const read = (b: Element) => {
          const r = b.getBoundingClientRect();
          return {
            name: b.getAttribute('aria-label') || '',
            w: r.width, h: r.height, cy: r.top + r.height / 2,
            radius: parseFloat(getComputedStyle(b).borderTopLeftRadius),
          };
        };
        const shuffle = h.querySelector('button[aria-label="Shuffle"]')!;
        // Play is the other button in Shuffle's group ("Playlist actions" on the left also starts with "Play").
        const play = Array.from(shuffle.parentElement!.querySelectorAll('button')).find((b) => b !== shuffle)!;
        // The action row holds two groups: secondary actions on the left, Shuffle + Play on the right.
        const row = shuffle.parentElement!.parentElement!;
        const leftGroup = row.firstElementChild === shuffle.parentElement ? null : row.firstElementChild;
        return {
          shuffle: read(shuffle),
          play: read(play),
          left: leftGroup ? Array.from(leftGroup.querySelectorAll('button')).map(read) : [],
        };
      });
      for (const b of [m.shuffle, m.play]) {
        expect(Math.abs(b.w - 56), `${label}: ${b.name} width ${b.w}`).toBeLessThanOrEqual(0.5);
        expect(Math.abs(b.h - 56), `${label}: ${b.name} height ${b.h}`).toBeLessThanOrEqual(0.5);
        expect(b.radius, `${label}: ${b.name} is round`).toBeGreaterThanOrEqual(b.w / 2 - 0.5);
      }
      expect(Math.abs(m.shuffle.cy - m.play.cy), `${label}: Shuffle and Play share a center line`).toBeLessThanOrEqual(0.5);
      // The secondary actions on the left (the save star, More) stay 44px.
      for (const b of m.left) {
        expect(Math.abs(b.w - 44), `${label}: ${b.name} width ${b.w}`).toBeLessThanOrEqual(0.5);
        expect(Math.abs(b.h - 44), `${label}: ${b.name} height ${b.h}`).toBeLessThanOrEqual(0.5);
      }
      return m.left.length;
    }

    // 1. Playlist
    await nav.getByRole('button', { name: 'Playlists' }).click();
    await contentCol.getByText('hooks, no snares baby').first().click();
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });
    await checkDetailHeader('Playlist');
    await checkActions('Playlist');

    // 2. Album
    const searchInput = page.getByPlaceholder(/Search/i).first();
    await searchInput.fill('OK Computer');
    await searchInput.press('Enter');
    await contentCol.getByRole('button', { name: /OK Computer/i }).first().click();
    await expect(page.getByRole('button', { name: /Back/i }).first()).toBeVisible({ timeout: 10_000 });
    await checkDetailHeader('Album', { isAlbum: true });
    expect(await checkActions('Album'), 'Album: the save button sits on the left').toBe(1);

    // 3. Artist
    await searchInput.fill('Radiohead');
    await searchInput.press('Enter');
    await contentCol.getByRole('button', { name: /Open artist Radiohead/i }).first().click();
    await expect(page.getByRole('button', { name: /Back/i }).first()).toBeVisible({ timeout: 10_000 });
    await checkDetailHeader('Artist', { isArtist: true });
    await checkActions('Artist');

    // 4. Vibe
    await nav.getByRole('button', { name: 'More' }).click();
    await page.getByRole('button', { name: /Vibes Genres/i }).click();
    await expect(page.getByText('Your top vibes')).toBeVisible({ timeout: 10_000 });
    await contentCol.getByRole('button', { name: /Open vibe/i }).first().click();
    await expect(page.getByRole('button', { name: /Back to Vibes/i })).toBeVisible({ timeout: 10_000 });
    await checkDetailHeader('Vibe');
    await checkActions('Vibe');
  });

  test('PR-17 Listening Profile @phone-review', async ({ page }) => {
    await loadMobile(page, { width: 360, height: 844 });
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    await nav.getByRole('button', { name: 'More' }).click();
    await page.getByRole('button', { name: /Frequencies/i }).click();
    await expect(page.getByText('Listening Profile')).toBeVisible({ timeout: 10_000 });

    const contentCol = page.locator('.mw-content-column');
    const shortBtn = contentCol.getByRole('button', { name: /Short term/i });
    await expect(shortBtn).toBeVisible();

    // Two lines inside time-range button, neither wraps
    const lineCheck = await shortBtn.evaluate((btn) => {
      const spans = Array.from(btn.querySelectorAll('span')).filter((s) => s.textContent?.trim());
      return spans.map((s) => ({
        text: s.textContent?.trim(),
        rects: s.getClientRects().length,
        top: Math.round(s.getBoundingClientRect().top),
      }));
    });
    expect(lineCheck.length).toBeGreaterThanOrEqual(2);
    expect(lineCheck[0].top).toBeLessThan(lineCheck[1].top);
    for (const l of lineCheck) {
      expect(l.rects, `Line "${l.text}" wrapped`).toBe(1);
    }

    // Three stat tiles share one row at 360px, corners 12px, no outer box
    const tiles = contentCol.locator('[data-testid="stat-tile"]');
    await expect(tiles).toHaveCount(3);
    const tileInfo = await tiles.evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        const s = window.getComputedStyle(el);
        const parent = el.parentElement!;
        const ps = window.getComputedStyle(parent);
        return {
          y: Math.round(r.y),
          radius: s.borderTopLeftRadius,
          parentBg: ps.backgroundColor,
          parentBorder: parseFloat(ps.borderTopWidth),
        };
      })
    );
    expect(Math.abs(tileInfo[0].y - tileInfo[1].y)).toBeLessThanOrEqual(2);
    expect(Math.abs(tileInfo[1].y - tileInfo[2].y)).toBeLessThanOrEqual(2);
    for (const t of tileInfo) {
      expect(t.radius).toBe('12px');
      expect(t.parentBorder).toBe(0);
      expect(t.parentBg).toBe('rgba(0, 0, 0, 0)');
    }
  });

  test('PR-19 Home @phone-review', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await setupPhoneReviewRoutes(page);
    await page.route('**/api/spotify/proxy/me/playlists*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              id: PLAYLIST_3_ALBUMS_ID,
              name: 'Three Albums Mix',
              description: 'Playlist with 3 distinct albums',
              collaborative: false,
              public: true,
              uri: `spotify:playlist:${PLAYLIST_3_ALBUMS_ID}`,
              owner: { id: 'mock-user', display_name: 'Midori(VPN)' },
              images: [{ url: '/soundscape_ref/finalui.png', height: 300, width: 300 }],
              tracks: { href: `https://api.spotify.com/v1/playlists/${PLAYLIST_3_ALBUMS_ID}/tracks`, total: 3 },
            },
            {
              id: PLAYLIST_4_ALBUMS_ID,
              name: 'Four Albums Mix',
              description: 'Playlist with 4 distinct albums',
              collaborative: false,
              public: true,
              uri: `spotify:playlist:${PLAYLIST_4_ALBUMS_ID}`,
              owner: { id: 'mock-user', display_name: 'Midori(VPN)' },
              images: [{ url: '/soundscape_ref/finalui.png', height: 300, width: 300 }],
              tracks: { href: `https://api.spotify.com/v1/playlists/${PLAYLIST_4_ALBUMS_ID}/tracks`, total: 4 },
            },
          ],
          total: 2,
          limit: 50,
          offset: 0,
        }),
      });
    });
    await page.goto('/');
    await waitForHydration(page);
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 15_000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(450);
    const contentCol = page.locator('.mw-content-column');

    const heroCard = contentCol.locator('[data-testid="home-hero-card"]');
    await expect(heroCard).toBeVisible();
    // Both boxes from one frame: read separately, the content column's scrollbar (8px) could
    // appear between the reads while Home is still filling in.
    const { heroBox, headerBox } = await contentCol.evaluate((col) => {
      const box = (el: Element | null) => {
        const r = el!.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      };
      return { heroBox: box(col.querySelector('[data-testid="home-hero-card"]')), headerBox: box(col.querySelector('header')) };
    });
    expect(Math.abs(heroBox!.x - headerBox!.x)).toBeLessThanOrEqual(1.5);
    expect(Math.abs((heroBox!.x + heroBox!.width) - (headerBox!.x + headerBox!.width))).toBeLessThanOrEqual(1.5);

    const heroStyle = await heroCard.evaluate((el) => {
      const s = window.getComputedStyle(el);
      const h = el.querySelector('h1, h2, h3');
      return {
        radius: parseFloat(s.borderTopLeftRadius),
        titleSize: h ? parseFloat(window.getComputedStyle(h).fontSize) : 0,
      };
    });
    expect(heroStyle.radius).toBe(16);
    expect(heroStyle.titleSize).toBeLessThanOrEqual(22);

    // Section headers share one font size
    const h2Sizes = await contentCol.locator('header h2').evaluateAll((els) =>
      els.map((el) => window.getComputedStyle(el).fontSize)
    );
    expect(new Set(h2Sizes).size).toBe(1);

    // Playlist covers follow rule C: 3-album playlist = 1 img, 4-album playlist = 4 distinct imgs
    const card3 = contentCol.locator('[data-testid="home-playlist-card"]').filter({ hasText: 'Three Albums Mix' });
    const card4 = contentCol.locator('[data-testid="home-playlist-card"]').filter({ hasText: 'Four Albums Mix' });
    await expect(card3).toBeVisible();
    await expect(card4).toBeVisible();
    await expect(card3.locator('[data-testid="playlist-cover"] img')).toHaveCount(1);
    await expect(card4.locator('[data-testid="playlist-cover"] img')).toHaveCount(4, { timeout: 5000 });
    const imgs4 = await card4.locator('[data-testid="playlist-cover"] img').evaluateAll((els) =>
      els.map((el) => (el as HTMLImageElement).getAttribute('src'))
    );
    expect(new Set(imgs4).size).toBe(4);

    // Every playlist card has the same cover size
    const coverSizes = await contentCol
      .locator('[data-testid="home-playlist-card"] [data-testid="playlist-cover"]')
      .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
    expect(new Set(coverSizes).size).toBe(1);
  });

  test('PR-glyphs glyphs in Fredoka @phone-review', async ({ page }) => {
    await loadMobile(page);
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    const issues: Array<{ screen: string; bad: Array<{ char: string; cp: string }> }> = [];

    async function scanScreen(name: string) {
      const text = await page.evaluate(() => document.body.innerText || '');
      const bad = findDisallowedChars(text);
      if (bad.length > 0) issues.push({ screen: name, bad });
    }

    // 1. Home + ellipsis glyph check
    expect(FREDOKA_CODEPOINTS.has(0x2026)).toBe(true);
    await scanScreen('Home');

    // 2. Mix
    await nav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    await scanScreen('Mix');

    // 3. Playlists
    await nav.getByRole('button', { name: 'Playlists' }).click();
    await expect(page.locator('.mw-content-column').getByText('My Playlist #37')).toBeVisible({ timeout: 10_000 });
    await scanScreen('Playlists');

    // 4. Playlist detail
    await page.locator('.mw-content-column').getByText('My Playlist #37').first().click();
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });
    await scanScreen('PlaylistDetail');

    // 5. Liked Songs (Library)
    await nav.getByRole('button', { name: 'More' }).click();
    await scanScreen('More');
    await page.getByRole('button', { name: /Library/i }).click();
    await expect(page.getByText('Liked Songs').first()).toBeVisible({ timeout: 10_000 });
    await scanScreen('LikedSongs');

    // 6. Now Playing + Queue
    await page.locator('[data-testid="mobile-mini-player"]').click();
    const npDialog = page.getByRole('dialog', { name: 'Now Playing' });
    await expect(npDialog.getByRole('button', { name: /Minimize/i })).toBeVisible({ timeout: 10_000 });
    await scanScreen('NowPlaying');
    await npDialog.getByRole('button', { name: /Open Queue/i }).click();
    await expect(page.getByRole('dialog', { name: /Queue/i })).toBeVisible({ timeout: 10_000 });
    await scanScreen('Queue');
    await page.keyboard.press('Escape');

    // 7. Lyrics
    await npDialog.getByRole('button', { name: /Toggle Lyrics/i }).click();
    // Now Playing shows the same line (PR-30), so wait for it in the Lyrics view itself: an Escape before
    // that view is open closes Now Playing instead.
    await expect(page.locator('.lyrics-container').getByText('Karma police, arrest this man')).toBeVisible({ timeout: 10_000 });
    await scanScreen('Lyrics');
    await page.keyboard.press('Escape');
    await npDialog.getByRole('button', { name: /Minimize/i }).click();

    // 8. Message
    const firstRowQueueBtn = page.locator('.mw-content-column [data-testid="mobile-list-row"]').first().getByRole('button', { name: /Add to queue/i });
    await firstRowQueueBtn.click();
    await expect(page.getByRole('status')).toBeVisible({ timeout: 3000 });
    await scanScreen('Message');

    expect(issues, `Found non-Fredoka glyphs: ${JSON.stringify(issues, null, 2)}`).toEqual([]);
  });
});

test.describe('Phase 8c.1 Phone Review Checks', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone' && testInfo.project.name !== 'pixel',
      'Phone review checks run on iphone and pixel projects'
    );
  });

  test('PR-24 cushion cover shape @phone-review', async ({ page }) => {
    // Same Rule C playlists and load order as PR-19 (3 albums → one cover, 4 albums → 2×2 mosaic).
    await page.setViewportSize({ width: 390, height: 844 });
    await setupPhoneReviewRoutes(page);
    await page.route('**/api/spotify/proxy/me/playlists*', async (route) => {
      const pl = (id: string, name: string, total: number) => ({
        id, name, description: '', collaborative: false, public: true, uri: `spotify:playlist:${id}`,
        owner: { id: 'mock-user', display_name: 'Midori(VPN)' },
        images: [{ url: '/soundscape_ref/finalui.png', height: 300, width: 300 }],
        tracks: { href: `https://api.spotify.com/v1/playlists/${id}/tracks`, total },
      });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [pl(PLAYLIST_3_ALBUMS_ID, 'Three Albums Mix', 3), pl(PLAYLIST_4_ALBUMS_ID, 'Four Albums Mix', 4)],
          total: 2, limit: 50, offset: 0,
        }),
      });
    });
    await page.goto('/');
    await waitForHydration(page);
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 15_000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(450);
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    const contentCol = page.locator('.mw-content-column');

    // One shape definition: a single objectBoundingBox clipPath made only of cubic Béziers.
    const clipDef = page.locator('clipPath#mw-cushion');
    await expect(clipDef, 'missing the shared <clipPath id="mw-cushion">').toHaveCount(1);
    expect(await clipDef.getAttribute('clipPathUnits')).toBe('objectBoundingBox');
    const clipD = (await clipDef.locator('path').getAttribute('d')) ?? '';
    expect(clipD, 'cushion path must be cubic Béziers only (no polyline)').toMatch(/^M[\d.,\s-]+(C[\d.,\s-]+)+Z$/);
    // The exact path from MOTION_PLAN Phase 8c.1 task 1 (v25): |x|^2.9 + |y|^2.9 = 1 as 4 cubic Béziers.
    expect(clipD.replace(/\s+/g, ' ').trim(), 'cushion path must be the exact v25 path').toBe(
      'M1,0.5 C1,0.883 0.883,1 0.5,1 C0.117,1 0,0.883 0,0.5 C0,0.117 0.117,0 0.5,0 C0.883,0 1,0.117 1,0.5 Z'
    );

    /**
     * Has the shape: the clipped element uses the shared clip; the frame is a pink layer clipped by the same
     * shape with the cover 1px inside it (a ring, no stroke); and hit-testing follows a cushion
     * (not a rounded rect, not a circle):
     * for the superellipse |x|^2.9 + |y|^2.9 = 1 (8c.2 task 4), inside at the middle of the top side and at
     * (0.2w, 0.08h), where a circle would not be; outside at the corner and at (0.12w, 0.03h), where a 16px
     * rounded square would still be inside.
     */
    async function expectCushion(label: string, host: import('@playwright/test').Locator) {
      const clipped = host.locator('[data-cushion]').first();
      await expect(clipped, `${label}: no [data-cushion] element`).toBeVisible();
      const clipPath = await clipped.evaluate((el) => getComputedStyle(el).clipPath);
      expect(clipPath, `${label}: not clipped by #mw-cushion`).toContain('mw-cushion');

      // The frame (8c.2 task 3): a filled layer behind the cover, clipped by the same shape, no stroke.
      const ring = await host.evaluate((root) => {
        const frame = root.querySelector<HTMLElement>('[data-cushion-frame]');
        const cover = root.querySelector<HTMLElement>('[data-cushion]');
        if (!frame || !cover) return null;
        const f = frame.getBoundingClientRect();
        const c = cover.getBoundingClientRect();
        const fs = getComputedStyle(frame);
        return {
          tag: frame.tagName.toLowerCase(),
          strokes: frame.querySelectorAll('path, [stroke]').length,
          clipPath: fs.clipPath,
          background: fs.backgroundColor,
          behindCover: !!(frame.compareDocumentPosition(cover) & Node.DOCUMENT_POSITION_FOLLOWING),
          insets: [c.left - f.left, c.top - f.top, f.right - c.right, f.bottom - c.bottom],
        };
      });
      expect(ring, `${label}: missing [data-cushion-frame] or [data-cushion]`).not.toBeNull();
      expect(ring!.tag, `${label}: the frame must be a layer, not an SVG stroke`).not.toBe('svg');
      expect(ring!.strokes, `${label}: the frame must have no stroked path`).toBe(0);
      expect(ring!.clipPath, `${label}: frame not clipped by #mw-cushion`).toContain('mw-cushion');
      expect(ring!.background, `${label}: frame layer has no fill`).not.toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
      expect(ring!.behindCover, `${label}: frame must sit behind the cover`).toBe(true);
      for (const inset of ring!.insets) {
        expect(inset, `${label}: the ring must be about 1px on every side (${ring!.insets.join(', ')})`).toBeGreaterThanOrEqual(0.5);
        expect(inset, `${label}: the ring must be about 1px on every side (${ring!.insets.join(', ')})`).toBeLessThanOrEqual(1.5);
      }

      await clipped.scrollIntoViewIfNeeded();
      // While the card-to-detail morph runs, hit-testing lands on the view-transition overlay, not the page.
      await page.waitForFunction(() =>
        document.getAnimations().every((a) => !String((a.effect as KeyframeEffect | null)?.pseudoElement ?? '').includes('view-transition'))
      );
      const hits = await clipped.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const at = (fx: number, fy: number) => {
          const hit = document.elementFromPoint(r.left + fx * r.width, r.top + fy * r.height);
          return !!hit && el.contains(hit);
        };
        return {
          topMiddle: at(0.5, 0.01),
          nearSideEnd: at(0.2, 0.08),
          corner: at(0.012, 0.012),
          sideEndEdge: at(0.12, 0.03),
        };
      });
      expect(hits.topMiddle, `${label}: middle of the top side should be inside`).toBe(true);
      expect(hits.nearSideEnd, `${label}: (0.2w, 0.08h) should be inside (a circle would not be)`).toBe(true);
      expect(hits.corner, `${label}: the corner should be clipped`).toBe(false);
      expect(hits.sideEndEdge, `${label}: (0.12w, 0.03h) should be clipped (a 16px rounded square would not be)`).toBe(false);
    }

    // Home playlist cards (Continue Listening), including the rule-C mosaic
    const homeCards = contentCol.locator('[data-testid="home-playlist-card"]');
    await expect(homeCards.first()).toBeVisible();
    // 8c.2 task 5 (approved): no rectangular card border below lg; the cushion ring is the only frame.
    const cardBorder = await homeCards.first().evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].map(parseFloat);
    });
    expect(cardBorder, 'Home card must have no rectangular border below lg').toEqual([0, 0, 0, 0]);
    await expectCushion('Home card', homeCards.first());
    const mosaicCard = homeCards.filter({ hasText: 'Four Albums Mix' });
    await expect(mosaicCard.locator('[data-testid="playlist-cover"] img')).toHaveCount(4, { timeout: 5000 });
    await expectCushion('Home mosaic card', mosaicCard);
    // The cover's wrapper: the ring and the clipped cover together.
    await expect(homeCards.first().locator('[data-cushion]').locator('..')).toHaveScreenshot('cushion-home-card.png', { animations: 'disabled' });

    // Playlist detail header
    await nav.getByRole('button', { name: 'Playlists' }).click();
    await contentCol.getByText('Four Albums Mix').first().click();
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });
    const detailCover = contentCol.locator('[data-testid="detail-cover"]');
    // One whole cover as a photo print in the middle, and two more behind it, no cushion
    // (Vipin, 24 Dec 2026: "yes, add all five looks and push the branch").
    const front = detailCover.locator('.mw-fan-front');
    await expect(front.locator('img')).toBeVisible();
    await expect(detailCover.locator('.mw-fan-card img')).toHaveCount(2, { timeout: 5000 });
    expect(await detailCover.locator('[data-cushion]').count(), 'Playlist header: no cushion').toBe(0);
    await page.waitForTimeout(700);
    const fan = await detailCover.evaluate((el) => {
      const cover = el.querySelector<HTMLElement>('.mw-fan-front')!;
      const r = cover.getBoundingClientRect();
      const behind = Array.from(el.querySelectorAll('.mw-fan-card')).map((card) => card.getBoundingClientRect());
      return {
        clipPath: getComputedStyle(cover).clipPath,
        offSquare: Math.abs(cover.offsetWidth - cover.offsetHeight),
        offCentre: Math.abs(r.left + r.width / 2 - window.innerWidth / 2),
        left: Math.min(...behind.map((b) => b.left)),
        right: Math.max(...behind.map((b) => b.right)),
        frontLeft: r.left,
        frontRight: r.right,
        window: window.innerWidth,
      };
    });
    expect(fan.clipPath, 'Playlist header: nothing of the cover is cut off').toBe('none');
    expect(fan.offSquare, 'Playlist header: the cover is square').toBeLessThanOrEqual(1);
    expect(fan.offCentre, 'Playlist header: the cover is in the middle').toBeLessThanOrEqual(2);
    expect(fan.left, 'a cover shows at the left of the front one').toBeLessThan(fan.frontLeft - 8);
    expect(fan.right, 'a cover shows at the right of the front one').toBeGreaterThan(fan.frontRight + 8);
    expect(fan.left, 'the covers stay on the screen').toBeGreaterThanOrEqual(0);
    expect(fan.right, 'the covers stay on the screen').toBeLessThanOrEqual(fan.window);
    await expect(detailCover).toHaveScreenshot('playlist-cover-fan.png', { animations: 'disabled' });

    // Row thumbnails stay rounded squares; the small cover in the playlist menu stays as it is.
    expect(await contentCol.locator('[data-testid="mobile-list-row"] [data-cushion]').count(), 'rows must not use the cushion').toBe(0);
    await contentCol.getByRole('button', { name: /Playlist actions|More options/i }).click();
    const menu = page.getByRole('dialog');
    await expect(menu).toBeVisible();
    expect(await menu.locator('[data-cushion]').count(), 'playlist menu cover must not use the cushion').toBe(0);
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();

    // Album header
    const searchInput = page.getByPlaceholder(/Search/i).first();
    await searchInput.fill('OK Computer');
    await searchInput.press('Enter');
    await contentCol.getByRole('button', { name: /OK Computer/i }).first().click();
    await expect(contentCol.locator('[data-testid="detail-header"]')).toBeVisible({ timeout: 10_000 });
    await expectCushion('Album header', contentCol.locator('[data-testid="detail-cover"]'));

    // Artist photo stays round and has no cushion
    await searchInput.fill('Radiohead');
    await searchInput.press('Enter');
    await contentCol.getByRole('button', { name: /Open artist Radiohead/i }).first().click();
    const artistCover = contentCol.locator('[data-testid="detail-cover"]');
    await expect(artistCover).toBeVisible({ timeout: 10_000 });
    expect(await artistCover.locator('[data-cushion]').count(), 'artist photo must stay round').toBe(0);
    const artistRound = await artistCover.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return parseFloat(getComputedStyle(el).borderTopLeftRadius) >= r.width / 2 - 2;
    });
    expect(artistRound, 'artist photo must stay round').toBe(true);

    // Vibe header
    await nav.getByRole('button', { name: 'More' }).click();
    const more = page.getByRole('dialog');
    await expect(more).toBeVisible();
    // Only the four tiles: the playlist shelf under them has sticker covers with a cushion since round 3
    // (Vipin, 23 Dec 2026: "yes, change both checks to match the approved shelf").
    for (const name of [/Vibes Genres/i, /Library/i, /Frequencies/i, /Recent Plays/i]) {
      const tile = more.getByRole('button', { name });
      await expect(tile, `More drawer: one ${name} tile`).toHaveCount(1);
      expect(await tile.locator('[data-cushion]').count(), `More drawer: the ${name} tile must not use the cushion`).toBe(0);
    }
    await more.getByRole('button', { name: /Vibes Genres/i }).click();
    await expect(page.getByText('Your top vibes')).toBeVisible({ timeout: 10_000 });
    await contentCol.getByRole('button', { name: /Open vibe/i }).first().click();
    await expect(page.getByRole('button', { name: /Back to Vibes/i })).toBeVisible({ timeout: 10_000 });
    await expectCushion('Vibe header', contentCol.locator('[data-testid="detail-cover"]'));
  });
});

test.describe('Phase 8c.2 Phone Review Checks', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone' && testInfo.project.name !== 'pixel',
      'Phone review checks run on iphone and pixel projects'
    );
  });

  test('PR-artist-headings artist sections use the shared section heading @phone-review', async ({ page }) => {
    await loadMobile(page);
    const contentCol = page.locator('.mw-content-column');
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });

    const headingStyle = (loc: import('@playwright/test').Locator) =>
      loc.evaluate((el) => {
        const cs = getComputedStyle(el);
        const header = el.closest('header') ?? el;
        return {
          fontSize: cs.fontSize,
          fontWeight: cs.fontWeight,
          color: cs.color,
          textTransform: cs.textTransform,
          left: Math.round(header.getBoundingClientRect().left),
        };
      });

    const home = await headingStyle(contentCol.getByRole('heading', { name: 'Continue Listening', exact: true }));

    await nav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    await contentCol.getByRole('button', { name: 'Open artist Radiohead' }).first().click();
    await expect(page.getByRole('heading', { name: 'Radiohead' })).toBeVisible({ timeout: 10_000 });

    const firstRowLeft = await contentCol.locator('.mw-row').first().evaluate((el) => Math.round(el.getBoundingClientRect().left));
    // The palette sets --color-dark per page, so compare the colour with the artist name on the same page.
    const pageDark = await page.getByRole('heading', { name: 'Radiohead' }).evaluate((el) => getComputedStyle(el).color);
    for (const name of ['Featured Tracks', 'Albums']) {
      const heading = contentCol.getByRole('heading', { name, exact: true });
      await expect(heading, `${name}: title-case heading`).toBeVisible({ timeout: 10_000 });
      const s = await headingStyle(heading);
      expect(s.textTransform, `${name}: not uppercased`).not.toBe('uppercase');
      expect({ fontSize: s.fontSize, fontWeight: s.fontWeight }, `${name}: same size and weight as Home section headings`).toEqual({
        fontSize: home.fontSize,
        fontWeight: home.fontWeight,
      });
      expect(s.color, `${name}: dark text, not the pink label`).toBe(pageDark);
      expect(Math.abs(s.left - home.left), `${name}: same indentation as Home sections (${s.left} vs ${home.left})`).toBeLessThanOrEqual(1);
      expect(Math.abs(s.left - firstRowLeft), `${name}: lines up with the song rows (${s.left} vs ${firstRowLeft})`).toBeLessThanOrEqual(1);
    }
  });
});

test.describe('Phase 8c.3 Phone Review Checks', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone' && testInfo.project.name !== 'pixel',
      'Phone review checks run on iphone and pixel projects'
    );
  });

  /** Song rows fully visible between the top of the content column and the top of the mini player. */
  async function wholeRowsAboveMiniPlayer(page: Page): Promise<number> {
    return page.evaluate(() => {
      const col = document.querySelector('.mw-content-column')!.getBoundingClientRect();
      const mini = document.querySelector('[data-testid="mobile-mini-player"]')!.getBoundingClientRect();
      return Array.from(document.querySelectorAll('.mw-content-column [data-testid="mobile-list-row"]')).filter((el) => {
        const r = el.getBoundingClientRect();
        return r.height > 0 && r.top >= col.top - 0.5 && r.bottom <= mini.top + 0.5;
      }).length;
    });
  }

  /** Detail header from the back row to the end of the action row, and the text lines between title and actions. */
  async function detailHeaderMetrics(page: Page) {
    return page.evaluate(() => {
      const header = document.querySelector<HTMLElement>('.mw-content-column [data-testid="detail-header"]')!;
      const back = header.querySelector('button')!.getBoundingClientRect();
      const buttons = Array.from(header.querySelectorAll('button'));
      const actionsBottom = Math.max(...buttons.map((b) => b.getBoundingClientRect().bottom));
      const h1 = header.querySelector('h1')!;
      const textLines: { text: string; px: number; weight: number }[] = [];
      let el = h1.nextElementSibling as HTMLElement | null;
      while (el && !el.querySelector('button[aria-label^="Play"], button[aria-label="Shuffle"]')) {
        const target = (el.querySelector('p') as HTMLElement | null) ?? el;
        const cs = getComputedStyle(target);
        textLines.push({ text: (target.textContent || '').trim().slice(0, 40), px: parseFloat(cs.fontSize), weight: Number(cs.fontWeight) });
        el = el.nextElementSibling as HTMLElement | null;
      }
      const firstRow = document.querySelector('.mw-content-column [data-testid="mobile-list-row"]')?.getBoundingClientRect();
      return {
        height: actionsBottom - back.top,
        actionsToFirstRow: firstRow ? firstRow.top - actionsBottom : null,
        textLines,
      };
    });
  }

  async function openPlaylist(page: Page, name: RegExp) {
    await page.getByRole('navigation', { name: 'Mobile Navigation' }).getByRole('button', { name: 'Playlists' }).click();
    await page.locator('.mw-content-column').getByText(name).first().click();
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.mw-content-column [data-testid="mobile-list-row"]').first()).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(400);
  }

  test('PR-25 density: rows visible, header height, secondary text @phone-review', async ({ page }) => {
    // 390×844: >= 4 whole rows, header <= 55% of the viewport (47-song playlist with a 2-line title).
    await loadMobile(page, { width: 390, height: 844 });
    await openPlaylist(page, /hooks, no snares baby/i);
    expect(await wholeRowsAboveMiniPlayer(page), '390×844: whole song rows above the mini player').toBeGreaterThanOrEqual(4);
    const m390 = await detailHeaderMetrics(page);
    expect(m390.height, `390×844: detail header ${Math.round(m390.height)}px`).toBeLessThanOrEqual(844 * 0.55);
    expect(m390.actionsToFirstRow!, 'action row to first song').toBeLessThanOrEqual(8.5);
    for (const line of m390.textLines) {
      expect(line.px, `"${line.text}" size`).toBeLessThanOrEqual(14);
      expect(line.weight, `"${line.text}" weight`).toBeLessThanOrEqual(500);
    }
    // One meta line: owner joins it, no type word. (v27: PR-26 replaces the " · " with a 12px space; a hidden ", " is for screen readers.)
    const metaTexts = m390.textLines.map((l) => l.text);
    expect(metaTexts.some((t) => /^Midori\(VPN\),?\s*47 songs/.test(t)), `meta line: ${JSON.stringify(metaTexts)}`).toBe(true);
    expect(metaTexts.some((t) => /^Playlist\b/.test(t)), 'no "Playlist" type word').toBe(false);
    const small = await findSmallTargets(page);
    expect(small, `controls smaller than 44x44: ${JSON.stringify(small)}`).toEqual([]);

    // 360×740: >= 3 whole rows, on the long playlist and on My Favorites (the reported screen).
    await page.setViewportSize({ width: 360, height: 740 });
    await page.waitForTimeout(400);
    await page.locator('.mw-content-column').evaluate((el) => { el.scrollTop = 0; });
    expect(await wholeRowsAboveMiniPlayer(page), '360×740 long playlist: whole song rows').toBeGreaterThanOrEqual(3);

    // My Favorites lives in the default mock, not in this test's route fixture.
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.goto('/');
    await waitForHydration(page);
    await openPlaylist(page, /^My Favorites$/);
    expect(await wholeRowsAboveMiniPlayer(page), '360×740 My Favorites: whole song rows').toBeGreaterThanOrEqual(3);
  });

  test('PR-25 density: section spacing on Home and Mix @phone-review', async ({ page }) => {
    await loadMobile(page, { width: 390, height: 844 });
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });

    const spacing = () =>
      page.evaluate(() => {
        const col = document.querySelector<HTMLElement>('.mw-content-column')!;
        col.scrollTop = 0;
        const sections = Array.from(col.querySelectorAll<HTMLElement>('section')).filter((s) => {
          const r = s.getBoundingClientRect();
          return r.height > 0 && !s.parentElement?.closest('section');
        });
        const gaps = sections.slice(1).map((s, i) => Math.round(s.getBoundingClientRect().top - sections[i].getBoundingClientRect().bottom));
        const headerToContent = sections
          .map((s) => {
            const h = s.querySelector(':scope > header');
            const next = h?.nextElementSibling;
            return h && next ? Math.round(next.getBoundingClientRect().top - h.getBoundingClientRect().bottom) : null;
          })
          .filter((v): v is number => v !== null);
        const firstTop = sections[0] ? Math.round(sections[0].getBoundingClientRect().top - col.getBoundingClientRect().top) : null;
        return { count: sections.length, gaps, headerToContent, firstTop };
      });

    for (const tab of ['Home', 'Mix'] as const) {
      if (tab === 'Mix') {
        await nav.getByRole('button', { name: 'Mix' }).click();
        await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(300);
      }
      const s = await spacing();
      expect(s.count, `${tab}: sections found`).toBeGreaterThanOrEqual(2);
      for (const g of s.gaps) {
        expect(g, `${tab}: gap between sections ${JSON.stringify(s.gaps)}`).toBeGreaterThanOrEqual(16);
        expect(g, `${tab}: gap between sections ${JSON.stringify(s.gaps)}`).toBeLessThanOrEqual(24);
      }
      for (const g of s.headerToContent) {
        expect(g, `${tab}: section header to content ${JSON.stringify(s.headerToContent)}`).toBeLessThanOrEqual(8);
      }
      expect(s.firstTop!, `${tab}: page top padding`).toBeLessThanOrEqual(8);
    }
  });
});

test.describe('Phase 8c.4 Phone Review Checks', () => {
  const isPhone = (name: string) => name === 'iphone' || name === 'pixel';

  async function openPlaylist47(page: Page) {
    await page.getByRole('navigation', { name: 'Mobile Navigation' }).getByRole('button', { name: 'Playlists' }).click();
    await page.locator('.mw-content-column').getByText(/hooks, no snares baby/i).first().click();
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.mw-content-column [data-testid="mobile-list-row"]').first()).toBeVisible({ timeout: 10_000 });
  }

  test('PR-25 cover minimum @phone-review', async ({ page }, testInfo) => {
    test.skip(!isPhone(testInfo.project.name), 'Phone review checks run on iphone and pixel projects');
    await loadMobile(page, { width: 390, height: 844 });
    await openPlaylist47(page);
    // 160px at 390×844, 120px at 360×740, 96px at 360×640 and in landscape.
    const sizes = [
      { width: 390, height: 844, px: 160 },
      { width: 360, height: 740, px: 120 },
      { width: 360, height: 640, px: 96 },
      { width: 740, height: 360, px: 96 },
    ];
    for (const s of sizes) {
      await page.setViewportSize({ width: s.width, height: s.height });
      await page.waitForTimeout(300);
      const box = await page.locator('.mw-content-column [data-testid="detail-cover"]').boundingBox();
      expect(box, `${s.width}×${s.height}: cover box`).not.toBeNull();
      expect(expectedDetailCover(s.width, s.height)).toBe(s.px);
      expect(box!.width, `${s.width}×${s.height}: cover width`).toBeCloseTo(s.px, 0);
      expect(box!.height, `${s.width}×${s.height}: cover height`).toBeCloseTo(s.px, 0);
    }
  });

  test('PR-26 meta line without dots @phone-review', async ({ page }, testInfo) => {
    test.skip(!isPhone(testInfo.project.name), 'Phone review checks run on iphone and pixel projects');
    await loadMobile(page);
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    const contentCol = page.locator('.mw-content-column');
    const searchInput = page.getByPlaceholder(/Search/i).first();
    const palettes = [
      { name: 'pink', base: '#C2185B' },
      { name: 'yellow', base: '#FFEB3B' },
      { name: 'blue-gray', base: '#607D8B' },
      { name: 'dark', base: '#121212' },
    ];

    async function checkMeta(label: string, expected: { name: string | null; numbers: RegExp }) {
      const meta = contentCol.locator('[data-testid="detail-header"] [data-testid="detail-meta"]');
      await expect(meta, `${label}: meta line`).toBeVisible();
      const text = (await meta.innerText()).trim();
      expect(text, `${label}: meta line has no dot separators`).not.toMatch(/[·•]/);

      const parts = await meta.evaluate((m) => {
        const read = (el: Element | null) => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return { text: (el.textContent || '').trim(), left: r.left, right: r.right, weight: Number(cs.fontWeight) };
        };
        return {
          name: read(m.querySelector('[data-testid="detail-meta-name"]')),
          numbers: read(m.querySelector('[data-testid="detail-meta-numbers"]')),
        };
      });
      expect(parts.numbers, `${label}: numbers part`).not.toBeNull();
      expect(parts.numbers!.text, `${label}: numbers text`).toMatch(expected.numbers);
      expect(parts.numbers!.weight, `${label}: numbers weight`).toBe(400);
      if (expected.name === null) {
        expect(parts.name, `${label}: no name part`).toBeNull();
      } else {
        expect(parts.name, `${label}: name part`).not.toBeNull();
        expect(parts.name!.text).toBe(expected.name);
        expect(parts.name!.weight, `${label}: name weight`).toBe(500);
        const gap = parts.numbers!.left - parts.name!.right;
        expect(Math.abs(gap - 12), `${label}: gap between name and numbers is ${gap}px`).toBeLessThanOrEqual(1);
      }

      // Contrast of both parts on the four palettes, against the real rendered background (as PR-4):
      // the pixels drawn behind each part while its text is transparent. The worst pixel counts.
      for (const p of palettes) {
        const pal = generatePalette(p.base);
        const fgs = await meta.evaluate((m, vars) => {
          const root = document.documentElement;
          for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
          const out: Record<string, string> = {};
          for (const id of ['detail-meta-name', 'detail-meta-numbers']) {
            const el = m.querySelector<HTMLElement>(`[data-testid="${id}"]`);
            if (!el) continue;
            out[id] = getComputedStyle(el).color;
            el.style.setProperty('color', 'transparent', 'important');
          }
          return out;
        }, {
          '--color-bg': pal.bg, '--color-light': pal.light, '--color-muted': pal.muted, '--color-dark': pal.dark,
          '--color-vibrant': pal.vibrant, '--on-vibrant': pal.onVibrant, '--color-text-muted': pal.textMuted,
        });
        for (const [id, fg] of Object.entries(fgs)) {
          const box = await meta.locator(`[data-testid="${id}"]`).boundingBox();
          expect(box, `${label}: ${id} box`).not.toBeNull();
          const png = await page.screenshot({ clip: box!, animations: 'disabled', scale: 'css' });
          const ratio = await page.evaluate(async ({ b64, fgColor }) => {
            const toRgb = (color: string) => {
              const c = document.createElement('canvas');
              c.width = c.height = 1;
              const ctx = c.getContext('2d', { willReadFrequently: true })!;
              ctx.fillStyle = color;
              ctx.fillRect(0, 0, 1, 1);
              const d = ctx.getImageData(0, 0, 1, 1).data;
              return [d[0], d[1], d[2], d[3] / 255];
            };
            const lum = (r: number, g: number, b: number) => {
              const f = (v: number) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
              return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
            };
            const fgRgb = toRgb(fgColor);
            const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
            const c = document.createElement('canvas');
            c.width = bitmap.width; c.height = bitmap.height;
            const ctx = c.getContext('2d', { willReadFrequently: true })!;
            ctx.drawImage(bitmap, 0, 0);
            const px = ctx.getImageData(0, 0, c.width, c.height).data;
            let worst = Infinity;
            const a = fgRgb[3];
            for (let i = 0; i < px.length; i += 4) {
              const bg = [px[i], px[i + 1], px[i + 2]];
              const mixed = [0, 1, 2].map((k) => fgRgb[k] * a + bg[k] * (1 - a));
              const l1 = lum(mixed[0], mixed[1], mixed[2]); const l2 = lum(bg[0], bg[1], bg[2]);
              worst = Math.min(worst, (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
            }
            return worst;
          }, { b64: png.toString('base64'), fgColor: fg });
          expect(ratio, `${label}, ${p.name} palette: ${id} contrast ${ratio.toFixed(2)} on the rendered background`).toBeGreaterThanOrEqual(4.5);
        }
        await meta.evaluate((m) => {
          m.querySelectorAll<HTMLElement>('[data-testid^="detail-meta-"]').forEach((el) => el.style.removeProperty('color'));
        });
      }
    }

    // Playlist: "Midori(VPN)   47 songs, N min"
    await openPlaylist47(page);
    await checkMeta('Playlist', { name: 'Midori(VPN)', numbers: /^47 songs, \d/ });

    // Album: "Radiohead   1997, 12 songs"
    await searchInput.fill('OK Computer');
    await searchInput.press('Enter');
    await contentCol.getByRole('button', { name: /OK Computer/i }).first().click();
    await expect(page.getByRole('button', { name: 'Play album' })).toBeVisible({ timeout: 10_000 });
    await checkMeta('Album', { name: 'Radiohead', numbers: /^1997, 12 songs$/ });

    // Artist: numbers part only (the title is the name).
    await searchInput.fill('Radiohead');
    await searchInput.press('Enter');
    await contentCol.getByRole('button', { name: /Open artist Radiohead/i }).first().click();
    await expect(page.getByRole('button', { name: 'Play artist' })).toBeVisible({ timeout: 10_000 });
    await checkMeta('Artist', { name: null, numbers: /^1,234,567 followers/ });

    // Vibe: numbers part only.
    await nav.getByRole('button', { name: 'More' }).click();
    await page.getByRole('button', { name: /Vibes Genres/i }).click();
    await expect(page.getByText('Your top vibes')).toBeVisible({ timeout: 10_000 });
    await contentCol.getByRole('button', { name: /Open vibe/i }).first().click();
    await expect(page.getByRole('button', { name: /Back to Vibes/i })).toBeVisible({ timeout: 10_000 });
    await checkMeta('Vibe', { name: null, numbers: /^\d+ (song|songs|artist|artists)\b/ });
  });

  /**
   * PR-weight: every element with a Tailwind weight class renders that weight, and every
   * Fredoka text renders a loaded face (400, 500, 600 or 700).
   */
  async function weightIssues(page: Page, screen: string): Promise<string[]> {
    return page.evaluate((screenName) => {
      const BP: Record<string, number> = { sm: 640, md: 768, lg: 1024, xl: 1280, '2xl': 1536 };
      const W: Record<string, number> = {
        thin: 100, extralight: 200, light: 300, normal: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800, black: 900,
      };
      const LOADED = new Set([400, 500, 600, 700]);
      const vw = window.innerWidth;
      const issues: string[] = [];
      const describe = (el: Element) =>
        `${el.tagName.toLowerCase()} "${(el.textContent || '').trim().slice(0, 30)}"`;
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden') continue;
        const cls = el.getAttribute('class') || '';
        let expected: number | null = null;
        let bestBp = -1;
        for (const tok of cls.split(/\s+/)) {
          const m = tok.match(/^(?:(sm|md|lg|xl|2xl):)?!?font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black|\[(\d+)\])!?$/);
          if (!m) continue;
          const bp = m[1] ? BP[m[1]] : 0;
          if (vw < bp || bp < bestBp) continue;
          bestBp = bp;
          expected = m[3] ? Number(m[3]) : W[m[2]];
        }
        const weight = Number(cs.fontWeight);
        if (expected !== null && weight !== expected) {
          issues.push(`${screenName}: ${describe(el)} class ${expected}, renders ${weight}`);
        }
        const ownText = Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent || '').trim());
        if (ownText && /Fredoka/i.test(cs.fontFamily) && !LOADED.has(weight)) {
          issues.push(`${screenName}: ${describe(el)} renders ${weight}, no Fredoka face`);
        }
      }
      return issues;
    }, screen);
  }

  test('PR-weight font weights on phone screens @phone-review', async ({ page }, testInfo) => {
    test.skip(!isPhone(testInfo.project.name), 'Phone screens run on iphone and pixel projects');
    await loadMobile(page);
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    const issues: string[] = [];

    issues.push(...await weightIssues(page, 'Home'));

    await nav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    issues.push(...await weightIssues(page, 'Mix'));

    await openPlaylist47(page);
    issues.push(...await weightIssues(page, 'PlaylistDetail'));

    await nav.getByRole('button', { name: 'Playlists' }).click();
    await expect(page.getByPlaceholder('Filter playlists...')).toBeVisible({ timeout: 10_000 });
    issues.push(...await weightIssues(page, 'Playlists'));

    await nav.getByRole('button', { name: 'More', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 5_000 });
    issues.push(...await weightIssues(page, 'More'));
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 5_000 });

    await page.locator('[data-testid="mobile-mini-player"]').click();
    const npDialog = page.getByRole('dialog', { name: 'Now Playing' });
    await expect(npDialog.getByRole('button', { name: /Minimize/i })).toBeVisible({ timeout: 10_000 });
    issues.push(...await weightIssues(page, 'NowPlaying'));
    await npDialog.getByRole('button', { name: /Open Queue/i }).click();
    await expect(page.getByRole('dialog', { name: /Queue/i })).toBeVisible({ timeout: 10_000 });
    issues.push(...await weightIssues(page, 'Queue'));

    expect(issues, `weight problems:\n${issues.join('\n')}`).toEqual([]);
  });

  test('PR-weight font weights on desktop Home @phone-review', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop Home runs on the desktop project');
    await setupPhoneReviewRoutes(page);
    await page.goto('/');
    await waitForHydration(page);
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 15_000 });
    await page.evaluate(() => document.fonts.ready);
    const issues = await weightIssues(page, 'DesktopHome');
    expect(issues, `weight problems:\n${issues.join('\n')}`).toEqual([]);
  });

  test('PR-27 Home card play badge inside the cushion @phone-review', async ({ page }, testInfo) => {
    const name = testInfo.project.name;
    test.skip(!isPhone(name) && name !== 'desktop', 'Runs on iphone and pixel at 390, and on desktop at 1024 and 1440');
    // The wide card is larger and its badge sits further in (lg:bottom-5 lg:right-5): check it too (review of 22 Dec 2026).
    const sizes = name === 'desktop' ? [{ width: 1024, height: 768 }, { width: 1440, height: 900 }] : [{ width: 390, height: 844 }];
    for (const size of sizes) {
      await loadMobile(page, size);
      const homeCards = page.locator('.mw-content-column [data-testid="home-playlist-card"]');
      await expect(homeCards.first()).toBeVisible();
      // The play badge must sit fully inside the cushion, with at least 2px of cover around it.
      // Points on the badge circle (radius + 2px) are tested against |x|^2.9 + |y|^2.9 <= 1 (CUSHION_PATH).
      const cards = await homeCards.all();
      expect(cards.length, `${size.width}: Home must show Continue Listening cards`).toBeGreaterThan(0);
      for (const card of cards) {
        const worst = await card.evaluate((root) => {
          const cover = root.querySelector<HTMLElement>('[data-cushion]');
          const badge = root.querySelector<HTMLElement>('[data-testid="home-card-play"]');
          if (!cover || !badge) return null;
          const c = cover.getBoundingClientRect();
          const b = badge.getBoundingClientRect();
          const ax = c.width / 2, ay = c.height / 2, cx = c.left + ax, cy = c.top + ay;
          const r = b.width / 2 + 2, bx = b.left + b.width / 2, by = b.top + b.height / 2;
          let max = 0;
          for (let i = 0; i < 72; i++) {
            const t = (i * Math.PI) / 36;
            const x = (bx + r * Math.cos(t) - cx) / ax;
            const y = (by + r * Math.sin(t) - cy) / ay;
            max = Math.max(max, Math.abs(x) ** 2.9 + Math.abs(y) ** 2.9);
          }
          return max;
        });
        expect(worst, `${size.width}: Home card: missing [data-cushion] or the play badge`).not.toBeNull();
        expect(worst!, `${size.width}: Home card: the play badge must sit inside the cushion with 2px to spare`).toBeLessThanOrEqual(1);
      }
    }
  });

  /** Opens the album "OK Computer" from search. */
  async function openOkComputer(page: Page) {
    const searchInput = page.getByPlaceholder(/Search/i).first();
    await searchInput.fill('OK Computer');
    await searchInput.press('Enter');
    await page.locator('.mw-content-column').getByRole('button', { name: /OK Computer/i }).first().click();
    await expect(page.getByRole('button', { name: 'Play album' })).toBeVisible({ timeout: 10_000 });
  }

  test('PR-33 album save button uses the mini player star @phone-review', async ({ page }, testInfo) => {
    test.skip(!isPhone(testInfo.project.name), 'Phone review checks run on iphone and pixel projects');
    await loadMobile(page, { width: 390, height: 844 });
    // Album save and remove are answered here, so no request leaves the page.
    await page.route(
      (url) => url.pathname.endsWith('/api/spotify/proxy/me/library'),
      async (route) => {
        const method = route.request().method();
        if (method === 'PUT' || method === 'DELETE') {
          await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
          return;
        }
        await route.fallback();
      },
    );

    // The mock library says every item is saved, so the mini player shows the filled star.
    const miniStar = page.locator('[data-testid="mobile-mini-player"]').getByRole('button', { name: 'Remove from Liked Songs' });
    await expect(miniStar, 'mini player star (a track must be loaded)').toBeVisible({ timeout: 10_000 });

    const starOf = (btn: Locator) =>
      btn.evaluate((b) => {
        const svg = b.querySelector('svg');
        const path = svg?.querySelector('path');
        if (!svg || !path) return null;
        const cs = getComputedStyle(path);
        return {
          d: path.getAttribute('d'),
          viewBox: svg.getAttribute('viewBox'),
          size: svg.getAttribute('width'),
          fill: cs.fill,
          stroke: cs.stroke,
          strokeWidth: cs.strokeWidth,
        };
      });
    const mini = await starOf(miniStar);
    expect(mini, 'mini player star svg').not.toBeNull();

    await openOkComputer(page);
    const header = page.locator('.mw-content-column [data-testid="detail-header"]');
    const removeBtn = header.getByRole('button', { name: 'Remove from library' });
    const saveBtn = header.getByRole('button', { name: 'Save to library' });

    // Saved: the same star as the mini player's saved state, and aria-pressed="true".
    await expect(removeBtn).toBeVisible();
    await expect(removeBtn).toHaveAttribute('aria-pressed', 'true');
    expect(await starOf(removeBtn), 'saved: the mini player star, filled').toEqual(mini);

    // Confetti is only for Liked Songs: record it if it ever appears from here on.
    await page.evaluate(() => {
      const w = window as unknown as { __pr33Confetti?: boolean };
      w.__pr33Confetti = false;
      new MutationObserver(() => {
        if (document.querySelector('[data-testid="like-confetti"]')) w.__pr33Confetti = true;
      }).observe(document.body, { childList: true, subtree: true });
    });

    // Not saved: the same star outline as the mini player's unsaved state (no fill, 2px in --color-dark).
    await removeBtn.click();
    await expect(saveBtn).toBeVisible();
    await expect(saveBtn).toHaveAttribute('aria-pressed', 'false');
    const outline = await starOf(saveBtn);
    const dark = await page.evaluate(() => {
      const t = document.createElement('span');
      t.style.color = 'var(--color-dark)';
      document.body.appendChild(t);
      const c = getComputedStyle(t).color;
      t.remove();
      return c;
    });
    expect(outline, 'not saved: star svg').not.toBeNull();
    expect({ d: outline!.d, viewBox: outline!.viewBox, size: outline!.size }, 'not saved: the same star shape').toEqual({
      d: mini!.d, viewBox: mini!.viewBox, size: mini!.size,
    });
    expect(outline!.fill, 'not saved: no fill').toBe('none');
    expect(outline!.stroke, 'not saved: outline in --color-dark').toBe(dark);
    expect(outline!.strokeWidth, 'not saved: 2px outline').toBe('2px');

    // Save again: still no confetti. The confetti layer is a lazy chunk that mounts within its 950ms burst,
    // so the observer watches for 1s after the click.
    await saveBtn.click();
    await expect(removeBtn).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(1000);
    const confetti = await page.evaluate(() => (window as unknown as { __pr33Confetti?: boolean }).__pr33Confetti);
    expect(confetti, 'saving an album shows no confetti').toBe(false);
  });

  test('PR-34 desktop album save: the star, no confetti @phone-review', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'The desktop album actions run on the desktop project');
    await setupPhoneReviewRoutes(page);
    // Album save and remove are answered here, so no request leaves the page.
    await page.route(
      (url) => url.pathname.endsWith('/api/spotify/proxy/me/library'),
      async (route) => {
        const method = route.request().method();
        if (method === 'PUT' || method === 'DELETE') {
          await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
          return;
        }
        await route.fallback();
      },
    );
    await page.goto('/');
    await waitForHydration(page);
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 15_000 });

    const contentCol = page.locator('.mw-content-column');
    await page.getByRole('textbox', { name: 'Search songs, artists, playlists' }).fill('OK Computer');
    await contentCol.getByRole('button', { name: 'Open album OK Computer' }).first().click();
    await expect(page.getByRole('heading', { name: 'OK Computer' })).toBeVisible({ timeout: 10_000 });

    // The mock library says every item is saved.
    const removeBtn = contentCol.getByRole('button', { name: 'Remove album from Library' });
    const saveBtn = contentCol.getByRole('button', { name: 'Save album to Library' });
    await expect(removeBtn).toBeVisible();
    await removeBtn.click();
    await expect(saveBtn).toBeVisible();

    // Confetti is only for saving a song to Liked Songs. The confetti layer is a lazy chunk that
    // mounts within its 950ms burst, so the observer watches for 1s after the click.
    await page.evaluate(() => {
      const w = window as unknown as { __pr34Confetti?: boolean };
      w.__pr34Confetti = false;
      new MutationObserver(() => {
        if (document.querySelector('[data-testid="like-confetti"]')) w.__pr34Confetti = true;
      }).observe(document.body, { childList: true, subtree: true });
    });
    await saveBtn.click();
    await expect(removeBtn).toBeVisible();
    await page.waitForTimeout(1000);
    const confetti = await page.evaluate(() => (window as unknown as { __pr34Confetti?: boolean }).__pr34Confetti);
    expect(confetti, 'saving an album shows no confetti').toBe(false);

    // The state is in aria-pressed, and the icon is the same star as the song star (LikeButton).
    await expect(removeBtn).toHaveAttribute('aria-pressed', 'true');
    const shape = (btn: Locator) =>
      btn.evaluate((b) => {
        const svg = b.querySelector('svg');
        return { d: svg?.querySelector('path')?.getAttribute('d') ?? null, viewBox: svg?.getAttribute('viewBox') ?? null };
      });
    const songStar = page.getByRole('button', { name: /^(Save to|Remove from) Liked Songs$/ }).first();
    await expect(songStar, 'a song star (LikeButton) on the page to compare with').toBeAttached();
    expect(await shape(removeBtn), 'album star = song star').toEqual(await shape(songStar));
  });

  test('PR-36 fonts are self-hosted @phone-review', async ({ page }, testInfo) => {
    sameElsewhere(testInfo, 'iphone-reduced', 'desktop');
    // Google Fonts sent one of two CSS versions; with the second, bold Fredoka text was 2px narrower
    // and the Memories screenshot failed. The site now serves its own font files.
    const googleRequests: string[] = [];
    page.on('request', (request) => {
      if (/fonts\.(googleapis|gstatic)\.com/.test(request.url())) googleRequests.push(request.url());
    });
    await setupPhoneReviewRoutes(page);
    await page.goto('/');
    await waitForHydration(page);
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 15_000 });

    // Every Fredoka weight the app uses loads, from the site's own /fonts/ folder.
    const fonts = await page.evaluate(async () => {
      const loaded: Record<string, number> = {};
      for (const weight of [400, 500, 600, 700]) {
        loaded[weight] = (await document.fonts.load(`${weight} 16px Fredoka`, 'Aa')).length;
      }
      const files = (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
        .map((entry) => entry.name)
        .filter((name) => /fredoka/i.test(name));
      return { loaded, files, origin: location.origin };
    });
    expect(googleRequests, 'no request to Google Fonts').toEqual([]);
    expect(fonts.loaded, 'a Fredoka face loads for each weight').toEqual({ 400: 1, 500: 1, 600: 1, 700: 1 });
    expect(fonts.files, 'Fredoka comes from /fonts/').toContain(`${fonts.origin}/fonts/fredoka-v17-latin.woff2`);
  });
});

/**
 * Live-test fixes (plan of 20 Dec 2026, after 8c.4): PR-38 to PR-39, PR-5, the Queue part of PR-12,
 * PR-23 and the star-message check.
 */
test.describe('Live-test fixes Phone Review Checks', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone' && testInfo.project.name !== 'pixel',
      'Phone review checks run on iphone and pixel projects'
    );
  });

  const panelOf = (page: Page) => page.locator('.mw-now-playing-panel');

  async function openNowPlaying(page: Page) {
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(panelOf(page)).toHaveAttribute('data-sheet-state', 'open', { timeout: 15_000 });
  }

  async function openQueue(page: Page) {
    await openNowPlaying(page);
    await panelOf(page).getByRole('button', { name: 'Open Queue' }).click();
    const queue = page.getByRole('dialog', { name: /Queue/i });
    await expect(queue).toBeVisible({ timeout: 10_000 });
    // The sheet slides in: wait until its box stops moving.
    await expect
      .poll(async () => {
        const a = await queue.boundingBox();
        await page.waitForTimeout(120);
        const b = await queue.boundingBox();
        return a && b ? Math.abs(a.y - b.y) : 99;
      }, { timeout: 5_000 })
      .toBeLessThan(0.5);
    return queue;
  }

  /**
   * Running animations on the Now Playing vinyl, and the tide waves behind it.
   * The waves are a canvas (21 Dec 2026: they were 14 bars before). They move if the picture changes:
   * this reads the picture, then reads it again up to 4 times in 600 ms.
   */
  const nowPlayingMotion = (page: Page) =>
    page.evaluate(async () => {
      const panel = document.querySelector('.mw-now-playing-panel');
      const running = (el: Element) => el.getAnimations().filter((a) => a.playState === 'running');
      const img = panel?.querySelector('.vinyl-face img');
      const canvas = panel?.querySelector<HTMLCanvasElement>('canvas.soundwave-tide') ?? null;
      const picture = () => {
        if (!canvas || !canvas.width || !canvas.height) return 0;
        const data = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
        if (!data) return 0;
        let sum = 0;
        for (let i = 3; i < data.length; i += 4) sum = (sum * 31 + data[i]) | 0;
        return sum;
      };
      const first = picture();
      let changed = false;
      for (let i = 0; i < 4 && !changed; i++) {
        await new Promise((resolve) => setTimeout(resolve, 150));
        changed = picture() !== first;
      }
      return {
        sheet: panel?.getAttribute('data-sheet-state') ?? null,
        vinyl: img ? running(img).filter((a) => (a as CSSAnimation).animationName === 'vinyl-spin').length : 0,
        waves: changed ? 'move' : 'still',
        // an empty canvas does not count as waves at rest
        drawn: first !== 0,
      };
    });

  const setPageHidden = (page: Page, hidden: boolean) =>
    page.evaluate((isHidden) => {
      if (isHidden) {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      } else {
        delete (document as unknown as Record<string, unknown>).hidden;
        delete (document as unknown as Record<string, unknown>).visibilityState;
      }
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);

  test('PR-38 vinyl and waves move while a song plays @phone-review', async ({ page }) => {
    test.setTimeout(120_000);
    await loadMobile(page);
    const panel = panelOf(page);
    const moves = (label: string) =>
      expect.poll(() => nowPlayingMotion(page), { message: `${label}: the vinyl runs and the waves move`, timeout: 6_000 })
        .toEqual({ sheet: 'open', vinyl: 1, waves: 'move', drawn: true });
    // While the panel is open, the waves at rest are one still picture: drawn, and it does not change.
    const still = (label: string, sheet: string) =>
      expect.poll(() => nowPlayingMotion(page), { message: `${label}: nothing runs`, timeout: 6_000 })
        .toMatchObject(sheet === 'open' ? { sheet, vinyl: 0, waves: 'still', drawn: true } : { sheet, vinyl: 0, waves: 'still' });

    await still('closed', 'closed');

    // 1. open by a tap
    await openNowPlaying(page);
    await moves('open by a tap');

    // 2. a drag that springs back
    await page.mouse.move(100, 32);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) {
      await page.mouse.move(100, 32 + i * 11);
      await page.waitForTimeout(20);
    }
    await page.mouse.up();
    await page.waitForTimeout(900);
    await moves('a drag that springs back');

    // 3. the Queue opens and closes over Now Playing
    await panel.getByRole('button', { name: 'Open Queue' }).click();
    const queue = page.getByRole('dialog', { name: /Queue/i });
    await expect(queue).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press('Escape');
    await expect(queue).toHaveCount(0, { timeout: 5_000 });
    await moves('the Queue closed again');

    // 4. minimize, then open again
    await panel.getByRole('button', { name: 'Minimize Now Playing' }).click();
    await still('minimized', 'closed');
    await openNowPlaying(page);
    await moves('open again');

    // 5. a track change
    const title = panel.locator('h3').first();
    const before = await title.textContent();
    await panel.getByRole('button', { name: 'Next track' }).click();
    await expect(title).not.toHaveText(before ?? '', { timeout: 5_000 });
    await page.waitForTimeout(1300);
    await moves('after a track change');

    // 6. the page is hidden, then shown
    await setPageHidden(page, true);
    await still('page hidden', 'open');
    await setPageHidden(page, false);
    await moves('page shown again');

    // 7. pause, then play
    // The play button "breathes" while a song plays, so it is never stable for Playwright: force the tap.
    await panel.getByRole('button', { name: 'Pause', exact: true }).click({ force: true });
    await still('paused', 'open');
    await panel.getByRole('button', { name: 'Play', exact: true }).click({ force: true });
    await moves('playing again');

    // 8. reduced motion: nothing runs
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await still('reduced motion', 'open');
  });

  test('PR-38 Queue playing icon moves while a song plays @phone-review', async ({ page }) => {
    await setupQueueMocks(page);
    await loadMobile(page);
    const queue = await openQueue(page);
    const icon = queue.locator('[data-testid="queue-playing-icon"]');
    await expect(icon, 'the playing icon beside NOW PLAYING').toBeVisible({ timeout: 5_000 });

    const iconMotion = () =>
      icon.evaluate((el) => {
        const bars = Array.from(el.children);
        const props = new Set<string>();
        let running = 0;
        for (const bar of bars) {
          const anims = bar.getAnimations().filter((a) => a.playState === 'running');
          if (anims.length > 0) running += 1;
          for (const anim of anims) {
            const frames = (anim.effect as KeyframeEffect | null)?.getKeyframes() ?? [];
            for (const frame of frames) {
              for (const key of Object.keys(frame)) {
                if (!['offset', 'computedOffset', 'easing', 'composite'].includes(key)) props.add(key);
              }
            }
          }
        }
        return { bars: bars.length, running, props: Array.from(props).sort() };
      });

    await expect.poll(iconMotion, { message: 'playing: 3 bars move with transform only', timeout: 5_000 })
      .toEqual({ bars: 3, running: 3, props: ['transform'] });

    // Paused: the icon stops. Pause from the store's own control path (the mini player is covered).
    await page.keyboard.press('Escape');
    await expect(queue).toHaveCount(0, { timeout: 5_000 });
    await panelOf(page).getByRole('button', { name: 'Pause', exact: true }).click({ force: true });
    await panelOf(page).getByRole('button', { name: 'Open Queue' }).click();
    await expect(icon).toBeVisible({ timeout: 10_000 });
    await expect.poll(iconMotion, { message: 'paused: no bar moves', timeout: 5_000 })
      .toMatchObject({ bars: 3, running: 0 });

    // Reduced motion: the icon doesn't move while the song plays.
    await page.keyboard.press('Escape');
    await expect(queue).toHaveCount(0, { timeout: 5_000 });
    await panelOf(page).getByRole('button', { name: 'Play', exact: true }).click({ force: true });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await panelOf(page).getByRole('button', { name: 'Open Queue' }).click();
    await expect(icon).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(300);
    expect((await iconMotion()).running, 'reduced motion: no bar moves').toBe(0);
  });

  test('PR-5 queue opens full height @phone-review', async ({ page }) => {
    await setupQueueMocks(page);
    await loadMobile(page);
    const queue = await openQueue(page);
    const viewport = page.viewportSize()!;

    const box = await queue.boundingBox();
    expect(box!.y, 'the Queue top is within 64px of the top safe area').toBeLessThanOrEqual(64);
    expect(box!.y + box!.height, 'the Queue reaches the bottom of the screen').toBeGreaterThanOrEqual(viewport.height - 1);

    const rows = queue.locator('[data-testid="mobile-list-row"]');
    await expect(rows.first()).toBeVisible({ timeout: 10_000 });
    const footer = queue.locator('[data-testid="queue-footer"]');
    await expect(footer).toBeVisible();

    const wholeRows = async () => {
      const footerTop = (await footer.boundingBox())!.y;
      const listTop = (await queue.locator('[data-testid="queue-list"]').boundingBox())!.y;
      const boxes = await rows.evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; }));
      return boxes.filter((r) => r.top >= listTop - 0.5 && r.bottom <= footerTop + 0.5).length;
    };
    const visible = await wholeRows();
    expect(visible, 'at least 6 whole song rows (PR-5)').toBeGreaterThanOrEqual(6);
    expect(visible, 'at least 8 whole song rows at 390x844 (the plan target)').toBeGreaterThanOrEqual(8);

    // Scrolled to the end, the footer covers no row.
    await queue.locator('[data-testid="queue-list"]').evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await page.waitForTimeout(150);
    await expect(rows.last()).toBeVisible();
    const last = (await rows.last().boundingBox())!;
    const footerBox = (await footer.boundingBox())!;
    expect(last.y + last.height, 'the last row ends above the footer').toBeLessThanOrEqual(footerBox.y + 0.5);
  });

  test('PR-5 queue count says "1 song" for one song @phone-review', async ({ page }) => {
    await setupQueueMocks(page, { queueLength: 1, recentLength: 1 });
    await loadMobile(page);
    const queue = await openQueue(page);
    await expect(queue.locator('[data-testid="mobile-list-row"]')).toHaveCount(1, { timeout: 10_000 });
    const text = await queue.innerText();
    expect(text).not.toMatch(/\b1\s+(tracks|songs)\b/i);
    await expect(queue.locator('[data-testid="queue-footer"]')).toContainText(/^1 song\b/);
  });

  test('PR-12 Queue rows use the shared row @phone-review', async ({ page }) => {
    await setupQueueMocks(page);
    await loadMobile(page);
    const queue = await openQueue(page);
    const rows = queue.locator('[data-testid="mobile-list-row"]');
    await expect(rows.first()).toBeVisible({ timeout: 10_000 });

    const rowFacts = () =>
      rows.evaluateAll((els) =>
        els.map((row) => {
          const sub = row.querySelector<HTMLElement>('[data-testid="row-subtitle"]');
          const title = row.querySelector<HTMLElement>('[data-testid="row-title"]');
          const subStyle = sub ? getComputedStyle(sub) : null;
          return {
            labels: Array.from(row.querySelectorAll('button[aria-label]')).map((b) => b.getAttribute('aria-label')),
            line2: (sub?.textContent ?? '').trim(),
            line2Bg: subStyle?.backgroundColor ?? '',
            line2Border: subStyle ? parseFloat(subStyle.borderTopWidth) : -1,
            // A row number would be a text node of digits only.
            hasNumber: Array.from(row.querySelectorAll('span, div')).some((el) => el.children.length === 0 && /^\d+$/.test((el.textContent ?? '').trim())),
            titleShare: title ? title.getBoundingClientRect().width / row.getBoundingClientRect().width : 0,
            height: row.getBoundingClientRect().height,
          };
        })
      );

    // Up Next: Remove (x) replaces Add to queue.
    const upNext = await rowFacts();
    expect(upNext.length, '20 Up Next rows').toBe(20);
    for (const [i, row] of upNext.entries()) {
      expect(row.labels, `Up Next row ${i + 1}: trailing icons`).toEqual(['Remove from queue', 'Add to playlist']);
      expect(row.line2, `Up Next row ${i + 1}: line 2`).toMatch(/^Radiohead · \d+:\d{2}$/);
      expect(row.hasNumber, `Up Next row ${i + 1}: no row number`).toBe(false);
      expect(row.line2Bg).toBe('rgba(0, 0, 0, 0)');
      expect(row.line2Border).toBe(0);
      expect(row.titleShare, `Up Next row ${i + 1}: title width`).toBeGreaterThanOrEqual(0.5);
      expect(row.height).toBeGreaterThanOrEqual(64);
      expect(row.height).toBeLessThanOrEqual(72);
    }

    // The section title and its note are on two lines, and each count shows once (in its tab).
    const headerFacts = () =>
      queue.evaluate((dialog) => {
        const title = dialog.querySelector('[data-testid="queue-section-title"]');
        const note = dialog.querySelector('[data-testid="queue-section-note"]');
        const t = title?.getBoundingClientRect();
        const n = note?.getBoundingClientRect();
        return {
          found: !!title && !!note,
          stacked: !!t && !!n && n.top >= t.bottom - 0.5,
          titleText: (title?.textContent ?? '').trim(),
          noteSmaller: !!title && !!note && parseFloat(getComputedStyle(note).fontSize) < parseFloat(getComputedStyle(title).fontSize),
          // Round 3 (23 Dec 2026): the tab shows the count in a chip, and its name is what it shows ("Up Next 20").
          tabs: Array.from(dialog.querySelectorAll('[data-testid="queue-tabs"] button')).map((tab) => (tab.textContent ?? '').replace(/\s+/g, ' ').trim()),
          tabChips: Array.from(dialog.querySelectorAll('[data-testid="queue-tabs"] [data-testid="count-pop"]')).map((chip) => (chip.textContent ?? '').trim()),
          heading: (dialog.querySelector('h1, h2')?.textContent ?? '').trim(),
        };
      });
    const upNextHeader = await headerFacts();
    expect(upNextHeader.found, 'section title and note').toBe(true);
    expect(upNextHeader.stacked, 'the note is on its own line under the title').toBe(true);
    expect(upNextHeader.noteSmaller, 'the note is smaller than the title').toBe(true);
    expect(upNextHeader.titleText, 'no count in the section title').not.toMatch(/\d/);
    expect(upNextHeader.heading, 'the header is "Queue" with no count pill').toBe('Queue');
    expect(upNextHeader.tabs).toEqual(['Up Next 20', 'Recently Played 20']);
    expect(upNextHeader.tabChips, 'each count shows in its tab chip').toEqual(['20', '20']);

    // Remove keeps today's behavior: the song leaves Up Next.
    await rows.first().getByRole('button', { name: 'Remove from queue', exact: true }).click();
    await expect(rows).toHaveCount(19);
    await expect(queue.getByRole('button', { name: 'Up Next 19', exact: true })).toBeVisible();
    await expect(queue.getByTestId('queue-tabs').getByTestId('count-pop').first()).toHaveText('19');

    // Recently Played: Add to queue and Add to playlist, with the time in line 2.
    await queue.getByRole('button', { name: /^Recently Played/ }).click();
    await expect(queue.getByText('Recent Song 1', { exact: true })).toBeVisible({ timeout: 10_000 });
    const recent = await rowFacts();
    expect(recent.length, '20 Recently Played rows').toBe(20);
    for (const [i, row] of recent.entries()) {
      expect(row.labels, `Recent row ${i + 1}: trailing icons`).toEqual(['Add to queue', 'Add to playlist']);
      expect(row.line2, `Recent row ${i + 1}: line 2`).toMatch(/^Radiohead · \d+:\d{2} · (\d+(m|h|d|w|mo|y) ago|Just now)$/);
      expect(row.hasNumber, `Recent row ${i + 1}: no row number`).toBe(false);
      expect(row.titleShare, `Recent row ${i + 1}: title width`).toBeGreaterThanOrEqual(0.5);
    }
    const recentHeader = await headerFacts();
    expect(recentHeader.stacked, 'Recently Played: the note is under the title').toBe(true);
    expect(recentHeader.titleText).not.toMatch(/\d/);

    // Every control in the Queue is at least 44x44, and axe finds nothing serious.
    const small = await findSmallTargets(page, '[role="dialog"]:has([data-testid="queue-list"])');
    expect(small, `Queue controls smaller than 44x44: ${JSON.stringify(small)}`).toEqual([]);
    // axe on the Queue only. Now Playing is under it and its progress bar moves each second, so the
    // "page is still" wait of the shared helper can run out here.
    const queueSelector = '[role="dialog"]:has([data-testid="queue-list"])';
    await page.waitForFunction(
      (selector) => {
        const dialog = document.querySelector(selector);
        return document.getAnimations().every((a) => {
          const target = (a.effect as KeyframeEffect | null)?.target;
          if (!dialog || !target || !dialog.contains(target)) return true;
          return a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity;
        });
      },
      queueSelector,
      { timeout: 5_000 }
    );
    const axe = await new AxeBuilder({ page }).include(queueSelector).analyze();
    const severe = axe.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.html.slice(0, 120)) }));
    expect(severe, `Queue: serious or critical axe problems: ${JSON.stringify(severe, null, 2)}`).toEqual([]);

    // A tap on a row plays it.
    await queue.getByRole('button', { name: /^Up Next/ }).click();
    await expect(queue.getByText('Queue Song 2', { exact: true })).toBeVisible();
    await queue.locator('[data-testid="mobile-list-row"]').first().locator('.mw-row-main').click();
    await page.keyboard.press('Escape');
    await expect(panelOf(page).locator('h3').first()).toHaveText('Queue Song 2', { timeout: 5_000 });
  });

  test('PR-23 More button morph @phone-review', async ({ page }) => {
    await loadMobile(page);
    const nav = page.locator('nav[aria-label="Mobile Navigation"]');
    const more = nav.locator('button[aria-haspopup="dialog"]');
    const icon = more.locator('[data-testid="more-icon"]');
    const drawer = page.getByRole('dialog', { name: 'Explore & Library' });

    // Closed
    await expect(more).toHaveText('More');
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await expect(icon).toHaveAttribute('data-state', 'dots');

    // The morph uses only transform and opacity. Collect what runs on the icon parts from the tap on.
    await icon.evaluate((el) => {
      const seen = new Set<string>();
      (window as unknown as { __moreMorph: Set<string> }).__moreMorph = seen;
      for (const type of ['transitionrun', 'animationstart']) {
        el.addEventListener(type, (event) => {
          const e = event as TransitionEvent & AnimationEvent;
          seen.add(e.propertyName || `animation:${e.animationName}`);
        });
      }
    });
    await more.click();
    await expect(drawer).toBeVisible({ timeout: 5_000 });
    await expect(more).toHaveText('Close');
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await expect(icon).toHaveAttribute('data-state', 'close');
    const morphProps = await page.evaluate(() => Array.from((window as unknown as { __moreMorph: Set<string> }).__moreMorph).sort());
    expect(morphProps.length, 'the icon parts animate').toBeGreaterThan(0);
    expect(morphProps.filter((p) => p !== 'transform' && p !== 'opacity'), 'only transform and opacity animate').toEqual([]);

    // While the drawer is open, the bottom bar stays in view: the drawer and its backdrop end above it.
    await page.waitForTimeout(600);
    const navBox = (await nav.boundingBox())!;
    const drawerBox = (await drawer.boundingBox())!;
    expect(drawerBox.y + drawerBox.height, 'the drawer ends above the bottom bar').toBeLessThanOrEqual(navBox.y + 0.5);
    const backdropBox = (await page.locator('[data-sheet-backdrop]').boundingBox())!;
    expect(backdropBox.y + backdropBox.height, 'the dim layer ends above the bottom bar').toBeLessThanOrEqual(navBox.y + 0.5);
    // The dim strip above the drawer stays tall enough to tap (a 20px strip came from a first build).
    expect(drawerBox.y, 'the dim strip above the drawer is at least 44px tall').toBeGreaterThanOrEqual(44);
    // The last item of the drawer can be reached: Logout is whole and above the bottom bar.
    const logout = drawer.getByRole('button', { name: 'Logout' });
    await logout.scrollIntoViewIfNeeded();
    const logoutBox = (await logout.boundingBox())!;
    expect(logoutBox.y + logoutBox.height, 'Logout is above the bottom bar').toBeLessThanOrEqual(navBox.y + 0.5);

    const closedAgain = async (how: string) => {
      await expect(drawer, `${how}: the drawer closes`).toHaveCount(0, { timeout: 5_000 });
      await expect(more, how).toHaveText('More');
      await expect(more, how).toHaveAttribute('aria-expanded', 'false');
      await expect(icon, how).toHaveAttribute('data-state', 'dots');
    };

    // Escape
    await page.keyboard.press('Escape');
    await closedAgain('Escape');

    // A tap on the backdrop
    await more.click();
    await expect(drawer).toBeVisible({ timeout: 5_000 });
    await page.waitForTimeout(700);
    await page.mouse.click(navBox.width / 2, 20);
    await closedAgain('backdrop tap');

    // The Close button of the drawer
    await more.click();
    await expect(drawer).toBeVisible({ timeout: 5_000 });
    await drawer.getByRole('button', { name: 'Close menu' }).click();
    await closedAgain('Close button');

    // A tap on the x itself
    await more.click();
    await expect(drawer).toBeVisible({ timeout: 5_000 });
    await page.waitForTimeout(700);
    const moreBox = (await more.boundingBox())!;
    await page.mouse.click(moreBox.x + moreBox.width / 2, moreBox.y + moreBox.height / 2);
    await closedAgain('tap on the x');

    // Reduced motion: the icon swaps without animation.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => (window as unknown as { __moreMorph: Set<string> }).__moreMorph.clear());
    await more.click();
    await expect(icon).toHaveAttribute('data-state', 'close');
    await page.waitForTimeout(350);
    expect(await page.evaluate(() => Array.from((window as unknown as { __moreMorph: Set<string> }).__moreMorph)), 'reduced motion: nothing animates').toEqual([]);
    expect(await icon.evaluate((el) => el.getAnimations({ subtree: true }).length), 'reduced motion: no running animation').toBe(0);
  });

  test('PR-39 Hello Kitty in the header goes to Home @phone-review', async ({ page }) => {
    await loadMobile(page);
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    const kitty = page.locator('.mw-player-header').getByRole('button', { name: 'Go to Home' });
    await expect(kitty).toBeVisible();
    const box = (await kitty.boundingBox())!;
    expect(box.width, 'touch area width').toBeGreaterThanOrEqual(44);
    expect(box.height, 'touch area height').toBeGreaterThanOrEqual(44);

    const watchIcon = () =>
      kitty.evaluate((el) => {
        const seen: string[] = [];
        (window as unknown as { __kittyMotion: string[] }).__kittyMotion = seen;
        el.addEventListener('animationstart', (event) => {
          const name = (event as AnimationEvent).animationName;
          const anim = (event.target as Element).getAnimations().find((a) => (a as CSSAnimation).animationName === name);
          const frames = (anim?.effect as KeyframeEffect | null)?.getKeyframes() ?? [];
          for (const frame of frames) {
            for (const key of Object.keys(frame)) {
              if (!['offset', 'computedOffset', 'easing', 'composite'].includes(key)) seen.push(key);
            }
          }
          if (frames.length) return;
          // On a busy main thread this event can run after the short tap animation has ended, and
          // getAnimations() no longer lists it (1 failure in 7 Docker runs). Read its @keyframes instead.
          const walk = (rules: CSSRuleList) => {
            for (const rule of Array.from(rules)) {
              if (rule instanceof CSSKeyframesRule && rule.name === name) {
                for (const frame of Array.from(rule.cssRules) as CSSKeyframeRule[]) {
                  for (let i = 0; i < frame.style.length; i++) {
                    // getKeyframes() reports these as easing and composite, which the check leaves out.
                    if (!['animation-timing-function', 'animation-composition'].includes(frame.style[i])) seen.push(frame.style[i]);
                  }
                }
              } else if ('cssRules' in rule) {
                walk((rule as CSSGroupingRule).cssRules);
              }
            }
          };
          for (const sheet of Array.from(document.styleSheets)) {
            try { walk(sheet.cssRules); } catch { /* a sheet from another origin */ }
          }
        });
      });
    const iconMotion = () => page.evaluate(() => Array.from(new Set((window as unknown as { __kittyMotion: string[] }).__kittyMotion)));

    // From Mix
    await nav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    await watchIcon();
    await kitty.click();
    await expect(nav.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page', { timeout: 5_000 });
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 10_000 });
    // WebKit can send animationstart after Home is already on the screen, so wait for it.
    await expect.poll(iconMotion, { message: 'a transform animation runs on the icon', timeout: 3_000 }).toEqual(['transform']);

    // From a playlist page
    await nav.getByRole('button', { name: 'Playlists' }).click();
    await page.locator('.mw-content-column').getByText(/hooks, no snares baby/i).first().click();
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });
    await kitty.click();
    await expect(nav.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page', { timeout: 5_000 });
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 10_000 });

    // Already on Home: the same as a repeat tap on the Home tab (back to the top).
    await page.locator('.mw-content-column').evaluate((el) => { el.scrollTop = 300; });
    await kitty.click();
    await expect.poll(() => page.locator('.mw-content-column').evaluate((el) => el.scrollTop), { timeout: 3_000 }).toBe(0);

    // Reduced motion: no scale, and it still goes to Home.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await nav.getByRole('button', { name: 'Mix' }).click();
    await expect(page.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    await page.evaluate(() => { (window as unknown as { __kittyMotion: string[] }).__kittyMotion.length = 0; });
    await kitty.click();
    await expect(nav.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page', { timeout: 5_000 });
    await page.waitForTimeout(300);
    expect(await iconMotion(), 'reduced motion: the icon does not animate').toEqual([]);
    expect(await kitty.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  });

  test('PR-20 no message after a star tap, and PR-confetti @phone-review', async ({ page }) => {
    // The saved-state request needs the session token, as the star action does: wait for it.
    const sessionReady = page.waitForRequest(/\/me\/library\/contains/, { timeout: 30_000 });
    await loadMobile(page, undefined, async () => {
      await page.clock.install();
      // A mock that remembers the saved state: the star changes, and the old message would show.
      let saved = false;
      await page.route(/\/api\/spotify\/proxy\/me\/library/, async (route) => {
        const request = route.request();
        if (request.url().includes('/me/library/contains')) {
          await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([saved]) });
          return;
        }
        if (request.method() === 'PUT') saved = true;
        if (request.method() === 'DELETE') saved = false;
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      });
    });
    await sessionReady;
    const sent = (method: string) =>
      page.waitForRequest((request) => request.method() === method && /\/me\/library\?/.test(request.url()), { timeout: 10_000 });

    // Record every message that shows from here on. A message closes by itself after 4 s, so a look
    // at the page at one moment could miss it.
    await page.evaluate(() => {
      const seen: string[] = [];
      (window as unknown as { __statusSeen: string[] }).__statusSeen = seen;
      const read = () => {
        for (const el of Array.from(document.querySelectorAll('[role="status"]'))) {
          const text = (el.textContent ?? '').trim();
          if (text && !seen.includes(text)) seen.push(text);
        }
      };
      new MutationObserver(read).observe(document.body, { childList: true, subtree: true, characterData: true });
      read();
    });
    const likedMessages = () =>
      page.evaluate(() => (window as unknown as { __statusSeen: string[] }).__statusSeen.filter((text) => /Liked Songs/i.test(text)));

    // The mini player star: the star changes and the confetti plays, with no message.
    const mini = page.locator('[data-testid="mobile-mini-player"]');
    const savedRequest = sent('PUT');
    await mini.getByRole('button', { name: /Save to Liked Songs/i }).first().click();
    await savedRequest;
    await expect(page.locator('[data-testid="like-confetti"]')).toBeVisible({ timeout: 2000 });
    await expect(page.locator('[data-testid="like-confetti"]'), 'the confetti goes away').toBeHidden({ timeout: 1500 });
    await expect(mini.getByRole('button', { name: /Remove from Liked Songs/i }).first()).toBeVisible({ timeout: 3000 });
    await page.clock.runFor(1500);
    expect(await likedMessages(), 'no message after the mini player star').toEqual([]);

    // The Now Playing star: removing shows no message either.
    await openNowPlaying(page);
    const removedRequest = sent('DELETE');
    await panelOf(page).getByRole('button', { name: /Remove from Liked Songs/i }).first().click();
    await removedRequest;
    await expect(panelOf(page).getByRole('button', { name: /Save to Liked Songs/i }).first()).toBeVisible({ timeout: 3000 });
    await page.clock.runFor(1500);
    expect(await likedMessages(), 'no message after the Now Playing star').toEqual([]);
  });

  test('PR-21 sheets and menus slide in and out @phone-review', async ({ page }, testInfo) => {
    test.setTimeout(150_000);
    await loadMobile(page);

    // Records, for every sheet (role="dialog"): its top edge on every frame, and every transition it
    // starts (property, duration, start and end value). The transition record does not depend on the
    // frame rate: WebKit in Docker draws only a few frames a second, too few to see a 400 ms slide.
    // The browser reports a transition (`transitionrun`) only when it draws. On a slow run WebKit drew
    // nothing while the Queue was open, so the report never came (CI run 51358787038). The probe
    // therefore also asks each sheet for its transitions as soon as its open or close state changes.
    type Run = { id: number; prop: string; duration: number; from: string; to: string };
    type ProbeResult = { before: number[]; frames: Record<number, number>[]; runs: Run[] };
    const startProbe = () =>
      page.evaluate(() => {
        type Probe = { stop: boolean; before: number[]; frames: Record<number, number>[]; runs: Run[] };
        const w = window as unknown as { __sheetIds?: WeakMap<Element, number>; __sheetNext?: number; __sheetProbe?: Probe };
        if (w.__sheetProbe) w.__sheetProbe.stop = true;
        const ids = (w.__sheetIds ??= new WeakMap());
        const idOf = (el: Element) => {
          let id = ids.get(el);
          if (!id) {
            id = w.__sheetNext = (w.__sheetNext ?? 0) + 1;
            ids.set(el, id);
          }
          return id;
        };
        const probe: Probe = { stop: false, before: [], frames: [], runs: [] };
        probe.before = Array.from(document.querySelectorAll('[role="dialog"]')).map(idOf);
        const seen = new WeakSet<Animation>();
        const record = (target: Element, prop: string, anim: Animation | undefined) => {
          if (anim) {
            if (seen.has(anim)) return;
            seen.add(anim);
          }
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
        const onRun = (event: Event) => {
          const target = event.target;
          if (!(target instanceof Element) || target.getAttribute('role') !== 'dialog') return;
          const prop = (event as TransitionEvent).propertyName;
          record(target, prop, target.getAnimations().find((a) => (a as CSSTransition).transitionProperty === prop));
        };
        const stateObserver = new MutationObserver((changes) => {
          for (const target of new Set(changes.map((change) => change.target as Element))) {
            if (target.getAttribute('role') !== 'dialog') continue;
            for (const anim of target.getAnimations()) {
              if (anim instanceof CSSTransition) record(target, anim.transitionProperty, anim);
            }
          }
        });
        stateObserver.observe(document.body, {
          subtree: true,
          attributes: true,
          attributeFilter: ['data-starting-style', 'data-ending-style'],
        });
        document.addEventListener('transitionrun', onRun, true);
        const tick = () => {
          const tops: Record<number, number> = {};
          for (const el of Array.from(document.querySelectorAll('[role="dialog"]'))) tops[idOf(el)] = el.getBoundingClientRect().top;
          probe.frames.push(tops);
          if (probe.stop) {
            document.removeEventListener('transitionrun', onRun, true);
            stateObserver.disconnect();
          } else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        w.__sheetProbe = probe;
      });
    const stopProbe = () =>
      page.evaluate(() => {
        const probe = (window as unknown as { __sheetProbe: { stop: boolean } & ProbeResult }).__sheetProbe;
        probe.stop = true;
        return { before: probe.before, frames: probe.frames, runs: probe.runs } as ProbeResult;
      });
    const sheetsAreStill = () =>
      page.evaluate(() =>
        Array.from(document.querySelectorAll('[role="dialog"]')).every(
          (el) => !el.getAnimations().some((anim) => anim instanceof CSSTransition)
        )
      );
    const sheetIsGone = (id: number) =>
      page.evaluate((sheetId) => {
        const w = window as unknown as { __sheetIds: WeakMap<Element, number> };
        return !Array.from(document.querySelectorAll('[role="dialog"]')).some((el) => w.__sheetIds.get(el) === sheetId);
      }, id);

    /** Frames where the sheet is between its settled place and its farthest place: the slide itself. */
    const slide = (frames: Record<number, number>[], id: number, settledAt: 'first' | 'last') => {
      const tops = frames.map((f) => f[id]).filter((v): v is number => v !== undefined);
      if (tops.length === 0) return { frames: 0, settled: 0, far: 0, between: 0 };
      const settled = settledAt === 'last' ? tops[tops.length - 1] : tops[0];
      const far = Math.max(...tops);
      return { frames: tops.length, settled, far, between: tops.filter((v) => v > settled + 2 && v < far - 2).length };
    };
    /** The slide: a translate or transform transition on the sheet, at least `min` ms, that changes its value. */
    const slideRuns = (runs: Run[], id: number, min: number) =>
      runs.filter((r) => r.id === id && (r.prop === 'translate' || r.prop === 'transform') && r.duration >= min && r.from !== r.to);

    const measure = async (label: string, open: () => Promise<void>, reduced: boolean) => {
      await startProbe();
      await open();
      await page.waitForTimeout(900);
      // On a slow run the browser has not drawn the opened sheet yet. A sheet that is still off the
      // screen has nothing to slide out, so let it arrive before it closes.
      await expect.poll(sheetsAreStill, { timeout: 10_000, message: `${label}: the sheet finishes its slide in` }).toBe(true);
      const opened = await stopProbe();
      const ids = Object.keys(opened.frames[opened.frames.length - 1] ?? {}).map(Number).filter((id) => !opened.before.includes(id));
      expect(ids.length, `${label}: a sheet opened`).toBeGreaterThan(0);
      const id = Math.max(...ids);
      const enter = slide(opened.frames, id, 'last');

      await startProbe();
      await page.keyboard.press('Escape');
      await expect.poll(() => sheetIsGone(id), { timeout: 5_000, message: `${label}: the sheet closes` }).toBe(true);
      await page.waitForTimeout(100);
      const closed = await stopProbe();
      const exit = slide(closed.frames, id, 'first');

      const runs = [...opened.runs, ...closed.runs].filter((r) => r.id === id);
      const props = [...new Set(runs.map((r) => r.prop))].sort();
      if (reduced) {
        // Under reduced motion the sheet does not move: it only fades.
        expect.soft(props.filter((p) => p !== 'opacity'), `${label} (reduced motion): only opacity changes`).toEqual([]);
        expect.soft(enter.far - enter.settled, `${label} (reduced motion): the sheet does not move in`).toBeLessThanOrEqual(2);
        expect.soft(exit.far - exit.settled, `${label} (reduced motion): the sheet does not move out`).toBeLessThanOrEqual(2);
      } else {
        // `translate` is the CSS individual transform property (Tailwind's translate-y-* utilities).
        expect.soft(props.filter((p) => !['transform', 'translate', 'opacity'].includes(p)), `${label}: only transform and opacity change`).toEqual([]);
        if (testInfo.project.name === 'pixel') {
          // Chromium starts a transition at the next frame, so the whole slide must run and show as frames.
          expect.soft(slideRuns(opened.runs, id, 300).length, `${label}: the sheet slides in ${JSON.stringify(opened.runs.filter((r) => r.id === id))}`).toBeGreaterThan(0);
          expect.soft(slideRuns(closed.runs, id, 200).length, `${label}: the sheet slides out ${JSON.stringify(closed.runs.filter((r) => r.id === id))}`).toBeGreaterThan(0);
          expect.soft(enter.between, `${label}: frames of the slide in ${JSON.stringify(enter)}`).toBeGreaterThanOrEqual(3);
          expect.soft(exit.between, `${label}: frames of the slide out ${JSON.stringify(exit)}`).toBeGreaterThanOrEqual(3);
        } else {
          // WebKit times a transition from the style change, so main-thread work right after it (slow
          // here: no GPU, dev server) can use up the slide before a frame is drawn. The check is that the
          // slide starts at all; before the fix no translate or transform transition started.
          const started = (rs: Run[]) => rs.filter((r) => r.id === id && (r.prop === 'translate' || r.prop === 'transform')).length;
          expect.soft(started(opened.runs), `${label}: a slide in starts ${JSON.stringify(opened.runs.filter((r) => r.id === id))}`).toBeGreaterThan(0);
          expect.soft(started(closed.runs), `${label}: a slide out starts ${JSON.stringify(closed.runs.filter((r) => r.id === id))}`).toBeGreaterThan(0);
        }
      }
      await page.waitForTimeout(300);
    };

    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    const col = page.locator('.mw-content-column');
    const sheets: { label: string; open: () => Promise<void>; before?: () => Promise<void>; after?: () => Promise<void> }[] = [
      {
        label: 'More',
        open: () => nav.getByRole('button', { name: 'More', exact: true }).click(),
      },
      {
        label: 'Queue',
        before: () => openNowPlaying(page),
        open: () => panelOf(page).getByRole('button', { name: 'Open Queue' }).click(),
        after: async () => {
          await panelOf(page).getByRole('button', { name: 'Minimize Now Playing' }).click();
          await expect(panelOf(page)).toHaveAttribute('data-sheet-state', 'closed', { timeout: 10_000 });
          await page.waitForTimeout(300);
        },
      },
      {
        // The + menu of the first song row on the screen (Home's Recently Played, or the playlist page).
        label: '+ menu',
        open: () => col.getByRole('button', { name: 'Add to playlist', exact: true }).first().click(),
      },
      {
        label: 'Playlist menu',
        before: async () => {
          if (await col.getByRole('button', { name: 'Playlist actions' }).count()) return;
          await col.getByRole('button', { name: /My Playlist #37/ }).first().click();
          await expect(col.getByRole('button', { name: 'Playlist actions' })).toBeVisible({ timeout: 10_000 });
          await page.waitForTimeout(600);
        },
        open: () => col.getByRole('button', { name: 'Playlist actions' }).first().click(),
      },
    ];

    for (const reduced of [false, true]) {
      if (reduced) {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.waitForTimeout(300);
      }
      for (const sheet of sheets) {
        await sheet.before?.();
        if (!reduced) {
          // Warm-up: the first open can come from the loading shell; measure the real sheet.
          await sheet.open();
          await page.waitForTimeout(900);
          await page.keyboard.press('Escape');
          await page.waitForTimeout(700);
        }
        await measure(sheet.label, sheet.open, reduced);
        await sheet.after?.();
      }
    }
  });

  // Vipin, 21 Dec: on phones the playback error banner covered "Back to Playlists" and stayed until
  // closed. It now sits above the mini player and hides itself after 6s; desktop keeps it at the top.
  test('Error banner sits above the mini player and hides itself @phone-review', async ({ page }) => {
    await loadMobile(page, undefined, () => page.clock.install());
    await page.route(/\/api\/spotify\/proxy\/me\/player\/(shuffle|play)/, (route) =>
      route.fulfill({ status: 501, contentType: 'application/json', body: JSON.stringify({ error: 'mock endpoint not implemented' }) }),
    );
    await page.getByRole('navigation', { name: 'Mobile Navigation' }).getByRole('button', { name: 'Playlists' }).click();
    // This file's mock playlists: a 47-song one (Shuffle is on) and a 1-song one.
    await page.locator('.mw-content-column').getByText(/^hooks, no snares baby/).first().click();
    const back = page.getByRole('button', { name: /Back to Playlists/i });
    await expect(back).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(600);

    await page.getByRole('button', { name: 'Shuffle', exact: true }).click();
    const close = page.getByRole('button', { name: 'Dismiss error notice' });
    await expect(close).toBeVisible({ timeout: 10_000 });
    const banner = await close.locator('..').boundingBox();
    const mini = await page.locator('[data-testid="mobile-mini-player"]').boundingBox();
    const backBox = await back.boundingBox();
    expect(banner && mini && backBox, 'banner, mini player and Back are on screen').toBeTruthy();
    expect(banner!.y + banner!.height, 'the banner ends above the mini player').toBeLessThanOrEqual(mini!.y);
    expect(banner!.y, 'the banner is clear of Back to Playlists').toBeGreaterThan(backBox!.y + backBox!.height);
    expect(banner!.height, 'a short message stays on one line').toBeLessThan(50);

    // It hides itself after 6s.
    await page.clock.runFor(6_000);
    await expect(close).toBeHidden({ timeout: 3_000 });
  });
});

/**
 * Phase 8d: the Now Playing layout (PR-6, PR-11) and the lyric line under the record (PR-30).
 * The lyric texts come from the mock route at run time; this file holds none of them.
 */
test.describe('Phase 8d Phone Review Checks', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone' && testInfo.project.name !== 'pixel',
      'Phone review checks run on iphone and pixel projects'
    );
  });

  const panelOf = (page: Page) => page.locator('.mw-now-playing-panel');

  // iOS ignores a volume that a script sets: the value always reads back 1 (Phase 8d, Review 3).
  const ignoreVolumeChanges = () => {
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', { configurable: true, get: () => 1, set: () => {} });
  };

  /** The parts of the sheet slide up in a stagger: wait until the bottom row stands still. */
  async function waitForSheetStill(page: Page) {
    const row = panelOf(page).getByTestId('np-bottom-row');
    await expect
      .poll(
        async () => {
          const a = await row.boundingBox();
          await page.waitForTimeout(120);
          const b = await row.boundingBox();
          return a && b ? Math.abs(a.y - b.y) + Math.abs(a.height - b.height) : 99;
        },
        { message: 'the Now Playing sheet still moves', timeout: 10_000 }
      )
      .toBeLessThan(0.5);
  }

  async function openNowPlaying(page: Page) {
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(panelOf(page)).toHaveAttribute('data-sheet-state', 'open', { timeout: 15_000 });
    await waitForSheetStill(page);
  }

  /** The boxes that must not move when a lyric line comes, changes or is absent. */
  const layoutBoxes = (page: Page) =>
    panelOf(page).evaluate((el) => {
      const box = (selector: string) => {
        const node = el.querySelector(selector);
        if (!node) return null;
        const r = node.getBoundingClientRect();
        return [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(',');
      };
      return {
        stage: box('.mw-np-stage'),
        lyricSlot: box('[data-testid="np-lyric-line"]'),
        title: box('h3'),
        progress: box('[role="slider"]'),
        controls: box('[data-testid="np-main-controls"]'),
        bottomRow: box('[data-testid="np-bottom-row"]'),
      };
    });

  /** A press on the progress bar at the place of `ms`. */
  async function seekTo(page: Page, ms: number) {
    const slider = panelOf(page).getByRole('slider', { name: 'Playback progress' });
    const max = Number(await slider.getAttribute('aria-valuemax'));
    expect(max, 'the song has a duration').toBeGreaterThan(ms);
    const box = await slider.boundingBox();
    expect(box, 'the progress bar is on the screen').toBeTruthy();
    await page.mouse.click(box!.x + box!.width * (ms / max), box!.y + box!.height / 2);
    await expect
      .poll(async () => Math.abs(Number(await slider.getAttribute('aria-valuenow')) - ms), {
        message: `the song did not go to ${ms} ms`,
        timeout: 5_000,
      })
      .toBeLessThan(4_000);
  }

  for (const iphoneVolumeCase of [false, true]) {
    test(`PR-6 Now Playing layout${iphoneVolumeCase ? ', iPhone volume case' : ''} @phone-review`, async ({ page }) => {
      if (iphoneVolumeCase) await page.addInitScript(ignoreVolumeChanges);
      await loadMobile(page, { width: 360, height: 740 });
      await openNowPlaying(page);
      const panel = panelOf(page);

      for (const size of [{ width: 360, height: 740 }, { width: 390, height: 844 }]) {
        const label = `${size.width}x${size.height}`;
        await page.setViewportSize(size);
        await waitForSheetStill(page);

        const m = await panel.evaluate((el) => {
          const shown = (selector: string) =>
            Array.from(el.querySelectorAll<HTMLElement>(selector)).filter(
              (node) => !node.closest('[aria-hidden="true"], [inert]') && node.getBoundingClientRect().width > 0
            );
          const top = (selector: string) => el.querySelector(selector)?.getBoundingClientRect().top ?? -1;
          const play = el.querySelector<HTMLElement>(
            '[data-testid="np-main-controls"] button[aria-label="Pause"], [data-testid="np-main-controls"] button[aria-label="Play"]'
          );
          return {
            scrollHeight: el.scrollHeight,
            clientHeight: el.clientHeight,
            // offsetWidth: the size of the box itself, without the pulse of the play button
            playSize: play ? Math.min(play.offsetWidth, play.offsetHeight) : 0,
            controlsTop: top('[data-testid="np-main-controls"]'),
            bottomRowTop: top('[data-testid="np-bottom-row"]'),
            topBar: shown('[data-testid="np-top-bar"] button').map((b) => b.getAttribute('aria-label') ?? ''),
            queuePills: shown('button[aria-label="Open Queue"]').length,
            snoopyButtons: shown('[data-testid="snoopy-menu-button"]').length,
            inlineQueueLists: el.querySelectorAll('[data-testid="queue-list"]').length,
          };
        });

        expect(m.scrollHeight, `${label}: Now Playing does not scroll`).toBeLessThanOrEqual(m.clientHeight);
        expect(m.playSize, `${label}: play/pause size`).toBeGreaterThanOrEqual(64);
        expect(m.controlsTop, `${label}: the main controls are in the bottom half`).toBeGreaterThanOrEqual(size.height / 2);
        expect(m.bottomRowTop, `${label}: the bottom row is in the bottom half`).toBeGreaterThanOrEqual(size.height / 2);
        expect(m.topBar.length, `${label}: top bar controls ${JSON.stringify(m.topBar)}`).toBeLessThanOrEqual(3);
        expect(
          { queuePills: m.queuePills, snoopyButtons: m.snoopyButtons, inlineQueueLists: m.inlineQueueLists },
          `${label}: two Queue entry points and no queue list on the sheet`
        ).toEqual({ queuePills: 1, snoopyButtons: 1, inlineQueueLists: 0 });

        // PR-48: the strip with Queue and Recent is only in the player of a computer.
        await expect(page.getByTestId('np-queue-strip'), label).toHaveCount(0);

        const small = await findSmallTargets(page, '.mw-now-playing-panel');
        expect(small, `${label}: controls smaller than 44x44: ${JSON.stringify(small)}`).toEqual([]);
      }
    });
  }

  test('PR-11 Now Playing: top bar, bottom row and Snoopy menu @phone-review', async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    // Chromium: keep the CloseWatcher objects, so the test can send the close of Android back.
    await page.addInitScript(() => {
      const Original = (window as unknown as { CloseWatcher?: new () => unknown }).CloseWatcher;
      if (typeof Original !== 'function') return;
      const log: Array<{ destroyed: boolean; instance: { close: () => void } }> = [];
      (window as unknown as { __cwLog: typeof log }).__cwLog = log;
      class Tracked extends (Original as new () => { close: () => void; destroy: () => void }) {
        constructor() {
          super();
          const entry = { destroyed: false, instance: this };
          log.push(entry);
          const destroy = this.destroy.bind(this);
          this.destroy = () => {
            entry.destroyed = true;
            return destroy();
          };
        }
      }
      (window as unknown as { CloseWatcher: unknown }).CloseWatcher = Tracked;
    });

    const size = { width: 360, height: 740 };
    await loadMobile(page, size);
    await openNowPlaying(page);
    const panel = panelOf(page);

    // Top bar: Minimize, Volume and the Queue pill. No Lyrics.
    const topBar = panel.getByTestId('np-top-bar');
    await expect(topBar.getByRole('button', { name: 'Minimize Now Playing' })).toBeVisible();
    await expect(topBar.getByRole('button', { name: 'Volume', exact: true })).toBeVisible();
    await expect(topBar.getByRole('button', { name: 'Open Queue' })).toBeVisible();
    await expect(topBar.getByRole('button', { name: /Lyrics/i })).toHaveCount(0);

    // Bottom row: Lyrics in the left half, Snoopy in the right half.
    const snoopy = panel.getByTestId('snoopy-menu-button');
    const rowBox = await panel.getByTestId('np-bottom-row').boundingBox();
    const lyricsBox = await panel.getByRole('button', { name: 'Toggle Lyrics' }).boundingBox();
    const snoopyBox = await snoopy.boundingBox();
    expect(rowBox && lyricsBox && snoopyBox, 'the bottom row, Lyrics and Snoopy are on the screen').toBeTruthy();
    const rowMiddle = rowBox!.x + rowBox!.width / 2;
    expect(lyricsBox!.x + lyricsBox!.width, 'Lyrics is in the left half').toBeLessThanOrEqual(rowMiddle);
    expect(snoopyBox!.x, 'Snoopy is in the right half').toBeGreaterThanOrEqual(rowMiddle);
    expect(Math.min(lyricsBox!.width, lyricsBox!.height), 'Lyrics is at least 48px').toBeGreaterThanOrEqual(48);
    expect(Math.min(snoopyBox!.width, snoopyBox!.height), 'Snoopy is at least 48px').toBeGreaterThanOrEqual(48);

    // No Up Next list and no "Clear" on Now Playing.
    await expect(panel.getByTestId('queue-list')).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Clear', exact: true })).toHaveCount(0);

    // Snoopy at rest: a closed menu button.
    const image = snoopy.locator('img');
    const imageAtRest = { src: await image.getAttribute('src'), box: await image.boundingBox() };
    await expect(snoopy).toHaveAttribute('aria-haspopup', 'menu');
    await expect(snoopy).toHaveAttribute('aria-expanded', 'false');
    await expect(panel.getByRole('menuitem')).toHaveCount(0);

    const itemBoxes = () =>
      panel.locator('[data-snoopy-item]').evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { name: (el.textContent ?? '').trim(), x: r.x, y: r.y, width: r.width, height: r.height };
        })
      );
    const restingBoxes = async () => {
      let last = '';
      await expect
        .poll(
          async () => {
            const now = JSON.stringify(await itemBoxes());
            const same = now === last;
            last = now;
            return same;
          },
          { message: 'the menu items still move', timeout: 5_000, intervals: [150] }
        )
        .toBe(true);
      return itemBoxes();
    };

    // A tap opens a menu of exactly 2 items; the focus goes to the first one.
    const closedBoxes = await restingBoxes();
    await snoopy.click();
    await expect(snoopy).toHaveAttribute('aria-expanded', 'true');
    const items = panel.getByRole('menuitem');
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toBeFocused();
    const openBoxes = await restingBoxes();
    expect(openBoxes.map((b) => b.name)).toEqual(['Queue', 'Recent']);
    for (const box of openBoxes) {
      expect(Math.min(box.width, box.height), `${box.name}: at least 44x44`).toBeGreaterThanOrEqual(44);
      expect(box.x, `${box.name}: inside the screen (left)`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${box.name}: inside the screen (right)`).toBeLessThanOrEqual(size.width);
      expect(box.y, `${box.name}: inside the screen (top)`).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, `${box.name}: inside the screen (bottom)`).toBeLessThanOrEqual(size.height);
    }
    expect(
      openBoxes.map((b) => `${Math.round(b.x)},${Math.round(b.y)}`),
      'without reduced motion the items fan out from Snoopy'
    ).not.toEqual(closedBoxes.map((b) => `${Math.round(b.x)},${Math.round(b.y)}`));

    // While it is open: the Snoopy image is the same, and the x badge shows.
    expect({ src: await image.getAttribute('src'), box: await image.boundingBox() }).toEqual(imageAtRest);
    await expect(panel.getByTestId('snoopy-menu-badge')).toHaveCSS('opacity', '1');

    // Escape closes the menu only, and the focus goes back to Snoopy.
    await page.keyboard.press('Escape');
    await expect(snoopy).toHaveAttribute('aria-expanded', 'false');
    await expect(snoopy).toBeFocused();
    await expect(panel).toHaveAttribute('data-sheet-state', 'open');
    await expect(panel.getByTestId('snoopy-menu-badge')).toHaveCSS('opacity', '0');

    // Keyboard: Enter on Snoopy opens the menu, and only the focused item shows a focus ring (on its disc).
    await page.keyboard.press('Enter');
    await expect(snoopy).toHaveAttribute('aria-expanded', 'true');
    await expect(items.nth(0)).toBeFocused();
    const rings = await items.evaluateAll((els) =>
      els.map((el) => ({
        keyboardFocus: el.matches(':focus-visible'),
        // A ring is a shadow with no offset and no blur, 2px wide or more.
        ring: /0px 0px 0px [2-9]px/.test(getComputedStyle(el.querySelector('.mw-snoopy-item-disc')!).boxShadow),
      }))
    );
    expect(rings, 'the focused item shows a ring, the other item does not').toEqual([
      { keyboardFocus: true, ring: true },
      { keyboardFocus: false, ring: false },
    ]);
    await page.keyboard.press('Escape');
    await expect(snoopy).toHaveAttribute('aria-expanded', 'false');
    await expect(snoopy).toBeFocused();

    // An outside tap closes it.
    await snoopy.click();
    await expect(snoopy).toHaveAttribute('aria-expanded', 'true');
    await page.mouse.click(size.width / 2, 220);
    await expect(snoopy).toHaveAttribute('aria-expanded', 'false');
    await expect(panel).toHaveAttribute('data-sheet-state', 'open');

    // A tap on Snoopy closes it.
    await snoopy.click();
    await expect(snoopy).toHaveAttribute('aria-expanded', 'true');
    await snoopy.click();
    await expect(snoopy).toHaveAttribute('aria-expanded', 'false');

    // Android back closes the menu and leaves Now Playing open (CloseWatcher: Chromium only).
    if (testInfo.project.name === 'pixel') {
      await snoopy.click();
      await expect(snoopy).toHaveAttribute('aria-expanded', 'true');
      await page.evaluate(() => {
        const open = (window as unknown as { __cwLog: Array<{ destroyed: boolean; instance: { close: () => void } }> }).__cwLog
          .filter((entry) => !entry.destroyed);
        open[open.length - 1].instance.close();
      });
      await expect(snoopy).toHaveAttribute('aria-expanded', 'false');
      await expect(panel).toHaveAttribute('data-sheet-state', 'open');
    }

    // Each item opens the Queue at full height, on its tab.
    const queue = page.getByRole('dialog', { name: /Queue/i });
    const openFromMenu = async (item: 'Queue' | 'Recent', tab: RegExp) => {
      await snoopy.click();
      await panel.getByRole('menuitem', { name: item, exact: true }).click();
      await expect(queue).toBeVisible({ timeout: 10_000 });
      await expect(queue.getByTestId('queue-tabs').locator('button[aria-pressed="true"]')).toHaveText(tab);
      await expect
        .poll(
          async () => {
            const a = await queue.boundingBox();
            await page.waitForTimeout(120);
            const b = await queue.boundingBox();
            return a && b ? Math.abs(a.y - b.y) : 99;
          },
          { timeout: 5_000 }
        )
        .toBeLessThan(0.5);
      const box = await queue.boundingBox();
      expect(box!.y, `${item}: the Queue opens at full height`).toBeLessThanOrEqual(64);
      await page.keyboard.press('Escape');
      await expect(queue).toBeHidden({ timeout: 5_000 });
      await expect(panel).toHaveAttribute('data-sheet-state', 'open');
      await expect(snoopy).toHaveAttribute('aria-expanded', 'false');
    };
    await openFromMenu('Recent', /^Recently Played/);
    await openFromMenu('Queue', /^Up Next/);

    // Reduced motion: the items appear in their place; they do not move.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // The app hears of the change a moment later. Until then the closed items rest small behind Snoopy.
    await expect
      .poll(
        () =>
          panel.locator('[data-snoopy-item]').evaluateAll((els) =>
            els.map((el) => Math.round((el.getBoundingClientRect().width / (el as HTMLElement).offsetWidth) * 100) / 100)
          ),
        { message: 'the app sees reduced motion (the closed items rest at full size)', timeout: 10_000 }
      )
      .toEqual([1, 1]);
    const reducedClosed = await restingBoxes();
    await snoopy.click();
    await expect(snoopy).toHaveAttribute('aria-expanded', 'true');
    const reducedFirst = await itemBoxes();
    const reducedOpen = await restingBoxes();
    expect(reducedFirst, 'reduced motion: the items are in place at once').toEqual(reducedClosed);
    expect(reducedOpen, 'reduced motion: the items stay in place').toEqual(reducedClosed);
    await expect(panel.getByRole('menuitem')).toHaveCount(2);
  });

  test('PR-11 iPhone case: no Volume control, the Queue pill keeps its place @phone-review', async ({ page }) => {
    await loadMobile(page);
    await openNowPlaying(page);
    const queuePill = () => panelOf(page).getByTestId('np-top-bar').getByRole('button', { name: 'Open Queue' });
    const volume = () => panelOf(page).getByTestId('np-top-bar').getByRole('button', { name: 'Volume', exact: true });
    await expect(volume()).toBeVisible();
    const withVolume = await queuePill().boundingBox();

    await page.addInitScript(ignoreVolumeChanges);
    await loadMobile(page);
    await openNowPlaying(page);
    await expect(volume()).toHaveCount(0);
    const withoutVolume = await queuePill().boundingBox();
    expect(withVolume && withoutVolume, 'the Queue pill is on the screen in both cases').toBeTruthy();
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(withVolume![key] - withoutVolume![key]), `the Queue pill keeps its ${key}`).toBeLessThanOrEqual(0.5);
    }
  });

  test('PR-30 lyric line on Now Playing @phone-review', async ({ page }) => {
    test.setTimeout(240_000);
    await loadMobile(page);
    await openNowPlaying(page);
    const panel = panelOf(page);
    const line = panel.getByTestId('np-lyric-line');
    const squeeze = (text: string | null) => (text ?? '').replace(/\s+/g, '');

    // The lines of the mock route, in time order.
    const lyrics: { synced: Array<{ timeMs: number; text: string }> } = await page.evaluate(async () =>
      (await fetch('/api/lyrics?probe=pr30')).json()
    );
    const lines = lyrics.synced;
    expect(lines.length, 'the mock route gives synced lines').toBeGreaterThanOrEqual(4);

    // The line that plays now: one line, 16px, weight 600, in the text color of the title.
    await expect(line).toHaveAttribute('data-lyric-index', '0', { timeout: 10_000 });
    await expect(line).toHaveText(lines[0].text);
    const style = await line.locator('[data-lyric-text]').first().evaluate((el) => {
      const s = getComputedStyle(el);
      const title = el.closest('.mw-now-playing-panel')?.querySelector('h3');
      return {
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
        whiteSpace: s.whiteSpace,
        textOverflow: s.textOverflow,
        sameColorAsTitle: !!title && s.color === getComputedStyle(title).color,
        height: Math.round(el.getBoundingClientRect().height),
      };
    });
    expect(style).toEqual({
      fontSize: '16px',
      fontWeight: '600',
      whiteSpace: 'nowrap',
      textOverflow: 'ellipsis',
      sameColorAsTitle: true,
      height: 24,
    });
    const before = await layoutBoxes(page);

    // It changes as the song plays, and the new line moves nothing.
    await seekTo(page, lines[1].timeMs - 3_000);
    await expect(line).toHaveAttribute('data-lyric-index', '1', { timeout: 12_000 });
    await expect(line).toHaveText(lines[1].text);
    expect(await layoutBoxes(page), 'a new line causes no layout shift').toEqual(before);

    // A tap opens Lyrics, and Lyrics marks the same line (one line more or less while it changes).
    await line.click();
    const activeLine = page.locator('.lyric-line-active').first();
    await expect(activeLine).toBeVisible({ timeout: 10_000 });
    const near = [lines[0], lines[1], lines[2]].map((l) => squeeze(l.text));
    expect(near, 'Lyrics marks the line of the sheet').toContain(squeeze(await activeLine.textContent()));
    await page.keyboard.press('Escape');
    await expect(activeLine).toBeHidden({ timeout: 5_000 });
    await expect(panel).toHaveAttribute('data-sheet-state', 'open');
    await waitForSheetStill(page);

    // While Now Playing is closed, the line does not update.
    await seekTo(page, lines[1].timeMs + 3_000);
    await expect(line).toHaveAttribute('data-lyric-index', '1');
    await panel.getByRole('button', { name: 'Minimize Now Playing' }).click();
    await expect(panel).toHaveAttribute('data-sheet-state', 'closed', { timeout: 10_000 });
    await page.waitForTimeout(lines[2].timeMs - lines[1].timeMs - 3_000 + 2_500);
    await expect(line, 'closed: the line of the last open stays').toHaveAttribute('data-lyric-index', '1');
    await openNowPlaying(page);
    await expect(line).toHaveAttribute('data-lyric-index', '2', { timeout: 5_000 });

    // Reduced motion: the text changes with no animation (one text element at all times).
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seekTo(page, lines[3].timeMs - 2_500);
    await expect(line).toHaveAttribute('data-lyric-index', '2');
    await line.evaluate((el) => {
      const probe = { most: el.querySelectorAll('[data-lyric-text]').length, animations: 0 };
      (window as unknown as { __lyricProbe: typeof probe }).__lyricProbe = probe;
      new MutationObserver(() => {
        probe.most = Math.max(probe.most, el.querySelectorAll('[data-lyric-text]').length);
        probe.animations = Math.max(probe.animations, el.getAnimations({ subtree: true }).length);
      }).observe(el, { childList: true, subtree: true, characterData: true });
    });
    await expect(line).toHaveAttribute('data-lyric-index', '3', { timeout: 12_000 });
    await expect(line).toHaveText(lines[3].text);
    expect(
      await page.evaluate(() => (window as unknown as { __lyricProbe: { most: number; animations: number } }).__lyricProbe),
      'reduced motion: one text element and no animation'
    ).toEqual({ most: 1, animations: 0 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Without synced lyrics the slot is empty, and nothing else moves.
    await page.route('**/api/lyrics*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...lyrics, synced: null, plain: 'la la la' }),
      })
    );
    await page.reload();
    await waitForHydration(page);
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 15_000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(450);
    await waitForStill(page);
    await openNowPlaying(page);
    await expect(line).toHaveText('');
    expect(await line.evaluate((el) => el.tagName), 'the empty slot is not a button').toBe('DIV');
    expect(await layoutBoxes(page), 'no lyrics: the same layout as with a line').toEqual(before);
  });

  /**
   * PR-4: Lyrics at 390x844 with the 25-line PR-4 lyrics. Line 8 stays active for 180 s, so the list
   * stands still while the check measures.
   */
  test('PR-4 Lyrics: centred lines with depth, tight spacing, readable lines @phone-review', async ({ page }) => {
    test.setTimeout(240_000);
    await loadMobile(page, undefined, routePr4Lyrics);
    await openNowPlaying(page);
    await panelOf(page).getByRole('button', { name: 'Toggle Lyrics' }).click();
    await waitForLyricsOpen(page);
    expect(
      (await readLyricRows(page)).rows.filter((r) => r.isLine).length,
      'Lyrics shows the PR-4 lyrics route'
    ).toBe(PR4_LYRICS.synced.length);

    await anchorLyrics(page, PR4_ANCHOR_LINE);
    const rest = await readLyricRows(page);
    const anchor = rest.rows.find((r) => r.index === PR4_ANCHOR_LINE)!;
    expect(anchor.active, 'the anchor line is active').toBe(true);
    expect(anchor.rowStarts.length, 'the anchor line has at most 4 rows').toBeLessThanOrEqual(4);
    expectLyricsLayout(rest, '390x844', true);
    expectLyricsDepth(rest, '390x844');
    await expectActiveLineDrawnInFull(page, '390x844');

    await expectInactiveLinesReadable(page, 'at rest', 'next');

    // At the end of the lyrics, "Back to now" overlaps no line. The lines there are up to 16 away from
    // the active line, and the browsing styles apply: every inactive line keeps 3:1 there too.
    await browseLyricsToEnd(page);
    const readEnd = () =>
      page.evaluate(() => {
        const root = document.querySelector('[aria-label="Lyrics"]')!;
        const container = root.querySelector('.lyrics-container')!;
        const button = Array.from(root.querySelectorAll('button')).find((b) => /Back to now/.test(b.textContent ?? ''));
        if (!button) return null;
        const wrap = button.parentElement!;
        const rect = (el: Element) => {
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        };
        const c = container.getBoundingClientRect();
        const lines = Array.from(container.firstElementChild!.children).filter((el) => el.querySelector(':scope > .lyric-word'));
        const last = lines[lines.length - 1].getBoundingClientRect();
        return {
          shown: !wrap.hasAttribute('inert') && getComputedStyle(wrap).opacity === '1',
          lastToMiddle: (last.top + last.bottom) / 2 - (c.top + c.height / 2),
          button: rect(button),
          lines: lines.map(rect),
        };
      });
    await expect
      .poll(async () => (await readEnd())?.shown, { message: '"Back to now" shows while browsing', timeout: 5_000 })
      .toBe(true);
    const end = (await readEnd())!;
    expect(Math.abs(end.lastToMiddle), 'the list is at its end (the last line is in the middle)').toBeLessThanOrEqual(2);
    expect
      .soft(
        end.lines.flatMap((line, i) => (rectsOverlap(end.button, line, 1) ? [`line ${i}`] : [])),
        'at the end of the lyrics, "Back to now" overlaps no line'
      )
      .toEqual([]);
    await expectInactiveLinesReadable(page, 'browsing at the end', 'all');
    await stopBrowsingLyrics(page);

    await expectForcedSpacingFits(page, '390x844');

    // 8d task 4: under reduced motion the auto-scroll jumps. Rule 6: nothing else on a row animates.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect
      .poll(
        () =>
          // The current line is always drawn at scale 1, so the line after it tells.
          page.locator('.lyric-line-active ~ .lyric-line').first().evaluate((el) => {
            const drawn = el.getBoundingClientRect().width / (el as HTMLElement).offsetWidth;
            return Math.round(drawn * 1000) / 1000;
          }),
        { message: 'the app sees reduced motion (the next line is drawn at scale 1)', timeout: 10_000 }
      )
      .toBeCloseTo(1, 2);
    // A transition part counts when its property is not `none` and its duration is not 0.
    expect
      .soft(
        (await readLyricRows(page)).rows.flatMap((r) => {
          const durations = r.transitionDuration.split(',').map((d) => parseFloat(d));
          return r.transitionProperty
            .split(',')
            .map((property, i) => ({ property: property.trim(), seconds: durations[i % durations.length] }))
            .filter(({ property, seconds }) => property !== 'none' && seconds > 0)
            .map(({ property, seconds }) => `${rowName(r)}: ${property} ${seconds}s`);
        }),
        'reduced motion: no row has a transition'
      )
      .toEqual([]);
    const change = await page.evaluate(async (before) => {
      const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));
      const until = async (ok: () => boolean, ms: number) => {
        const t0 = performance.now();
        while (!ok() && performance.now() - t0 < ms) await frame();
        return ok();
      };
      const container = document.querySelector<HTMLElement>('.lyrics-container')!;
      const list = container.firstElementChild!;
      const rows = Array.from(list.children);
      const lines = rows.filter((el) => el.querySelector(':scope > .lyric-word'));
      // Where a motion runs. The dots inside a dots row are outside PR-4 (spec R10); the row itself counts.
      const where = (target: Element | null): string | null => {
        if (!target) return null;
        if (target === container) return 'the Lyrics list box';
        if (target === list) return 'the list';
        const row = rows.find((el) => el.contains(target));
        if (!row) return target.tagName.toLowerCase();
        const at = lines.indexOf(row);
        if (at === -1) return row === target ? 'dots row' : null;
        return row === target ? `line ${at}` : `a word of line ${at}`;
      };
      const scroll = new Set<string>();
      const other = new Set<string>();
      const note = (target: Element | null, property: string) => {
        const at = where(target);
        if (at) (property === 'transform' || property === 'translate' ? scroll : other).add(`${at}: ${property}`);
      };
      // A tap seeks to the line before. A seek moves the list at once anyway (data-instant), so the
      // check watches the next change, which comes by playback 3 s later.
      lines[before].dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await until(() => lines[before].classList.contains('lyric-line-active'), 5000);
      await new Promise((done) => setTimeout(done, 400));
      // Every frame: do the drawn row tops change, and does an animation run (CSS, or script through
      // the Web Animations API)? transitionrun also catches a CSS transition shorter than a frame.
      const tops = () => rows.map((el) => Math.round(el.getBoundingClientRect().top * 10) / 10).join();
      const nextTop = () => lines[before + 1].getBoundingClientRect().top;
      const topBefore = nextTop();
      const onRun = (e: TransitionEvent) => note(e.target as Element, e.propertyName);
      container.addEventListener('transitionrun', onRun);
      let last = tops();
      let moveFrames = 0;
      let activeAt = -1;
      const t0 = performance.now();
      while (performance.now() - t0 < 8000 && (activeAt < 0 || performance.now() - activeAt < 500)) {
        await frame();
        const now = tops();
        if (now !== last) moveFrames++;
        last = now;
        for (const a of container.getAnimations({ subtree: true })) {
          if (a.playState !== 'running') continue;
          const name =
            'transitionProperty' in a
              ? (a as CSSTransition).transitionProperty
              : 'animationName' in a
                ? `animation ${(a as CSSAnimation).animationName}`
                : 'script animation';
          note((a.effect as KeyframeEffect | null)?.target ?? null, name);
        }
        if (activeAt < 0 && lines[before + 1].classList.contains('lyric-line-active')) activeAt = performance.now();
      }
      container.removeEventListener('transitionrun', onRun);
      return {
        active: activeAt >= 0,
        moved: Math.round(Math.abs(nextTop() - topBefore) * 10) / 10,
        moveFrames,
        scroll: [...scroll],
        other: [...other],
      };
    }, PR4_ANCHOR_LINE - 1);
    expect(change.active, 'the next line comes as the song plays').toBe(true);
    expect.soft(change.moved, 'reduced motion: the list moves to the new line (px)').toBeGreaterThan(1);
    expect
      .soft(
        [...(change.moveFrames > 1 ? [`the rows move in ${change.moveFrames} frames`] : []), ...change.scroll],
        'reduced motion: the auto-scroll jumps (the rows move in one frame, no transform transition)'
      )
      .toEqual([]);
    expect.soft(change.other, 'reduced motion: nothing else on a row animates (rule 6)').toEqual([]);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  });
});

/**
 * PR-4 on desktop. Vipin, 21 Dec 2026: "whatever the ui changes that we are doing we have to implement
 * for the desktop version as well". The Lyrics view of the docked panel gets the same layout rules at
 * 1440, 1280 and 1024 wide. Contrast, "Back to now" and reduced motion don't depend on the width: the
 * phone check covers them.
 */
test.describe('Phase 8d Desktop Checks', () => {
  test('PR-4 Lyrics on desktop: centred lines with depth, tight spacing @phone-review', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'The docked Lyrics view: the desktop project');
    test.setTimeout(240_000);
    await loadMobile(page, { width: 1440, height: 900 }, routePr4Lyrics);
    await page.locator('.mw-now-playing-panel').getByRole('button', { name: 'Toggle Lyrics' }).click();
    await waitForLyricsOpen(page);
    for (const size of [
      { width: 1440, height: 900 },
      { width: 1280, height: 800 },
      { width: 1024, height: 768 },
    ]) {
      const label = `${size.width}x${size.height}`;
      await page.setViewportSize(size);
      await anchorLyrics(page, PR4_ANCHOR_LINE);
      const read = await readLyricRows(page);
      expectLyricsLayout(read, label, false);
      expectLyricsDepth(read, label);
      await expectActiveLineDrawnInFull(page, label);
      await expectForcedSpacingFits(page, label);
    }
  });
});

/**
 * Phase 8c.5: floating Back and More on detail pages (PR-28) and the sticky bar (PR-29).
 */
test.describe('Phase 8c.5 Phone Review Checks', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone' && testInfo.project.name !== 'pixel',
      'Phone review checks run on iphone and pixel projects'
    );
  });

  const PALETTES = [
    { name: 'pink', base: '#C2185B' },
    { name: 'yellow', base: '#FFEB3B' },
    { name: 'blue-gray', base: '#607D8B' },
    { name: 'dark', base: '#121212' },
  ];

  const applyPalette = (page: Page, base: string) => {
    const pal = generatePalette(base);
    return page.evaluate((vars) => {
      for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
    }, {
      '--color-bg': pal.bg, '--color-light': pal.light, '--color-muted': pal.muted, '--color-dark': pal.dark,
      '--color-vibrant': pal.vibrant, '--on-vibrant': pal.onVibrant, '--color-text-muted': pal.textMuted,
    });
  };

  /**
   * Contrast of an element's own color against the pixels drawn behind it (as PR-26): the element is
   * made transparent, the place is read from a screenshot, and the worst pixel counts.
   */
  async function renderedContrast(page: Page, target: Locator, inset = 0): Promise<number> {
    const fg = await target.evaluate((el) => {
      const color = getComputedStyle(el).color;
      (el as HTMLElement).style.setProperty('color', 'transparent', 'important');
      return color;
    });
    const box = await target.boundingBox();
    expect(box, 'the measured element is on the screen').toBeTruthy();
    const clip = { x: box!.x + inset, y: box!.y + inset, width: box!.width - 2 * inset, height: box!.height - 2 * inset };
    const png = await page.screenshot({ clip, animations: 'disabled', scale: 'css' });
    await target.evaluate((el) => (el as HTMLElement).style.removeProperty('color'));
    return page.evaluate(async ({ b64, fgColor }) => {
      const toRgb = (color: string) => {
        const c = document.createElement('canvas');
        c.width = c.height = 1;
        const ctx = c.getContext('2d', { willReadFrequently: true })!;
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        const d = ctx.getImageData(0, 0, 1, 1).data;
        return [d[0], d[1], d[2]];
      };
      const lum = (r: number, g: number, b: number) => {
        const f = (v: number) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const fgRgb = toRgb(fgColor);
      const l1 = lum(fgRgb[0], fgRgb[1], fgRgb[2]);
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = document.createElement('canvas');
      c.width = bitmap.width; c.height = bitmap.height;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(bitmap, 0, 0);
      const px = ctx.getImageData(0, 0, c.width, c.height).data;
      let worst = Infinity;
      for (let i = 0; i < px.length; i += 4) {
        const l2 = lum(px[i], px[i + 1], px[i + 2]);
        worst = Math.min(worst, (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
      }
      return worst;
    }, { b64: png.toString('base64'), fgColor: fg });
  }

  const contentColOf = (page: Page) => page.locator('.mw-content-column');
  const navOf = (page: Page) => page.getByRole('navigation', { name: 'Mobile Navigation' });

  /** Opens each detail page in turn and runs `check` on it. */
  async function onEachDetailPage(page: Page, check: (label: string, hasMenu: boolean) => Promise<void>) {
    const contentCol = contentColOf(page);
    const searchInput = page.getByPlaceholder(/Search/i).first();
    const headerReady = async () => {
      await expect(contentCol.locator('[data-testid="detail-header"] h1')).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(600);
      await waitForStill(page);
    };

    await navOf(page).getByRole('button', { name: 'Playlists' }).click();
    await contentCol.getByText(/hooks, no snares baby/i).first().click();
    await headerReady();
    await check('Playlist', true);

    await searchInput.fill('OK Computer');
    await searchInput.press('Enter');
    await contentCol.getByRole('button', { name: /OK Computer/i }).first().click();
    await expect(page.getByRole('button', { name: 'Play album' }).first()).toBeVisible({ timeout: 10_000 });
    await headerReady();
    await check('Album', false);

    await searchInput.fill('Radiohead');
    await searchInput.press('Enter');
    await contentCol.getByRole('button', { name: /Open artist Radiohead/i }).first().click();
    await expect(page.getByRole('button', { name: 'Play artist' }).first()).toBeVisible({ timeout: 10_000 });
    await headerReady();
    await check('Artist', false);

    await navOf(page).getByRole('button', { name: 'More' }).click();
    await page.getByRole('button', { name: /Vibes Genres/i }).click();
    await expect(page.getByText('Your top vibes')).toBeVisible({ timeout: 10_000 });
    await contentCol.getByRole('button', { name: /Open vibe/i }).first().click();
    await headerReady();
    await check('Vibe', false);
  }

  // The sizes of the Review 4 table, with the two sizes that the checks used before.
  const REVIEW_4_SIZES = [
    { width: 360, height: 689 }, { width: 360, height: 740 }, { width: 360, height: 800 }, { width: 375, height: 667 },
    { width: 390, height: 664 }, { width: 390, height: 844 }, { width: 402, height: 680 }, { width: 402, height: 874 },
    { width: 420, height: 912 }, { width: 440, height: 956 },
  ];

  test('PR-28 floating Back and More on detail pages @phone-review', async ({ page }) => {
    test.setTimeout(240_000);
    await loadMobile(page);

    await onEachDetailPage(page, async (label, hasMenu) => {
      const header = contentColOf(page).locator('[data-testid="detail-header"]');
      const back = header.getByTestId('detail-back');
      const more = header.getByTestId('detail-more');

      // No "Back to ..." text row: the Back button shows an icon only, and keeps its name.
      await expect(back, `${label}: Back`).toBeVisible();
      expect((await back.innerText()).trim(), `${label}: Back has no text`).toBe('');
      expect(await back.getAttribute('aria-label'), `${label}: Back keeps a name`).toMatch(/^(Back to .+|Go back)$/);
      await expect(more, `${label}: the More button shows only where the page has a menu`).toHaveCount(hasMenu ? 1 : 0);
      // The action row holds no second menu button.
      await expect(header.locator('button[aria-label="Playlist actions"]'), `${label}: one menu button`).toHaveCount(hasMenu ? 1 : 0);

      for (const size of REVIEW_4_SIZES) {
        const at = `${label} at ${size.width}x${size.height}`;
        await page.setViewportSize(size);
        await page.waitForTimeout(80);
        const m = await header.evaluate((el) => {
          const rect = (selector: string) => {
            const node = el.querySelector(selector);
            if (!node) return null;
            const r = node.getBoundingClientRect();
            return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
          };
          const head = el.getBoundingClientRect();
          // The right side of the page is where the content column's scrollbar starts. Phones draw the
          // scrollbar over the page (0px), but Playwright's WebKit gives it 8px of the width.
          const column = el.closest('.mw-content-column')!;
          const columnBox = column.getBoundingClientRect();
          return { columnRight: columnBox.right, windowRight: window.innerWidth, screen: columnBox.left + column.clientWidth, head: { top: head.top }, back: rect('[data-testid="detail-back"]'), more: rect('[data-testid="detail-more"]'), cover: rect('[data-testid="detail-cover"]') };
        });
        expect(m.back && m.cover, `${at}: Back and the cover are there`).toBeTruthy();
        expect(m.columnRight, `${at}: the content column fills the screen`).toBe(m.windowRight);
        expect(Math.min(m.back!.width, m.back!.height), `${at}: Back touch area`).toBeGreaterThanOrEqual(44);
        // The round surface is about 40px in a 44px touch area, 16px from the side of the screen.
        expect(Math.abs(m.back!.left - 14), `${at}: Back is ${m.back!.left}px from the left side`).toBeLessThanOrEqual(2);
        expect(Math.abs(m.back!.top - m.head.top), `${at}: Back is at the top`).toBeLessThanOrEqual(4);
        expect(m.cover!.top - m.head.top, `${at}: the cover is at the top, with no Back row above it`).toBeLessThanOrEqual(4);
        expect(m.back!.right, `${at}: Back does not cover the cover`).toBeLessThanOrEqual(m.cover!.left);
        if (hasMenu) {
          expect(Math.min(m.more!.width, m.more!.height), `${at}: More touch area`).toBeGreaterThanOrEqual(44);
          expect(Math.abs(m.screen - m.more!.right - 14), `${at}: More is ${m.screen - m.more!.right}px from the right side`).toBeLessThanOrEqual(2);
          expect(Math.abs(m.more!.top - m.head.top), `${at}: More is at the top`).toBeLessThanOrEqual(4);
          expect(m.more!.left, `${at}: More does not cover the cover`).toBeGreaterThanOrEqual(m.cover!.right);
        }
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(80);

      // The icons have at least 3:1 against their round surface, on the four palettes.
      for (const palette of PALETTES) {
        await applyPalette(page, palette.base);
        const backRatio = await renderedContrast(page, back, 12);
        expect(backRatio, `${label}, ${palette.name}: Back icon contrast ${backRatio.toFixed(2)}`).toBeGreaterThanOrEqual(3);
        if (hasMenu) {
          const moreRatio = await renderedContrast(page, more, 12);
          expect(moreRatio, `${label}, ${palette.name}: More icon contrast ${moreRatio.toFixed(2)}`).toBeGreaterThanOrEqual(3);
        }
      }
    });
  });

  test('PR-28 the detail header is at least 32px shorter, and Back and More still work @phone-review', async ({ page }) => {
    await loadMobile(page);
    const contentCol = contentColOf(page);
    await navOf(page).getByRole('button', { name: 'Playlists' }).click();
    await contentCol.getByText(/hooks, no snares baby/i).first().click();
    const header = contentCol.locator('[data-testid="detail-header"]');
    await expect(header.locator('h1')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(600);
    await waitForStill(page);

    // End of 8c.4, same page and size: the header was HEIGHT_AT_8C4 tall, with its 40px Back row above the cover.
    const HEIGHT_AT_8C4 = 383.3; // measured in the red run (pixel)
    const height = (await header.boundingBox())!.height;
    expect(height, `detail header height ${height}px`).toBeLessThanOrEqual(HEIGHT_AT_8C4 - 32);

    // More opens the playlist menu (PR-15 keeps its own check); Back goes to the Playlists tab.
    await header.getByTestId('detail-more').click();
    const menu = page.getByRole('dialog').filter({ hasText: 'Add to queue' });
    await expect(menu).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden({ timeout: 5_000 });
    await header.getByTestId('detail-back').click();
    await expect(page.getByPlaceholder('Filter playlists...')).toBeVisible({ timeout: 10_000 });
  });

  test('PR-29 sticky bar on detail pages @phone-review', async ({ page }) => {
    test.setTimeout(180_000);
    await loadMobile(page);
    const contentCol = contentColOf(page);
    await navOf(page).getByRole('button', { name: 'Playlists' }).click();
    await contentCol.getByText(/hooks, no snares baby/i).first().click();
    const header = contentCol.locator('[data-testid="detail-header"]');
    const title = header.locator('h1');
    await expect(title).toBeVisible({ timeout: 10_000 });
    await expect(contentCol.locator('[data-testid="mobile-list-row"]').first()).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(600);
    await waitForStill(page);

    const bar = page.getByTestId('detail-sticky-bar');
    const barState = () =>
      bar.evaluate((el) => {
        const s = getComputedStyle(el);
        return { inert: el.hasAttribute('inert'), ariaHidden: el.getAttribute('aria-hidden'), opacity: Number(s.opacity), slide: new DOMMatrixReadOnly(s.transform).m42 };
      });
    const HIDDEN = { inert: true, ariaHidden: 'true', opacity: 0, slide: -8 };
    const SHOWN = { inert: false, ariaHidden: null, opacity: 1, slide: 0 };
    const scrollTo = (top: number) => contentCol.evaluate((el, y) => { el.scrollTop = y; }, top);
    // Where a row is in the page, whatever the scroll position: this must never change.
    const rowPlace = () =>
      contentCol.evaluate((el) => {
        const row = el.querySelectorAll('[data-testid="mobile-list-row"]')[8];
        return Math.round((row.getBoundingClientRect().top + el.scrollTop) * 10) / 10;
      });

    // At the top of the page: hidden, inert and not in the accessibility tree.
    await expect.poll(barState).toEqual(HIDDEN);
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toHaveCount(1);
    await expect(bar.getByRole('button')).toHaveCount(0);
    const placeAtTop = await rowPlace();

    // Only transform and opacity animate.
    const transitions = await bar.evaluate((el) => getComputedStyle(el).transitionProperty.split(',').map((p) => p.trim()).sort());
    expect(transitions).toEqual(['opacity', 'transform']);

    // After the title leaves the screen: Back, the title on one line, and Play.
    await scrollTo(520);
    await expect.poll(barState, { timeout: 5_000 }).toEqual(SHOWN);
    expect(await rowPlace(), 'showing the bar moves no content').toBe(placeAtTop);
    // The bar's buttons have their own names, so the page's "Back to Playlists" and "Play playlist" each still find one button.
    const barBack = bar.getByRole('button', { name: 'Back', exact: true });
    const barPlay = bar.getByRole('button', { name: /^Play / });
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Play playlist' })).toHaveCount(1);
    const barTitle = bar.getByTestId('detail-sticky-title');
    await expect(barTitle).toHaveText((await title.innerText()).trim());
    expect(await barTitle.evaluate((el) => getComputedStyle(el).whiteSpace), 'the bar title is one line').toBe('nowrap');
    for (const [name, button] of [['Back', barBack], ['Play', barPlay]] as const) {
      const box = await button.boundingBox();
      expect(box, `bar ${name} is on the screen`).toBeTruthy();
      expect(Math.min(box!.width, box!.height), `bar ${name} touch area`).toBeGreaterThanOrEqual(44);
    }
    const barBox = await bar.boundingBox();
    const colBox = await contentCol.boundingBox();
    expect(Math.abs(barBox!.y - colBox!.y), 'the bar is at the top of the content column').toBeLessThanOrEqual(1);
    expect(barBox!.height, 'the bar is not taller than the app header bar').toBeLessThanOrEqual(56);
    expect(await bar.evaluate((el) => getComputedStyle(el).backdropFilter), 'no backdrop blur').toBe('none');

    // Its text has at least 4.5:1 on the four palettes.
    for (const palette of PALETTES) {
      await applyPalette(page, palette.base);
      const ratio = await renderedContrast(page, barTitle);
      expect(ratio, `${palette.name}: bar title contrast ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    }

    // Play does the same as the page's own Play: the same request.
    const isPlayCall = (request: { url: () => string; method: () => string }) =>
      request.method() === 'PUT' && /\/me\/player\/play/.test(request.url());
    const [fromBar] = await Promise.all([page.waitForRequest(isPlayCall), barPlay.click()]);
    await scrollTo(0);
    await expect.poll(barState, { timeout: 5_000 }).toEqual(HIDDEN);
    expect(await rowPlace(), 'hiding the bar moves no content').toBe(placeAtTop);
    const [fromPage] = await Promise.all([
      page.waitForRequest(isPlayCall),
      header.getByRole('button', { name: 'Play playlist' }).click(),
    ]);
    expect(fromBar.postData(), 'the bar Play sends the same request as the page Play').toBe(fromPage.postData());

    // Reduced motion: the bar appears with no movement.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await bar.evaluate((el) => { const s = getComputedStyle(el); return { slide: new DOMMatrixReadOnly(s.transform).m42, animates: s.transitionProperty }; }))
      .toEqual({ slide: 0, animates: 'opacity' });
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Keyboard focus: with the bar shown, a row that the browser brings fully into view is not behind the bar.
    // (A row that is fully out of view goes to the middle of the list. The case is a row that is partly cut off at the top.)
    await scrollTo(1400);
    await expect.poll(barState, { timeout: 5_000 }).toEqual(SHOWN);
    const focusRow = await contentCol.evaluate((el) => {
      const colTop = el.getBoundingClientRect().top;
      const rowButtons = Array.from(el.querySelectorAll<HTMLElement>('[data-testid="mobile-list-row"] button.mw-row-main'));
      const row = rowButtons.find((b) => b.getBoundingClientRect().top > colTop)!;
      // Cut off the first 10px of this row. The control after it takes the focus without a scroll.
      el.scrollTop += row.getBoundingClientRect().top - colTop + 10;
      const controls = Array.from(el.querySelectorAll<HTMLElement>('button, a[href], input')).filter((c) => c.tabIndex >= 0 && !c.hasAttribute('disabled'));
      controls[controls.indexOf(row) + 1].focus({ preventScroll: true });
      return { index: rowButtons.indexOf(row), top: row.getBoundingClientRect().top - colTop };
    });
    expect(focusRow.top, 'the row is partly cut off before it gets the focus').toBeLessThan(0);
    // A real key press moves the focus back to the row. After a script focus() that follows a click,
    // WebKit does not match :focus-visible, so that would not be keyboard focus.
    await page.keyboard.press('Shift+Tab');
    const readFocusedRow = () =>
      contentCol.evaluate((el, index) => {
        const row = el.querySelectorAll<HTMLElement>('[data-testid="mobile-list-row"] button.mw-row-main')[index];
        return { focused: document.activeElement === row, top: row.getBoundingClientRect().top - el.getBoundingClientRect().top };
      }, focusRow.index);
    await expect.poll(async () => (await readFocusedRow()).focused, { message: 'Shift+Tab moves the focus to the row' }).toBe(true);
    const focusedRowTop = (await readFocusedRow()).top;
    const barHeight = (await bar.boundingBox())!.height;
    expect(focusedRowTop, `the focused row starts ${focusedRowTop}px from the top, below the ${barHeight}px bar`).toBeGreaterThanOrEqual(barHeight);

    // Back does the same as the page's Back.
    await scrollTo(520);
    await expect.poll(barState, { timeout: 5_000 }).toEqual(SHOWN);
    await barBack.click();
    await expect(page.getByPlaceholder('Filter playlists...')).toBeVisible({ timeout: 10_000 });
    await expect(bar).toHaveCount(0);
  });
});

/**
 * Round 3 (Vipin, 21 Dec 2026: the Home card hover was not correct). On phone widths the card box is
 * not drawn: the cover is a sticker and the title stands on the page. The hover shadow filled the
 * whole box, so a shadowed rectangle showed around the sticker and its title. The lift also stayed
 * after a press, because the button keeps the focus and the lift was on :focus-within.
 *
 * Wide windows (Vipin, 22 Dec 2026): "the shadow should be below the card and not below the
 * rectangular component". He typed "yes" to the sticker look on the wide window, with changed 1440
 * lines in PR-41 and PR-42. So the card box is not drawn at any width.
 *
 * Review of 22 Dec 2026 (Vipin: "accordingly what is best for the ui just do that"): the checks read
 * every part of the card box, check reduced motion at both widths, and measure the row with six
 * playlists, so that it scrolls at every width.
 */

/**
 * What draws the box of a Home card: its own shadow, filter, background and border, and its ::before
 * and ::after layers (PR-41). The keyboard focus ring (outline) is not part of it.
 * It runs in the page: Playwright sends the source of this function, so it uses nothing from outside.
 */
function cardBoxParts(card: Element): string[] {
  const alpha = (color: string) => {
    const numbers = color.match(/[\d.]+/g)?.map(Number) ?? [];
    if (numbers.length === 0) return 0;
    return color.startsWith('rgba') || color.includes('/') ? numbers[numbers.length - 1] : 1;
  };
  const drawn = (style: CSSStyleDeclaration, name: string) => {
    const parts: string[] = [];
    if (style.boxShadow !== 'none') parts.push(`${name} box-shadow: ${style.boxShadow}`);
    if (style.filter !== 'none') parts.push(`${name} filter: ${style.filter}`);
    if (alpha(style.backgroundColor) > 0.01) parts.push(`${name} background: ${style.backgroundColor}`);
    if (style.backgroundImage !== 'none') parts.push(`${name} background-image`);
    for (const side of ['top', 'right', 'bottom', 'left']) {
      const width = parseFloat(style.getPropertyValue(`border-${side}-width`));
      const kind = style.getPropertyValue(`border-${side}-style`);
      const color = style.getPropertyValue(`border-${side}-color`);
      if (width > 0 && kind !== 'none' && kind !== 'hidden' && alpha(color) > 0.01) parts.push(`${name} border-${side}`);
    }
    return parts;
  };
  const parts = drawn(getComputedStyle(card), 'card');
  for (const which of ['::before', '::after']) {
    const style = getComputedStyle(card, which);
    const generated = style.content !== 'none' && style.content !== 'normal' && style.display !== 'none';
    if (generated && Number(style.opacity) > 0.01) parts.push(...drawn(style, which));
  }
  return parts;
}

/** Six playlists on Home, so the row of cards scrolls at every width (the mock has two). */
async function routeSixPlaylists(page: Page) {
  await page.route('**/api/spotify/proxy/me/playlists*', async (route) => {
    const items = Array.from({ length: 6 }, (_, i) => ({
      id: `row_playlist_${i + 1}`,
      name: `Row Playlist ${i + 1}`,
      description: '',
      collaborative: false,
      public: true,
      uri: `spotify:playlist:row_playlist_${i + 1}`,
      owner: { id: 'mock-user', display_name: 'Midori(VPN)' },
      images: [{ url: '/soundscape_ref/finalui.png', height: 300, width: 300 }],
      tracks: { href: `https://api.spotify.com/v1/playlists/row_playlist_${i + 1}/tracks`, total: 10 + i },
    }));
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items, total: 6, limit: 50, offset: 0 }),
    });
  });
}

/** The Rule C playlists of PR-24 on Home: 3 albums give one cover, 4 albums give the 2×2 mosaic. */
async function routeRuleCPlaylists(page: Page) {
  await page.route('**/api/spotify/proxy/me/playlists*', async (route) => {
    const pl = (id: string, name: string, total: number) => ({
      id, name, description: '', collaborative: false, public: true, uri: `spotify:playlist:${id}`,
      owner: { id: 'mock-user', display_name: 'Midori(VPN)' },
      images: [{ url: '/soundscape_ref/finalui.png', height: 300, width: 300 }],
      tracks: { href: `https://api.spotify.com/v1/playlists/${id}/tracks`, total },
    });
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [pl(PLAYLIST_3_ALBUMS_ID, 'Three Albums Mix', 3), pl(PLAYLIST_4_ALBUMS_ID, 'Four Albums Mix', 4)],
        total: 2, limit: 50, offset: 0,
      }),
    });
  });
}

test.describe('Round 3 Checks', () => {
  /** Loads Home at a size and returns the first Home card. */
  const loadHome = async (page: Page, width: number, height: number) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await waitForHydration(page);
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.mw-sticker-card').first()).toBeVisible({ timeout: 15_000 });
    await waitForStill(page);
    return page.locator('.mw-sticker-card').first();
  };
  /** Keyboard focus: a key press makes the focus "visible", then the card gets the focus. */
  const focusWithKeyboard = async (page: Page, card: Locator, label: string) => {
    await page.keyboard.press('Tab');
    await card.focus();
    expect(await card.evaluate((el) => el.matches(':focus-visible')), `${label}: the card has keyboard focus`).toBe(true);
  };
  const pressAndLeave = async (page: Page, card: Locator) => {
    const box = await card.boundingBox();
    expect(box, 'the card is on the screen').toBeTruthy();
    // The press starts on the title. A press on the cover image starts a native image drag, and
    // Chromium then keeps :hover and :active on the card until the next mouse move (measured).
    const title = await card.locator('.mw-card-title').boundingBox();
    expect(title, 'the card title is on the screen').toBeTruthy();
    await page.mouse.move(title!.x + title!.width / 2, title!.y + title!.height / 2);
    await page.mouse.down();
    // Let go outside the card: the button has the focus, and no click follows.
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height + 160, { steps: 4 });
    await page.mouse.up();
    await expect(card).toBeFocused();
  };
  const SIZES = [[390, 844], [1440, 900]] as const;

  test('PR-41 Home card hover: the sticker lifts, no box shows, no lift stays @phone-review', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Hover needs a mouse: the desktop project, at a phone width and at 1440');
    // It loads the page 4 times. In Docker one load can take 5 s.
    test.setTimeout(60_000);
    await setupPhoneReviewRoutes(page);

    const lifts = (card: Locator) =>
      card.evaluate((el) => {
        const lift = (node: Element | null) =>
          node ? Math.round(new DOMMatrixReadOnly(getComputedStyle(node).transform).m42 * 10) / 10 : 0;
        return { cardLift: lift(el), coverLift: lift(el.querySelector('.mw-sticker-card-cover')) };
      });
    // `box` lists what draws the card box: its shadow, filter, background, border, ::before and ::after.
    const state = async (card: Locator) => ({ ...(await lifts(card)), box: await card.evaluate(cardBoxParts) });
    const settled = async (card: Locator, expected: Awaited<ReturnType<typeof state>>, message: string) => {
      await expect.poll(() => state(card), { message, timeout: 3_000 }).toEqual(expected);
    };
    const rest = { cardLift: 0, coverLift: 0, box: [] as string[] };
    const lifted = { cardLift: 0, coverLift: -3, box: [] as string[] };

    // A phone width with a mouse (a narrow window on a PC), and a wide window. The cover is the sticker
    // at every width. The card box is not drawn, so the box does not lift and has no shadow.
    for (const [width, height] of SIZES) {
      const card = await loadHome(page, width, height);
      await settled(card, rest, `${width}: at rest`);
      await card.hover();
      await settled(card, lifted, `${width}: hover lifts the sticker only, with no box`);
      await page.mouse.move(width - 10, height - 14);
      await settled(card, rest, `${width}: back at rest after the mouse leaves`);
      await pressAndLeave(page, card);
      await settled(card, rest, `${width}: no lift stays after a press`);
      await focusWithKeyboard(page, card, `${width}`);
      await settled(card, lifted, `${width}: keyboard focus lifts the sticker`);
    }

    // Reduced motion (rule 6): nothing lifts, at both widths. The shadow of the sticker shows, so the
    // hover is on (PR-42), and the card box is still not drawn. "At rest" is also the start state, so
    // the lift is read after the time of the hover transition, and no transform transition may start.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const shadowShows = (card: Locator) =>
      card.evaluate((el) => getComputedStyle(el.querySelector('[data-sticker-shadow]')!).visibility === 'visible');
    /** Records each transform transition that starts on the card or its cover, from now on. */
    const recordMoves = (card: Locator) =>
      card.evaluate((el) => {
        const seen: string[] = [];
        (window as unknown as { __cardMoves: string[] }).__cardMoves = seen;
        for (const node of [el, el.querySelector('.mw-sticker-card-cover')]) {
          node?.addEventListener('transitionrun', (event) => {
            const name = (event as TransitionEvent).propertyName;
            if (event.target === node && ['transform', 'translate', 'scale', 'rotate'].includes(name)) seen.push(`${node === el ? 'card' : 'cover'} ${name}`);
          });
        }
      });
    const moves = () => page.evaluate(() => (window as unknown as { __cardMoves: string[] }).__cardMoves.slice());
    /** Two frames and 400ms: longer than the hover transition (--motion-hover, 280ms), so a lift that moves is seen. */
    const afterHoverTime = () =>
      page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 400)))));
    for (const [width, height] of SIZES) {
      const card = await loadHome(page, width, height);
      await recordMoves(card);
      await card.hover();
      await expect.poll(() => shadowShows(card), { message: `${width}, reduced motion: the hover is on`, timeout: 3_000 }).toBe(true);
      await afterHoverTime();
      expect(await state(card), `${width}, reduced motion: hover lifts nothing, and no box shows`).toEqual(rest);
      await page.mouse.move(width - 10, height - 14);
      await focusWithKeyboard(page, card, `${width}, reduced motion`);
      await expect.poll(() => shadowShows(card), { message: `${width}, reduced motion: the focus is on`, timeout: 3_000 }).toBe(true);
      await afterHoverTime();
      expect(await state(card), `${width}, reduced motion: keyboard focus lifts nothing, and no box shows`).toEqual(rest);
      expect(await moves(), `${width}, reduced motion: no transform transition runs on the card or its cover`).toEqual([]);
    }
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  });

  /**
   * Vipin, 22 Dec 2026: "the hover should be like the frame hover shadow not the container". After
   * PR-41 the hover on phone widths drew no shadow at all. The hover shadow must follow the sticker
   * (the cushion shape), like the shadow of the detail header cover. It is a fixed drop-shadow on a
   * layer of its own, behind the sticker, and only the opacity of that layer fades (rule 5).
   * At rest the layer is hidden: a filter on a layer of opacity 0 changes the edge smoothing of the
   * sticker in Chromium (measured: 2971 pixels of the PR-24 picture `cushion-home-card.png`).
   * The wide window has the same sticker and the same shadow (see the note above PR-41).
   */
  test('PR-42 Home card hover: the shadow follows the sticker, not the card box @phone-review', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Hover needs a mouse: the desktop project, at a phone width and at 1440');
    // It loads the page 4 times. In Docker one load can take 5 s.
    test.setTimeout(60_000);
    await setupPhoneReviewRoutes(page);

    const shadowState = (card: Locator) =>
      card.evaluate((el) => {
        const layer = el.querySelector('[data-sticker-shadow]');
        if (!layer) return null;
        const style = getComputedStyle(layer);
        return { opacity: Math.round(Number(style.opacity) * 100) / 100, visibility: style.visibility };
      });
    const SHOWN = { opacity: 1, visibility: 'visible' };
    // Hidden, not only clear: the layer with its filter is out of the picture at rest.
    const AT_REST = { opacity: 0, visibility: 'hidden' };
    const settled = async (card: Locator, expected: typeof SHOWN, message: string) => {
      await expect.poll(() => shadowState(card), { message, timeout: 3_000 }).toEqual(expected);
    };
    /** Records each CSS transition that starts on the shadow layer, from now on. */
    const recordTransitions = (card: Locator) =>
      card.evaluate((el) => {
        const layer = el.querySelector('[data-sticker-shadow]');
        const seen: string[] = [];
        (window as unknown as { __stickerShadowRuns: string[] }).__stickerShadowRuns = seen;
        layer?.addEventListener('transitionrun', (event) => {
          if (event.target === layer) seen.push((event as TransitionEvent).propertyName);
        });
      });
    const transitions = () =>
      page.evaluate(() => (window as unknown as { __stickerShadowRuns: string[] }).__stickerShadowRuns.slice());
    const facts = (card: Locator) =>
      card.evaluate((el) => {
        const layer = el.querySelector<HTMLElement>('[data-sticker-shadow]');
        const shape = layer?.firstElementChild ?? null;
        const cover = el.querySelector('.mw-sticker-card-cover');
        const lip = el.querySelector('.mw-cushion-lip');
        const title = el.querySelector('.mw-card-title');
        if (!layer || !shape || !cover || !lip || !title) return null;
        const box = (node: Element) => {
          const r = node.getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        };
        const layerStyle = getComputedStyle(layer);
        const shapeStyle = getComputedStyle(shape);
        const fill = shapeStyle.backgroundColor.match(/[\d.]+/g)?.map(Number) ?? [];
        return {
          liftsWithSticker: cover.contains(layer),
          behindSticker: !!(layer.compareDocumentPosition(lip) & Node.DOCUMENT_POSITION_FOLLOWING),
          filter: layerStyle.filter,
          transitionProperty: layerStyle.transitionProperty,
          transitionDuration: layerStyle.transitionDuration,
          pointerEvents: layerStyle.pointerEvents,
          shapeClip: shapeStyle.clipPath,
          // rgb(r g b) has 3 numbers; with 4 the last is the alpha.
          shapeFilled: fill.length === 3 || (fill.length === 4 && fill[3] > 0.5),
          shape: box(shape),
          lip: box(lip),
          titleTop: title.getBoundingClientRect().top,
          card: box(el),
        };
      });

    // The same sticker and the same shadow at a phone width (a narrow window on a PC) and on a wide window.
    for (const [width, height] of SIZES) {
      const card = await loadHome(page, width, height);
      await settled(card, AT_REST, `${width}: no shadow at rest, and the layer is hidden`);
      const atRest = await facts(card);
      expect(atRest, `${width}: the sticker has a shadow layer, the lip and a title`).not.toBeNull();
      await recordTransitions(card);
      await card.hover();
      await settled(card, SHOWN, `${width}: hover shows the shadow of the sticker`);

      const hovered = (await facts(card))!;
      expect(await card.evaluate(cardBoxParts), `${width}: nothing draws the card box (PR-41)`).toEqual([]);
      expect(hovered.liftsWithSticker, `${width}: the shadow layer is inside the cover, so it lifts with the sticker`).toBe(true);
      expect(hovered.behindSticker, `${width}: the shadow layer comes before the sticker, so the sticker covers its shape`).toBe(true);
      expect(hovered.pointerEvents, `${width}: the shadow layer takes no pointer events`).toBe('none');
      expect(hovered.filter, `${width}: the shadow is a drop-shadow, so it follows the clipped shape`).toContain('drop-shadow');
      expect(hovered.shapeClip, `${width}: the shadow shape is the cushion`).toContain('mw-cushion');
      expect(hovered.shapeFilled, `${width}: the shadow shape has a fill (a drop-shadow needs one)`).toBe(true);
      for (const side of ['x', 'y', 'width', 'height'] as const) {
        expect(
          Math.abs(hovered.shape[side] - hovered.lip[side]),
          `${width}: the shadow shape has the outline of the sticker (${side})`
        ).toBeLessThanOrEqual(0.5);
      }
      expect(hovered.shape.y + hovered.shape.height, `${width}: the shadow shape ends above the title`).toBeLessThan(hovered.titleTop);
      expect(hovered.shape.height, `${width}: the shadow shape is not the card box`).toBeLessThan(hovered.card.height - 20);

      // Rule 5: only the opacity of the layer fades. The drop-shadow itself stays the same. Visibility
      // only switches the layer on at once, and off when the fade out ends.
      expect(hovered.filter, `${width}: the drop-shadow is the same at rest and on hover`).toBe(atRest!.filter);
      expect(hovered.transitionProperty, `${width}: the layer transitions its opacity, and visibility as the switch`).toBe('opacity, visibility');
      const fadeIn = await transitions();
      expect(fadeIn.length, `${width}: the shadow fades in with a transition`).toBeGreaterThan(0);
      expect(fadeIn.every((property) => property === 'opacity'), `${width}: transitions of the fade in: ${fadeIn.join(', ')}`).toBe(true);

      await page.mouse.move(width - 10, height - 14);
      await settled(card, AT_REST, `${width}: no shadow after the mouse leaves, and the layer is hidden again`);
      const fadeOut = await transitions();
      expect(
        fadeOut.every((property) => property === 'opacity' || property === 'visibility'),
        `${width}: transitions of the fade in and the fade out: ${fadeOut.join(', ')}`
      ).toBe(true);
      await pressAndLeave(page, card);
      await settled(card, AT_REST, `${width}: no shadow stays after a press`);
      await focusWithKeyboard(page, card, `${width}`);
      await settled(card, SHOWN, `${width}: keyboard focus shows the shadow of the sticker`);
    }

    // Reduced motion (rule 6): the shadow shows and goes at once, with no fade, at both widths.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const [width, height] of SIZES) {
      const card = await loadHome(page, width, height);
      await settled(card, AT_REST, `${width}, reduced motion: no shadow at rest`);
      await recordTransitions(card);
      await card.hover();
      await settled(card, SHOWN, `${width}, reduced motion: hover shows the shadow`);
      await page.mouse.move(width - 10, height - 14);
      await settled(card, AT_REST, `${width}, reduced motion: no shadow after the mouse leaves`);
      await focusWithKeyboard(page, card, `${width}, reduced motion`);
      await settled(card, SHOWN, `${width}, reduced motion: keyboard focus shows the shadow`);
      expect(await transitions(), `${width}, reduced motion: no transition runs on the shadow layer`).toEqual([]);
    }
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  });

  /**
   * The row of cards scrolls sideways, so it clips. It runs from edge to edge of the page column, and
   * its padding leaves room for the lift (3px up) and for the shadow (12px soft) of the first and the
   * last card: on 22 Dec 2026 the lifted sticker was cut at its top edge on phone widths. Keyboard
   * focus on a card that the row cuts scrolls the whole sticker into the row, with room for its shadow.
   * Review of 22 Dec 2026: from 640px wide the row clipped 10px inside the column, and in Chromium the
   * focus did not scroll the row. Six playlists, so the row scrolls at every width.
   */
  test('PR-42 Home card row: room for the lift and the shadow, from edge to edge @phone-review', async ({ page }, testInfo) => {
    const name = testInfo.project.name;
    test.skip(name !== 'desktop' && name !== 'iphone' && name !== 'pixel', 'Layout check: iphone and pixel at 390, desktop at seven widths');
    // The desktop project loads the page 7 times. In Docker one load can take 5 s.
    test.setTimeout(60_000);
    await setupPhoneReviewRoutes(page);
    await routeSixPlaylists(page);

    /**
     * The row of cards, the page column and the room around the stickers inside every ancestor that
     * clips: above and at the left with the row at its start, at the right with the row at its end.
     */
    const room = () =>
      page.evaluate(() => {
        const cards = Array.from(document.querySelectorAll('.mw-sticker-card'));
        const first = cards[0];
        const last = cards[cards.length - 1];
        const shapeOf = (card: Element | undefined) => card?.querySelector('[data-sticker-shadow]')?.firstElementChild ?? null;
        const firstShape = shapeOf(first);
        const lastShape = shapeOf(last);
        const cover = first?.querySelector('.mw-sticker-card-cover');
        const column = document.querySelector<HTMLElement>('.mw-content-column');
        if (!firstShape || !lastShape || !cover || !column) return null;
        const clips: HTMLElement[] = [];
        for (let el = first.parentElement; el; el = el.parentElement) {
          const style = getComputedStyle(el);
          if (style.overflowX !== 'visible' || style.overflowY !== 'visible') clips.push(el);
        }
        // The first ancestor that clips is the row of cards.
        const row = clips[0];
        if (!row) return null;
        const inner = (el: HTMLElement) => {
          const r = el.getBoundingClientRect();
          return { left: r.left + el.clientLeft, top: r.top + el.clientTop, right: r.left + el.clientLeft + el.clientWidth };
        };
        const clip = () => {
          const edge = { left: -Infinity, top: -Infinity, right: Infinity };
          for (const el of clips) {
            const r = inner(el);
            edge.left = Math.max(edge.left, r.left);
            edge.top = Math.max(edge.top, r.top);
            edge.right = Math.min(edge.right, r.right);
          }
          return edge;
        };
        const round = (value: number) => Math.round(value * 10) / 10;
        row.scrollTo({ left: 0, behavior: 'instant' });
        const start = clip();
        const above = round(cover.getBoundingClientRect().top - start.top);
        const left = round(firstShape.getBoundingClientRect().left - start.left);
        row.scrollTo({ left: row.scrollWidth, behavior: 'instant' });
        const right = round(clip().right - lastShape.getBoundingClientRect().right);
        row.scrollTo({ left: 0, behavior: 'instant' });
        return {
          scrolls: row.scrollWidth > row.clientWidth + 1,
          rowLeft: round(inner(row).left),
          rowRight: round(inner(row).right),
          columnLeft: round(inner(column).left),
          columnRight: round(inner(column).right),
          above,
          left,
          right,
        };
      });
    /**
     * Scrolls the row so that the right edge of the row cuts a card by 40px (or by 20 to 40px), and the
     * rest of it shows. A card that is almost hidden would not test the focus scroll: Chromium scrolls
     * such a card into view by itself. Returns the index of the cut card (-1 if none).
     */
    const prepareCutCard = () =>
      page.evaluate(() => {
        const cards = Array.from(document.querySelectorAll('.mw-sticker-card'));
        // The row of cards is the first ancestor that clips.
        let row = cards[0]?.parentElement ?? null;
        while (row && getComputedStyle(row).overflowX === 'visible' && getComputedStyle(row).overflowY === 'visible') row = row.parentElement;
        if (!row) return -2;
        row.scrollTo({ left: 0, behavior: 'instant' });
        const right = row.getBoundingClientRect().left + row.clientLeft + row.clientWidth;
        const index = cards.findIndex((card) => card.getBoundingClientRect().right > right + 20);
        if (index < 0) return -1;
        const hidden = cards[index].getBoundingClientRect().right - right;
        row.scrollTo({ left: Math.max(0, hidden - 40), behavior: 'instant' });
        return index;
      });
    /** The smaller room at the left or the right of the sticker of a card, inside every ancestor that clips. */
    const roomAround = (index: number) =>
      page.evaluate((i) => {
        const card = document.querySelectorAll('.mw-sticker-card')[i];
        const shape = card?.querySelector('[data-sticker-shadow]')?.firstElementChild;
        if (!shape) return -Infinity;
        let left = -Infinity;
        let right = Infinity;
        for (let el = card.parentElement; el; el = el.parentElement) {
          const style = getComputedStyle(el);
          if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
          const r = el.getBoundingClientRect();
          left = Math.max(left, r.left + el.clientLeft);
          right = Math.min(right, r.left + el.clientLeft + el.clientWidth);
        }
        const s = shape.getBoundingClientRect();
        return Math.round(Math.min(s.left - left, right - s.right) * 10) / 10;
      }, index);

    const sizes = name === 'desktop'
      ? [[360, 740], [390, 844], [640, 900], [768, 1024], [1024, 768], [1280, 800], [1440, 900]] as const
      : [[390, 844]] as const;
    for (const [width, height] of sizes) {
      await loadHome(page, width, height);
      const space = await room();
      expect(space, `${width}: the first and the last card have a sticker with a shadow layer`).not.toBeNull();
      expect(space!.scrolls, `${width}: with six playlists the row scrolls`).toBe(true);
      expect(Math.abs(space!.rowLeft - space!.columnLeft), `${width}: the row clips at the left inner edge of the page column (${space!.rowLeft} vs ${space!.columnLeft})`).toBeLessThanOrEqual(0.5);
      expect(Math.abs(space!.rowRight - space!.columnRight), `${width}: the row clips at the right inner edge of the page column (${space!.rowRight} vs ${space!.columnRight})`).toBeLessThanOrEqual(0.5);
      expect(space!.above, `${width}: room above the sticker for the lift of 3px`).toBeGreaterThanOrEqual(4);
      expect(space!.left, `${width}: room at the left of the first card for its shadow`).toBeGreaterThanOrEqual(12);
      expect(space!.right, `${width}: room at the right of the last card for its shadow, with the row at its end`).toBeGreaterThanOrEqual(12);

      // Keyboard focus moves from a card that shows in full to the next card, which the row cuts.
      const index = await prepareCutCard();
      expect(index, `${width}: the right edge of the row cuts a card, and a card before it shows`).toBeGreaterThanOrEqual(1);
      await focusWithKeyboard(page, page.locator('.mw-sticker-card').nth(index - 1), `${width}, the card before`);
      expect(await roomAround(index), `${width}: card ${index + 1} is cut before it gets the focus`).toBeLessThan(0);
      const card = page.locator('.mw-sticker-card').nth(index);
      await card.focus();
      expect(await card.evaluate((el) => el.matches(':focus-visible')), `${width}: card ${index + 1} has keyboard focus`).toBe(true);
      await expect
        .poll(() => roomAround(index), {
          message: `${width}: keyboard focus on card ${index + 1} scrolls its whole sticker into the row, with room for its shadow`,
          timeout: 3_000,
        })
        .toBeGreaterThanOrEqual(12);
    }
  });

  test('The search box stands in the middle of the computer header @phone-review', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'The phone header has no buttons on the right');
    await setupPhoneReviewRoutes(page);
    const offMiddle = () =>
      page.evaluate(() => {
        const box = document.getElementById('global-search')!.getBoundingClientRect();
        return Math.abs((box.left + box.right) / 2 - document.documentElement.clientWidth / 2);
      });
    for (const widgetButtons of [1, 0]) {
      // A browser without small windows has no Widget button, so the right side is shorter.
      if (!widgetButtons) await page.addInitScript(() => Object.defineProperty(window, 'documentPictureInPicture', { value: undefined }));
      for (const [width, height] of [[1024, 768], [1280, 720], [1440, 900]] as const) {
        await loadHome(page, width, height);
        const where = `${width}, ${widgetButtons ? 'with' : 'without'} the Widget button`;
        await expect(page.locator('.mw-player-header').getByRole('button', { name: /Widget/ }), where).toHaveCount(widgetButtons);
        await expect.poll(offMiddle, { message: `${where}: pixels between the search box and the middle` }).toBeLessThanOrEqual(1);
      }
    }
  });

  /**
   * The cover fills its cushion (review of 22 Dec 2026). The cover was the size of the card (156 or
   * 180px), 10px larger than the cushion, so the cushion cut 10px off its right and bottom edges: the
   * right column and the bottom row of the 2×2 mosaic were cut, so its tiles were not equal.
   */
  test('PR-24 Home cover fills its cushion, at every width @phone-review', async ({ page }, testInfo) => {
    const name = testInfo.project.name;
    test.skip(name !== 'desktop' && name !== 'iphone' && name !== 'pixel', 'Layout check: iphone and pixel at 390, desktop at 390, 1024 and 1440');
    await setupPhoneReviewRoutes(page);
    await routeRuleCPlaylists(page);

    const fit = () =>
      page.evaluate(() => {
        const problems: string[] = [];
        let mosaics = 0;
        const round = (value: number) => Math.round(value * 10) / 10;
        document.querySelectorAll('.mw-content-column [data-testid="home-playlist-card"]').forEach((card, i) => {
          const cushion = card.querySelector('[data-cushion]');
          const cover = card.querySelector('[data-testid="playlist-cover"]');
          if (!cushion || !cover) {
            problems.push(`card ${i + 1}: no cushion or no cover`);
            return;
          }
          const c = cushion.getBoundingClientRect();
          const b = cover.getBoundingClientRect();
          for (const side of ['left', 'top', 'right', 'bottom'] as const) {
            if (Math.abs(b[side] - c[side]) > 0.5) problems.push(`card ${i + 1}: the ${side} edge of the cover is ${round(b[side] - c[side])}px off the cushion`);
          }
          if (getComputedStyle(cover).display === 'grid') {
            mosaics += 1;
            if (cover.children.length !== 4) problems.push(`card ${i + 1}: the mosaic has ${cover.children.length} tiles, not 4`);
            Array.from(cover.children).forEach((tile, j) => {
              const t = tile.getBoundingClientRect();
              if (Math.abs(t.width - c.width / 2) > 0.5 || Math.abs(t.height - c.height / 2) > 0.5) {
                problems.push(`card ${i + 1}: mosaic tile ${j + 1} is ${round(t.width)}×${round(t.height)}, not half the cushion (${round(c.width / 2)})`);
              }
            });
          }
        });
        return { problems, mosaics };
      });

    const sizes = name === 'desktop' ? [[390, 844], [1024, 768], [1440, 900]] as const : [[390, 844]] as const;
    for (const [width, height] of sizes) {
      await loadHome(page, width, height);
      await expect
        .poll(fit, { message: `${width}: every Home cover fills its cushion, and the 2×2 mosaic has four equal tiles`, timeout: 10_000 })
        .toEqual({ problems: [], mosaics: 1 });
    }
  });
});

/**
 * PR-43 (Vipin, 23 Dec 2026): the round 4 look was only on the player, the Queue and the Playlists tab:
 * "the revamped UI is not implemented in your top vibes, in the liked songs, ... listening profile, and in
 * the ... daily birthday mix, because ... the buttons and the songs arrangement and the list is not updated
 * to the newest UI, and this is the same case in multiple screens of phone itself".
 * The checks read the drawn style (white edge, tilt, lip), not class names.
 */
test.describe('Round 4b Checks', () => {
  /** A cover is a sticker: a white edge of 2px or more, and a small tilt. */
  const rowsWithoutSticker = (col: Locator, rowSelector: string) =>
    col.evaluate((root, selector) => {
      const rows = Array.from(root.querySelectorAll<HTMLElement>(selector)).filter((r) => r.getBoundingClientRect().height > 0);
      const isSticker = (el: Element) => {
        const s = getComputedStyle(el);
        return (
          el.getBoundingClientRect().width >= 36 &&
          s.borderTopColor === 'rgb(255, 255, 255)' &&
          parseFloat(s.borderTopWidth) >= 2 &&
          s.rotate !== 'none'
        );
      };
      return {
        rows: rows.length,
        plain: rows.filter((r) => !Array.from(r.querySelectorAll('*')).some(isSticker)).map((r) => (r.textContent ?? '').slice(0, 40)),
      };
    }, rowSelector);

  /** A primary button is a cushion sticker: a white edge and a darker lip under it. */
  const isCushionSticker = (button: Locator) =>
    button.evaluate((el) => {
      const s = getComputedStyle(el);
      return s.borderTopColor === 'rgb(255, 255, 255)' && parseFloat(s.borderTopWidth) >= 2 && s.boxShadow !== 'none';
    });

  test('PR-43 phone screens share the round 4 look @phone-review', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'The phone screens');
    await loadMobile(page);
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    const col = page.locator('.mw-content-column');
    const fromMore = async (tile: RegExp) => {
      await nav.getByRole('button', { name: 'More' }).click();
      await page.getByRole('dialog').getByRole('button', { name: tile }).first().click();
      await expect(page.getByRole('dialog')).toBeHidden({ timeout: 10_000 });
    };
    const expectStickerRows = async (screen: string) => {
      const row = col.locator('[data-testid="mobile-list-row"]').first();
      await expect(row, `${screen}: a row shows`).toBeVisible({ timeout: 10_000 });
      const look = await rowsWithoutSticker(col, '[data-testid="mobile-list-row"]');
      expect(look.rows, `${screen}: rows found`).toBeGreaterThan(0);
      expect(look.plain, `${screen}: rows with a plain cover`).toEqual([]);
      // Phones: the rows lie on the page, without a box (PR-1).
      const box = await row.evaluate((el) => {
        for (let node = el.parentElement; node && !node.classList.contains('mw-content-column'); node = node.parentElement) {
          const s = getComputedStyle(node);
          if (parseFloat(s.borderTopWidth) > 0 || !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor)) return node.className;
        }
        return null;
      });
      expect(box, `${screen}: a box around the rows`).toBeNull();
    };

    await expectStickerRows('Home');
    expect(
      await isCushionSticker(page.locator('[data-testid="mobile-mini-player"]').getByRole('button', { name: /^(Play|Pause)/i })),
      'the mini player Play/Pause is a cushion sticker'
    ).toBe(true);

    await nav.getByRole('button', { name: 'Mix' }).click();
    await expect(col.getByText('Daily Birthday Mix')).toBeVisible({ timeout: 10_000 });
    await expectStickerRows('Mix');
    expect(await isCushionSticker(col.getByRole('button', { name: /Play mix/i })), 'Mix: Play mix is a cushion sticker').toBe(true);

    await fromMore(/Frequencies/i);
    await expect(col.getByText('Listening Profile')).toBeVisible({ timeout: 10_000 });
    await expectStickerRows('Frequencies');
    expect(await isCushionSticker(col.getByRole('button', { name: 'Play All' })), 'Frequencies: Play All is a cushion sticker').toBe(true);

    await fromMore(/Library/i);
    await expect(col.getByText('Liked Songs').first()).toBeVisible({ timeout: 10_000 });
    await expectStickerRows('Liked Songs');

    await fromMore(/Recent Plays/i);
    await expect(col.getByRole('heading', { name: 'Recently Played' })).toBeVisible({ timeout: 10_000 });
    await expectStickerRows('Recent Plays');

    await fromMore(/Vibes Genres/i);
    const vibe = col.getByRole('button', { name: /Open vibe/i }).first();
    await expect(vibe).toBeVisible({ timeout: 10_000 });
    expect(await vibe.locator('[data-cushion]').count(), 'Vibes: the cover is a cushion, as on Home').toBeGreaterThan(0);
    await vibe.click();
    await expect(page.getByRole('button', { name: /Back to Vibes/i })).toBeVisible({ timeout: 10_000 });
    await expectStickerRows('Vibe page');

    const search = page.getByPlaceholder(/Search/i).first();
    await search.fill('Radiohead');
    await search.press('Enter');
    const artist = col.getByRole('button', { name: /Open artist Radiohead/i }).first();
    await expect(artist).toBeVisible({ timeout: 10_000 });
    await expectStickerRows('Search');
    await artist.click();
    await expect(col.locator('[data-testid="detail-header"]')).toBeVisible({ timeout: 10_000 });
    await expectStickerRows('Artist page');

    await nav.getByRole('button', { name: 'Playlists' }).click();
    await col.locator('[data-playlist-row-id] button').first().click();
    await expect(page.getByRole('button', { name: /Back to Playlists/i })).toBeVisible({ timeout: 10_000 });
    await expectStickerRows('Playlist page');
  });

  test('PR-43 desktop screens share the round 4 look, and titles fit from 1024 wide @phone-review', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'The desktop screens');
    const col = page.locator('.mw-content-column');
    const nav = page.getByRole('navigation', { name: 'Main Navigation' });
    await setupPhoneReviewRoutes(page);

    for (const [width, height] of [[1440, 900], [1280, 800], [1024, 768]] as const) {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await waitForHydration(page);
      await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 15_000 });

      for (const [tab, ready] of [['Library', 'Liked Songs'], ['Mix', 'Top tracks'], ['Vibes', 'Your top vibes'], ['Frequencies', 'Top Tracks']] as const) {
        const at = `${width}, ${tab}`;
        await nav.getByRole('button', { name: tab, exact: true }).click();
        await expect(col.getByRole('heading', { name: ready })).toBeVisible({ timeout: 10_000 });
        if (tab !== 'Vibes') await expect(col.locator('.mw-row').first()).toBeVisible({ timeout: 10_000 });
        // The mouse stays on the sidebar, so no row shows its hover state.
        const active = nav.locator('[aria-current="page"]');
        await expect(active, `${at}: one open page in the sidebar`).toHaveCount(1);
        expect(await active.evaluate((el) => getComputedStyle(el).boxShadow), `${at}: the open page is a sticker (white inner edge)`).toMatch(/rgb\(255, 255, 255\)[^,]*inset/);

        // A title is never cut to a few letters, and no button lies over it.
        const headers = await col.evaluate((root) =>
          Array.from(root.querySelectorAll<HTMLElement>('header')).filter((h) => h.querySelector('h1, h2, h3')).map((h) => {
            const title = h.querySelector<HTMLElement>('h1, h2, h3')!;
            const t = title.getBoundingClientRect();
            const covered = Array.from(h.querySelectorAll('button')).some((b) => {
              const r = b.getBoundingClientRect();
              return r.left < t.right - 1 && r.right > t.left + 1 && r.top < t.bottom - 1 && r.bottom > t.top + 1;
            });
            return { title: title.textContent, cut: title.scrollWidth > title.clientWidth + 1, covered };
          })
        );
        expect(headers.length, `${at}: section headers`).toBeGreaterThan(0);
        expect(headers.filter((h) => h.cut || h.covered), `${at}: titles that are cut or covered`).toEqual([]);

        if (tab === 'Vibes') continue;
        const look = await rowsWithoutSticker(col, '.mw-row');
        expect(look.plain, `${at}: rows with a plain cover`).toEqual([]);
        const narrow = await col.evaluate((root) =>
          Array.from(root.querySelectorAll<HTMLElement>('.mw-row .mw-row-main div[title]'))
            .filter((t) => t.scrollWidth > t.clientWidth + 1 && t.clientWidth < 90)
            .map((t) => `${t.title}: ${t.clientWidth}px`)
        );
        expect(narrow, `${at}: song titles with less than 90px`).toEqual([]);
      }
    }
  });
});

/**
 * Phase 8e task 3: the launch overlay (PR-2, part 2). It shows only in the installed app
 * (display-mode: standalone), once for each start of the app.
 */
test.describe('Phase 8e Phone Review Checks', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone' && testInfo.project.name !== 'pixel',
      'Phone review checks run on iphone and pixel projects'
    );
  });

  /** Makes the page read as the installed app: `(display-mode: standalone)` matches. */
  const asInstalledApp = (page: Page) =>
    page.addInitScript(() => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (query: string) => {
        const list = real(query);
        if (!/display-mode:\s*standalone/.test(query)) return list;
        return new Proxy(list, {
          get: (target, key) => {
            if (key === 'matches') return true;
            const value = Reflect.get(target, key, target);
            return typeof value === 'function' ? value.bind(target) : value;
          },
        });
      };
    });

  /**
   * The overlay's state. Its timing is read from the animations themselves, and "at the start" is
   * read with every animation set back to time 0, so no result depends on how fast the page loaded.
   */
  const overlayState = (page: Page) =>
    page.evaluate(() => {
      const el = document.getElementById('mw-launch');
      if (!el) return null;
      const shows = () => {
        const s = getComputedStyle(el);
        return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0.01;
      };
      const image = el.querySelector<HTMLElement>('.mw-launch-image');
      const animated = (a: Animation) =>
        Array.from(new Set(((a.effect as KeyframeEffect | null)?.getKeyframes() ?? []).flatMap((f) => Object.keys(f))))
          .filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k))
          .sort();
      const all = el.getAnimations({ subtree: true });
      // The record turns until the app is ready, so it has no end.
      const ends = all.map((a) => Number(a.effect?.getComputedTiming().endTime ?? 0)).filter(Number.isFinite);
      const entersInMs = Math.max(0, ...ends);
      const showsNow = shows();
      // Set every animation back to its start, read, then put the times back.
      const times = all.map((a) => a.currentTime);
      all.forEach((a) => { a.currentTime = 0; });
      const showsAtStart = shows();
      all.forEach((a, i) => { a.currentTime = times[i]; });
      const s = getComputedStyle(el);
      return {
        launch: document.documentElement.getAttribute('data-launch'),
        showsNow,
        showsAtStart,
        fixed: s.position === 'fixed',
        background: s.backgroundColor,
        takesInput: s.pointerEvents !== 'none',
        entersInMs,
        animates: Array.from(new Set(all.flatMap(animated))).sort(),
        imageHasSize: !!image && image.getBoundingClientRect().width > 0,
        // The first content is in the same document, under the overlay, and not inside it.
        contentUnderIt: !!document.querySelector('[data-testid="music-world"] main') && !el.contains(document.querySelector('[data-testid="music-world"]')),
        animations: all.length,
      };
    });

  // Since the look of 24 Dec 2026 the overlay stays until the app is ready (Vipin: "yes, add all five looks and
  // push the branch"). Before, it left after 0.85 s and an empty page showed until the app's code had loaded.
  test('PR-2 bar colors and launch overlay: only in the installed app, stays until the app is ready, content under it @phone-review', async ({ page, request }) => {
    const manifest = await (await request.get('/manifest.webmanifest')).json();
    const toRgb = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
    };
    await setupMockE2ERoutes(page);

    // In a browser tab there is no launch overlay, and nothing of it animates.
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const inTab = await overlayState(page);
    expect(inTab, 'the overlay element is in the page').not.toBeNull();
    expect({ launch: inTab!.launch, showsNow: inTab!.showsNow, showsAtStart: inTab!.showsAtStart, animations: inTab!.animations }, 'browser tab')
      .toEqual({ launch: null, showsNow: false, showsAtStart: false, animations: 0 });

    // In the installed app: the overlay shows from the first paint, over the first content.
    // The page's clock is held, so the script's own timer runs only when this check moves the clock.
    // The app's code never comes here, so this also reads the latest moment at which the overlay leaves.
    await asInstalledApp(page);
    const noCode = (route: import('@playwright/test').Route) =>
      route.request().resourceType() === 'script' ? route.abort() : route.fallback();
    await page.route('**/_next/**', noCode);
    await page.evaluate(() => sessionStorage.clear());
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 60_000));
    await page.goto('/', { waitUntil: 'commit' });
    await page.waitForFunction(() => !!document.getElementById('mw-launch') && !!document.querySelector('[data-testid="music-world"] main'));
    const installed = await overlayState(page);
    expect({
      launch: installed!.launch, showsAtStart: installed!.showsAtStart, fixed: installed!.fixed,
      takesInput: installed!.takesInput, imageHasSize: installed!.imageHasSize, contentUnderIt: installed!.contentUnderIt,
    }, 'installed app').toEqual({ launch: '1', showsAtStart: true, fixed: true, takesInput: false, imageHasSize: true, contentUnderIt: true });
    expect(installed!.background, 'the overlay has the manifest background color').toBe(toRgb(manifest.background_color));
    expect(manifest.background_color.toLowerCase()).toBe(manifest.theme_color.toLowerCase());
    expect(installed!.animates, 'only opacity and transform move').toEqual(['opacity', 'transform']);
    expect(installed!.entersInMs, 'everything is in its place within 0.8 s').toBeLessThanOrEqual(800);

    // Without the app's code: gone 5 s after load, or sooner.
    await page.waitForLoadState('load');
    await page.clock.runFor(4400);
    expect((await overlayState(page))!.launch, 'it waits for the app').toBe('1');
    await page.clock.runFor(600);
    const afterLoad = await overlayState(page);
    expect({ launch: afterLoad!.launch, showsNow: afterLoad!.showsNow, showsAtStart: afterLoad!.showsAtStart }, 'the overlay is gone 5 s after load')
      .toEqual({ launch: null, showsNow: false, showsAtStart: false });
    await page.clock.resume();
    await page.unroute('**/_next/**', noCode);

    // A slow app: the overlay stays while the code is on its way, and leaves when the app is ready.
    let sendCode = () => {};
    const codeComes = new Promise<void>((resolve) => { sendCode = resolve; });
    const lateCode = async (route: import('@playwright/test').Route) => {
      if (route.request().resourceType() === 'script') await codeComes;
      await route.fallback();
    };
    await page.route('**/_next/**', lateCode);
    await page.evaluate(() => sessionStorage.clear());
    await page.goto('/', { waitUntil: 'commit' });
    await page.waitForFunction(() => !!document.getElementById('mw-launch'));
    await page.waitForTimeout(1500);
    const waiting = await overlayState(page);
    expect({ launch: waiting!.launch, showsNow: waiting!.showsNow }, 'it stays while the app loads').toEqual({ launch: '1', showsNow: true });
    sendCode();
    await waitForHydration(page);
    await expect(page.locator('html'), 'it leaves when the app is ready').not.toHaveAttribute('data-launch', /./, { timeout: 2_000 });
    // The app under it works.
    await expect(page.getByText('Continue Listening').first()).toBeVisible({ timeout: 15_000 });
    // The bars of the phone: not the old pink, and one color for the page.
    expect(manifest.theme_color.toLowerCase()).not.toBe('#c2185b');
    const barColor = page.locator('meta[name="theme-color"]');
    await expect(barColor).toHaveCount(1);
    await expect(barColor).toHaveAttribute('content', /^(?!#c2185b$).+/i);

    // Once for each start: a reload in the same session shows no overlay.
    await page.reload({ waitUntil: 'domcontentloaded' });
    const reloaded = await overlayState(page);
    expect({ showsNow: reloaded!.showsNow, showsAtStart: reloaded!.showsAtStart }, 'no overlay on a reload in the same session')
      .toEqual({ showsNow: false, showsAtStart: false });

    // Reduced motion: no overlay and no animation.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => sessionStorage.clear());
    await page.goto('/', { waitUntil: 'commit' });
    await page.waitForFunction(() => !!document.getElementById('mw-launch'));
    const reduced = await overlayState(page);
    expect({ showsNow: reduced!.showsNow, showsAtStart: reduced!.showsAtStart, animations: reduced!.animations }, 'reduced motion: nothing shows and nothing animates')
      .toEqual({ showsNow: false, showsAtStart: false, animations: 0 });
  });
});

test.describe('Small app faults (23 Dec 2026)', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(!['iphone', 'pixel'].includes(testInfo.project.name), 'Phone review checks run on iphone and pixel projects');
  });

  test('PR-44 Escape right after the Lyrics tap closes Lyrics, not Now Playing @phone-review', async ({ page }) => {
    await loadMobile(page);
    const panel = page.locator('.mw-now-playing-panel');
    await page.locator('[data-testid="mobile-mini-player"] button').first().click();
    await expect(panel).toHaveAttribute('data-sheet-state', 'open', { timeout: 15_000 });

    // The first time, the Lyrics code still loads when the key comes: one turn after the tap, in the page.
    await panel.getByRole('button', { name: 'Toggle Lyrics' }).first().evaluate(async (button: HTMLElement) => {
      button.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    // Longer than the time Lyrics needs to come in.
    await page.waitForTimeout(1500);
    await expect(page.locator('[aria-label="Lyrics"]'), 'Escape closes Lyrics').toHaveCount(0);
    await expect(panel, 'Now Playing stays open').toHaveAttribute('data-sheet-state', 'open');

    await page.keyboard.press('Escape');
    await expect(panel, 'the next Escape closes Now Playing').toHaveAttribute('data-sheet-state', 'closed', { timeout: 15_000 });
  });

  test('PR-45 a tap on a bottom bar tab leaves no outline; the Tab key still shows one @phone-review', async ({ page }) => {
    await loadMobile(page);
    const nav = page.getByRole('navigation', { name: 'Mobile Navigation' });
    const tab = nav.getByRole('button', { name: 'Playlists' });
    await tab.tap();
    await expect(tab).toHaveAttribute('aria-current', 'page');
    // With the focus on the tab, any key press draws the keyboard outline.
    await page.keyboard.press('Shift');
    expect(await tab.evaluate((el) => el.matches(':focus-visible')), 'no keyboard outline after a tap').toBe(false);

    await nav.getByRole('button', { name: 'Home' }).focus();
    await page.keyboard.press('Tab');
    expect(await tab.evaluate((el) => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'), 'the Tab key shows the outline').toBe(true);
  });
});
