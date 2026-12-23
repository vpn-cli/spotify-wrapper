import type { NavigationEntry, StackRootKey } from "./useMusicNavigation";

/**
 * How the app comes back to the screen that you were on.
 *
 * - The address names the screen: `/?screen=mix`, `/?playlist=<id>`. It can be bookmarked and sent.
 * - After a refresh, the tab's own memory brings back more: every open screen, so Back works as before.
 */

/** What the browser's Back button has to undo, one record for each step. */
export interface HistoryRecord {
  seq: number;
  kind: "detail" | "search";
  root: StackRootKey;
  returnRoot?: StackRootKey;
}

export interface SavedNavigation {
  activeRoot: StackRootKey;
  stacks: Record<StackRootKey, NavigationEntry[]>;
  history: HistoryRecord[];
  search: string;
}

export interface Screen {
  root: StackRootKey;
  detail: Partial<NavigationEntry> | null;
  search: string;
}

const STORAGE_KEY = "mw-navigation";
const OWN_PARAMS = ["screen", "playlist", "album", "artist", "vibe", "search"] as const;
/** The value goes into a Spotify address, so nothing that could change a path gets through. */
const ID = /^[\w-]{1,64}$/;
const MAX_SEARCH_LENGTH = 100;

const DETAILS = [
  { param: "playlist", tab: "playlists", field: "selectedPlaylistId" },
  { param: "album", tab: "album", field: "selectedAlbumId" },
  { param: "artist", tab: "artist", field: "selectedArtistId" },
  { param: "vibe", tab: "vibes", field: "selectedVibeId" },
] as const;

/** The same address with the screen's name in it. Other parts, such as `view=widget`, stay. */
export function addressOf(href: string, root: StackRootKey, entry: NavigationEntry, search: string): string {
  const url = new URL(href);
  for (const param of OWN_PARAMS) url.searchParams.delete(param);
  if (root === "search") {
    if (search) url.searchParams.set("search", search.slice(0, MAX_SEARCH_LENGTH));
  } else if (root !== "home") {
    url.searchParams.set("screen", root);
  }
  for (const { param, field } of DETAILS) {
    const id = entry[field];
    if (id) url.searchParams.set(param, id);
  }
  return url.toString();
}

export function readAddress(href: string, roots: readonly StackRootKey[]): Screen {
  const params = new URL(href).searchParams;
  const search = (params.get("search") ?? "").slice(0, MAX_SEARCH_LENGTH);
  const named = roots.find((root) => root === params.get("screen"));
  const found = DETAILS.find(({ param }) => ID.test(params.get(param) ?? ""));
  return {
    root: search ? "search" : named ?? "home",
    detail: found ? { tab: found.tab, [found.field]: params.get(found.param) } : null,
    search,
  };
}

function wasRefreshed(): boolean {
  const [entry] = window.performance?.getEntriesByType?.("navigation") ?? [];
  const type = (entry as PerformanceNavigationTiming | undefined)?.type;
  return type === "reload" || type === "back_forward";
}

export function saveNavigation(navigation: SavedNavigation): void {
  try {
    // An element of the page cannot be saved, and does not exist after a refresh.
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(navigation, (key, value) => (key === "sourceElement" ? null : value)));
  } catch {
    // Private mode or full storage: then a refresh uses the address.
  }
}

/** What this tab had open before a refresh, or null. `seq` is the number on the browser's current history entry. */
export function loadNavigation(seq: number): SavedNavigation | null {
  if (!wasRefreshed()) return null;
  try {
    const saved: SavedNavigation | null = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "null");
    // The two must agree, or Back would undo a step that the browser does not have.
    if (!saved?.stacks[saved.activeRoot]?.length || (saved.history.at(-1)?.seq ?? 0) !== seq) return null;
    return saved;
  } catch {
    return null;
  }
}
