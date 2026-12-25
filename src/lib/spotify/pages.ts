/* eslint-disable @typescript-eslint/no-explicit-any */

export interface Page {
  items: any[];
  /** How many entries Spotify sent. It can be more than `items`, which leaves out what can't play. */
  count: number;
  total: number;
}

/** The app allows itself 30 requests in 30 seconds. A long list must leave room for Play, Next and covers. */
const PAGES_WITHOUT_PAUSE = 3;
const PAUSE_MS = 1500;

export async function pauseBetweenPages(pagesLoaded: number): Promise<void> {
  if (pagesLoaded < PAGES_WITHOUT_PAUSE) return;
  await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
}

/**
 * Loads the pages after the first one, one at a time, so that other requests get their turn in between.
 * `onPage` gets everything loaded so far.
 */
export async function loadRestOfPages(options: {
  startAt: number;
  total: number;
  loadPage: (offset: number) => Promise<Page | null>;
  onPage?: (items: any[]) => void;
  max?: number;
}): Promise<any[]> {
  const { startAt, total, loadPage, onPage, max = 5000 } = options;
  const all: any[] = [];
  let offset = startAt;
  let end = Math.min(total, max);
  for (let pagesLoaded = 0; offset < end; pagesLoaded++) {
    await pauseBetweenPages(pagesLoaded);
    const page = await loadPage(offset);
    if (!page || page.count === 0) break;
    all.push(...page.items);
    offset += page.count;
    end = Math.min(page.total || end, max);
    onPage?.([...all]);
  }
  return all;
}
