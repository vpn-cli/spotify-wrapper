import { expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { generatePalette } from '../../src/lib/palette';

/**
 * Waits until the root has hydrated (HydrationMarker sets html[data-hydrated]).
 * Screenshots taken earlier catch the server HTML, and Playwright's caret hiding
 * then edits input styles that React is about to hydrate.
 */
export async function waitForHydration(page: Page, timeout = 30_000): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true', { timeout });
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function rectsOverlap(a: Rect, b: Rect, tolerance = 1): boolean {
  return (
    a.x < b.x + b.width - tolerance &&
    a.x + a.width > b.x + tolerance &&
    a.y < b.y + b.height - tolerance &&
    a.y + a.height > b.y + tolerance
  );
}

export async function assertNoOverlap(a: Locator, b: Locator, label = 'elements'): Promise<void> {
  const boxA = await a.boundingBox();
  const boxB = await b.boundingBox();
  expect(boxA, `${label}: first element has no bounding box`).not.toBeNull();
  expect(boxB, `${label}: second element has no bounding box`).not.toBeNull();
  if (boxA && boxB) {
    expect(
      rectsOverlap(boxA, boxB),
      `${label}: expected no overlap between ${JSON.stringify(boxA)} and ${JSON.stringify(boxB)}`
    ).toBe(false);
  }
}

export async function assertNoHorizontalOverflow(page: Page, contextLabel: string): Promise<void> {
  // Measure the settled page: a new tab slides in from 8px to the side for 200ms (task 6), and coming
  // from the right it counts in scrollWidth until it ends. The column can't scroll sideways on phones
  // (max-lg:overflow-x-hidden), so only content that stays too wide is a failure here.
  await page.evaluate(async () => {
    const col = document.querySelector('.mw-content-column');
    const entering = (col?.getAnimations({ subtree: true }) ?? []).filter((a) =>
      /^mw-tab-(fade|slide)-in$/.test((a as CSSAnimation).animationName ?? '')
    );
    // At most 1s: the entrance is 200ms, so a longer wait means a stuck animation, not a slow one.
    await Promise.race([
      Promise.all(entering.map((a) => a.finished.catch(() => undefined))),
      new Promise((resolve) => setTimeout(resolve, 1_000)),
    ]);
  });
  const result = await page.evaluate(() => {
    const docEl = document.documentElement;
    const docOverflow = docEl.scrollWidth > docEl.clientWidth + 1;
    const col = document.querySelector<HTMLElement>('.mw-content-column');
    const colOverflow = col ? col.scrollWidth > col.clientWidth + 1 : false;
    return {
      docScrollWidth: docEl.scrollWidth,
      docClientWidth: docEl.clientWidth,
      docOverflow,
      colScrollWidth: col?.scrollWidth ?? 0,
      colClientWidth: col?.clientWidth ?? 0,
      colOverflow,
    };
  });

  expect(
    result.docOverflow,
    `${contextLabel}: document horizontal overflow (${result.docScrollWidth} > ${result.docClientWidth})`
  ).toBe(false);
  expect(
    result.colOverflow,
    `${contextLabel}: .mw-content-column horizontal overflow (${result.colScrollWidth} > ${result.colClientWidth})`
  ).toBe(false);
}

export interface SmallTargetInfo {
  tag: string;
  text: string;
  ariaLabel: string | null;
  width: number;
  height: number;
  id: string;
}

export async function findSmallTargets(
  page: Page,
  rootSelector = 'body',
  minSize = 44
): Promise<SmallTargetInfo[]> {
  return page.evaluate(
    ({ rootSel, min }) => {
      const root = document.querySelector(rootSel) ?? document.body;
      const selector = 'button, a[href], input, select, textarea, [role="button"]';
      const nodes = Array.from(root.querySelectorAll<HTMLElement>(selector));
      const small: SmallTargetInfo[] = [];

      for (const el of nodes) {
        if (el.closest('[inert]') || el.closest('[aria-hidden="true"]')) continue;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        // Skip off-screen elements that are hidden in drawers/modals
        if (rect.right < 0 || rect.bottom < 0 || rect.left > window.innerWidth) continue;

        if (rect.width < min - 0.5 || rect.height < min - 0.5) {
          small.push({
            tag: el.tagName.toLowerCase(),
            text: (el.innerText || '').trim().slice(0, 40),
            ariaLabel: el.getAttribute('aria-label'),
            width: Math.round(rect.width * 10) / 10,
            height: Math.round(rect.height * 10) / 10,
            id: el.id || '',
          });
        }
      }
      return small;
    },
    { rootSel: rootSelector, min: minSize }
  );
}

export async function assertNoNestedScroll(container: Locator, label: string): Promise<void> {
  const nested = await container.evaluate((root) => {
    const offenders: Array<{ tag: string; className: string; scrollH: number; clientH: number }> = [];
    const all = root.querySelectorAll<HTMLElement>('*');
    for (const el of all) {
      const style = window.getComputedStyle(el);
      const oy = style.overflowY;
      if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 2) {
        offenders.push({
          tag: el.tagName.toLowerCase(),
          className: el.className.toString().slice(0, 80),
          scrollH: el.scrollHeight,
          clientH: el.clientHeight,
        });
      }
    }
    return offenders;
  });

  expect(nested, `${label}: found nested scroll containers: ${JSON.stringify(nested)}`).toEqual([]);
}

