import { expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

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