export async function assertZeroSeriousCriticalAxe(page: Page, contextLabel: string): Promise<void> {
  // Contrast is measured on the settled page: text caught mid fade-in (stagger, page enter) reads as
  // low contrast. Infinite animations (spinners, EQ bars) never settle and are left alone.
  await page.waitForFunction(
    () =>
      document.getAnimations().every((a) => {
        if (a.playState !== 'running') return true;
        const timing = a.effect?.getComputedTiming();
        return timing?.iterations === Infinity;
      }),
    null,
    { timeout: 5_000 }
  );
  const results = await new AxeBuilder({ page }).analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical'
  );
  const summary = severe.map((v) => ({
    id: v.id,
    impact: v.impact,
    description: v.description,
    nodes: v.nodes.slice(0, 3).map((n) => n.html.slice(0, 120)),
  }));
  expect(
    severe,
    `${contextLabel}: found ${severe.length} serious/critical axe violations: ${JSON.stringify(summary, null, 2)}`
  ).toEqual([]);
}

export function parseCssRgb(color: string): { r: number; g: number; b: number; a: number } | null {
  const match = color.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/i);
  if (!match) return null;
  return {
    r: Number(match[1]),
    g: Number(match[2]),
    b: Number(match[3]),
    a: match[4] !== undefined ? Number(match[4]) : 1,
  };
}

export function getCssContrastRatio(fg: string, bg: string): number | null {
  const c1 = parseCssRgb(fg);
  const c2 = parseCssRgb(bg);
  if (!c1 || !c2) return null;

  const toLum = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = (c: { r: number; g: number; b: number }) =>
    0.2126 * toLum(c.r) + 0.7152 * toLum(c.g) + 0.0722 * toLum(c.b);

  const l1 = lum(c1);
  const l2 = lum(c2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

/** The album palettes that contrast checks use: pink (the mock album), yellow, blue-gray and dark. */
export const CHECK_PALETTES = [
  { name: 'pink', base: '#C2185B' },
  { name: 'yellow', base: '#FFEB3B' },
  { name: 'blue-gray', base: '#607D8B' },
  { name: 'dark', base: '#121212' },
] as const;

/**
 * Sets the 7 color variables that generatePalette derives from `base` on <html>, as
 * PaletteBackground does for an album. The first call keeps the app's own values for clearCheckPalette.
 */
export async function applyCheckPalette(page: Page, base: string): Promise<void> {
  const pal = generatePalette(base);
  await page.evaluate((vars) => {
    const root = document.documentElement;
    const store = window as unknown as { __checkPaletteSaved?: Record<string, string> };
    if (!store.__checkPaletteSaved) {
      store.__checkPaletteSaved = Object.fromEntries(Object.keys(vars).map((k) => [k, root.style.getPropertyValue(k)]));
    }
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  }, {
    '--color-bg': pal.bg, '--color-light': pal.light, '--color-muted': pal.muted, '--color-dark': pal.dark,
    '--color-vibrant': pal.vibrant, '--on-vibrant': pal.onVibrant, '--color-text-muted': pal.textMuted,
  });
}

/** Puts back the app's own palette values that the first applyCheckPalette call replaced. */
export async function clearCheckPalette(page: Page): Promise<void> {
  await page.evaluate(() => {
    const root = document.documentElement;
    const store = window as unknown as { __checkPaletteSaved?: Record<string, string> };
    for (const [k, v] of Object.entries(store.__checkPaletteSaved ?? {})) {
      if (v) root.style.setProperty(k, v);
      else root.style.removeProperty(k);
    }
    delete store.__checkPaletteSaved;
  });
}

export interface ContrastPart {
  label: string;
  /** Where the text is, in page pixels. */
  box: Rect;
  /** The text color as getComputedStyle gives it. */
  color: string;
  /** The product of `opacity` from the text up to <html>. */
  opacity: number;
}

/** A screenshot in CSS pixels of a clip, cut to the viewport, for the contrast helpers below. */
export interface ContrastShot {
  b64: string;
  /** The page position of the top-left pixel. */
  origin: { x: number; y: number };
}

export async function contrastShot(page: Page, clip: Rect): Promise<ContrastShot> {
  const view = page.viewportSize();
  const x = Math.max(0, Math.floor(clip.x));
  const y = Math.max(0, Math.floor(clip.y));
  const right = Math.min(view?.width ?? Infinity, Math.ceil(clip.x + clip.width));
  const bottom = Math.min(view?.height ?? Infinity, Math.ceil(clip.y + clip.height));
  const png = await page.screenshot({
    clip: { x, y, width: right - x, height: bottom - y },
    animations: 'disabled',
    scale: 'css',
  });
  return { b64: png.toString('base64'), origin: { x, y } };
}

/**
 * WCAG contrast of text against the real rendered background. `background` is a contrastShot taken
 * with the text of every part transparent, so it holds only what is drawn behind the text, film grain
 * included. For each pixel of a part's box, the text color at its effective alpha (color alpha x
 * opacity) is mixed over that pixel, and the ratio of the mix against the pixel counts. Returns the
 * worst ratio of each part (NaN when the box is not inside the shot or the color can't be parsed).
 */
export async function worstContrastOnRenderedBackground(
  page: Page,
  background: ContrastShot,
  parts: ContrastPart[]
): Promise<Array<{ label: string; worst: number }>> {
  return page.evaluate(
    async ({ b64, origin, parts: measured }) => {
      const probe = document.createElement('canvas');
      probe.width = probe.height = 1;
      const probeCtx = probe.getContext('2d', { willReadFrequently: true })!;
      // A color the canvas can't parse leaves fillStyle as it was. Two sentinels catch that: no color.
      const toRgba = (color: string) => {
        const parsed = ['#010203', '#040506'].some((sentinel) => {
          probeCtx.fillStyle = sentinel;
          probeCtx.fillStyle = color;
          return probeCtx.fillStyle !== sentinel;
        });
        if (!parsed) return null;
        probeCtx.clearRect(0, 0, 1, 1);
        probeCtx.fillRect(0, 0, 1, 1);
        const d = probeCtx.getImageData(0, 0, 1, 1).data;
        return [d[0], d[1], d[2], d[3] / 255];
      };
      const lum = (r: number, g: number, b: number) => {
        const f = (v: number) => {
          const s = v / 255;
          return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(bitmap, 0, 0);
      const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
      return measured.map((part) => {
        const fg = toRgba(part.color);
        if (!fg) return { label: part.label, worst: NaN };
        const a = fg[3] * part.opacity;
        const x0 = clamp(Math.floor(part.box.x - origin.x), canvas.width);
        const x1 = clamp(Math.ceil(part.box.x + part.box.width - origin.x), canvas.width);
        const y0 = clamp(Math.floor(part.box.y - origin.y), canvas.height);
        const y1 = clamp(Math.ceil(part.box.y + part.box.height - origin.y), canvas.height);
        let worst = x1 > x0 && y1 > y0 ? Infinity : NaN;
        for (let row = y0; row < y1; row++) {
          for (let col = x0; col < x1; col++) {
            const i = (row * canvas.width + col) * 4;
            const bg = [px[i], px[i + 1], px[i + 2]];
            const mixed = [0, 1, 2].map((k) => fg[k] * a + bg[k] * (1 - a));
            const l1 = lum(mixed[0], mixed[1], mixed[2]);
            const l2 = lum(bg[0], bg[1], bg[2]);
            worst = Math.min(worst, (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
          }
        }
        return { label: part.label, worst };
      });
    },
    { ...background, parts }
  );
}

/**
 * Contrast of text as it is drawn. `drawn` and `background` are contrastShots of the same clip: the
 * text shown, then the text transparent. For each box, the best ratio of a pixel in `drawn` against the
 * same pixel in `background`, which is where a glyph covers the pixel fully. So anything drawn over
 * the text counts (an overlay, a fade). A box whose text draws nothing gives 1; a box outside the
 * shots gives NaN.
 */
export async function bestDrawnContrast(
  page: Page,
  drawn: ContrastShot,
  background: ContrastShot,
  boxes: Array<{ label: string; box: Rect }>
): Promise<Array<{ label: string; best: number }>> {
  return page.evaluate(
    async ({ drawnB64, backgroundB64, origin, boxes: measured }) => {
      const pixels = async (b64: string) => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(bitmap, 0, 0);
        return { width: bitmap.width, height: bitmap.height, data: ctx.getImageData(0, 0, bitmap.width, bitmap.height).data };
      };
      const text = await pixels(drawnB64);
      const back = await pixels(backgroundB64);
      const lum = (px: Uint8ClampedArray, i: number) => {
        const f = (v: number) => {
          const s = v / 255;
          return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * f(px[i]) + 0.7152 * f(px[i + 1]) + 0.0722 * f(px[i + 2]);
      };
      const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
      return measured.map(({ label, box }) => {
        const x0 = clamp(Math.floor(box.x - origin.x), text.width);
        const x1 = clamp(Math.ceil(box.x + box.width - origin.x), text.width);
        const y0 = clamp(Math.floor(box.y - origin.y), text.height);
        const y1 = clamp(Math.ceil(box.y + box.height - origin.y), text.height);
        let best = x1 > x0 && y1 > y0 ? 1 : NaN;
        for (let row = y0; row < y1; row++) {
          for (let col = x0; col < x1; col++) {
            const i = (row * text.width + col) * 4;
            const l1 = lum(text.data, i);
            const l2 = lum(back.data, i);
            best = Math.max(best, (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
          }
        }
        return { label, best };
      });
    },
    { drawnB64: drawn.b64, backgroundB64: background.b64, origin: drawn.origin, boxes }
  );
}

/**
 * Text pixels of `reference` that `shot` leaves out. All three are contrastShots of the same clip;
 * `empty` has the text gone. A pixel is text where it differs from `empty` by 2:1 or more, and holds
 * nothing where it differs by less than 1.2:1, so edge pixels that only blend differently don't count.
 * Returns the text pixels of `reference`, the missing ones, and the rows (from the top) that hold them.
 */
export async function missingInk(
  page: Page,
  shot: ContrastShot,
  reference: ContrastShot,
  empty: ContrastShot
): Promise<{ reference: number; missing: number; rows: number[] }> {
  return page.evaluate(
    async ({ shotB64, referenceB64, emptyB64 }) => {
      const pixels = async (b64: string) => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(bitmap, 0, 0);
        return { width: bitmap.width, data: ctx.getImageData(0, 0, bitmap.width, bitmap.height).data };
      };
      const [drawn, wanted, none] = [await pixels(shotB64), await pixels(referenceB64), await pixels(emptyB64)];
      const lum = (px: Uint8ClampedArray, i: number) => {
        const f = (v: number) => {
          const s = v / 255;
          return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * f(px[i]) + 0.7152 * f(px[i + 1]) + 0.0722 * f(px[i + 2]);
      };
      const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      let reference = 0;
      let missing = 0;
      const rows = new Set<number>();
      for (let i = 0; i < none.data.length; i += 4) {
        const back = lum(none.data, i);
        if (ratio(lum(wanted.data, i), back) < 2) continue;
        reference++;
        if (ratio(lum(drawn.data, i), back) < 1.2) {
          missing++;
          rows.add(Math.floor(i / 4 / none.width));
        }
      }
      return { reference, missing, rows: [...rows].sort((a, b) => a - b) };
    },
    { shotB64: shot.b64, referenceB64: reference.b64, emptyB64: empty.b64 }
  );
}

/**
 * A sheet slides up for 400 ms, and on a slow machine it starts late. Before it stands still, a tap can land on the
 * row above, and a box measured mid-way gets fractional edges (PR-15: 47.99994 < 48).
 */
export async function waitForSheetStill(sheet: Locator): Promise<void> {
  await expect
    .poll(
      () =>
        sheet.evaluate(async (el) => {
          const before = el.getBoundingClientRect().y;
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          return (
            !el.hasAttribute('data-starting-style') &&
            el.getAnimations().every((a) => a.playState !== 'running') &&
            el.getBoundingClientRect().y === before
          );
        }),
      { message: 'the sheet still slides', timeout: 5_000 }
    )
    .toBe(true);
}
