"use client";

import {
  useState,
  useCallback,
  useRef,
  useEffect,
  useLayoutEffect,
  startTransition,
  addTransitionType,
  type RefObject,
} from "react";
import {
  morphStore,
  parseMorphEntityId,
  parseMorphKind,
} from "@/lib/motion/morphStore";
import {
  addressOf,
  loadNavigation,
  readAddress,
  saveNavigation,
  type HistoryRecord,
} from "./navigationMemory";

export type TabType =
  | "home"
  | "library"
  | "recent"
  | "mix"
  | "playlists"
  | "search"
  | "album"
  | "artist"
  | "queue"
  | "frequencies"
  | "vibes"
  | "memories";

export type RootTabType =
  | "home"
  | "playlists"
  | "mix"
  | "vibes"
  | "library"
  | "memories"
  | "frequencies"
  | "recent";

export type StackRootKey = RootTabType | "search";

const ROOT_TABS: readonly RootTabType[] = [
  "home",
  "playlists",
  "mix",
  "vibes",
  "library",
  "memories",
  "frequencies",
  "recent",
];

function isRootTab(tab: TabType): tab is RootTabType {
  return (ROOT_TABS as readonly string[]).includes(tab);
}

/** View transition types for the directional detail motion (phones only). */
export const NAV_FORWARD = "mw-nav-forward";
export const NAV_BACK = "mw-nav-back";

/** Bottom-nav order, then the More tiles: a tab switch slides toward the tab you picked. */
const TAB_SLIDE_ORDER: readonly StackRootKey[] = [
  "home",
  "playlists",
  "mix",
  "memories",
  "vibes",
  "library",
  "frequencies",
  "recent",
];

export type TabDirection = -1 | 0 | 1;

function tabDirectionBetween(from: StackRootKey, to: StackRootKey): TabDirection {
  const a = TAB_SLIDE_ORDER.indexOf(from);
  const b = TAB_SLIDE_ORDER.indexOf(to);
  if (a < 0 || b < 0 || a === b) return 0;
  return b > a ? 1 : -1;
}

/** Directional screen motion is for phones only; desktop stays as it was (MOTION_PLAN rule 3). */
function isPhoneLayout(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(max-width: 1023.98px)").matches
  );
}

export interface NavigationEntry {
  tab: TabType;
  selectedPlaylistId: string | null;
  selectedAlbumId: string | null;
  selectedArtistId: string | null;
  selectedVibeId: string | null;
  sourceElement: HTMLElement | null;
  morphId: string | null;
  scrollTop: number;
}

function extractMorphId(sourceElement?: HTMLElement | null): string | null {
  if (!sourceElement) return null;
  const own = sourceElement.getAttribute("data-morph-id");
  if (own) return own;
  const nested = sourceElement.querySelector("[data-morph-id]");
  if (nested) return nested.getAttribute("data-morph-id");
  const ancestor = sourceElement.closest("[data-morph-id]");
  return ancestor ? ancestor.getAttribute("data-morph-id") : null;
}

interface NavState {
  activeRoot: StackRootKey;
  stacks: Record<StackRootKey, NavigationEntry[]>;
  pendingScrollTop: number;
  version: number;
  skipTransition: boolean;
  /** The direction of the last tab switch, for the tab slide; 0 for every other move. */
  tabDirection: TabDirection;
}

function createRootEntry(tab: StackRootKey): NavigationEntry {
  return {
    tab,
    selectedPlaylistId: null,
    selectedAlbumId: null,
    selectedArtistId: null,
    selectedVibeId: null,
    sourceElement: null,
    morphId: null,
    scrollTop: 0,
  };
}

function createInitialNavState(): NavState {
  return {
    activeRoot: "home",
    stacks: {
      home: [createRootEntry("home")],
      playlists: [createRootEntry("playlists")],
      mix: [createRootEntry("mix")],
      vibes: [createRootEntry("vibes")],
      library: [createRootEntry("library")],
      memories: [createRootEntry("memories")],
      frequencies: [createRootEntry("frequencies")],
      recent: [createRootEntry("recent")],
      search: [createRootEntry("search")],
    },
    pendingScrollTop: 0,
    version: 0,
    skipTransition: false,
    tabDirection: 0,
  };
}

function withSavedScroll(stack: NavigationEntry[], scrollTop: number): NavigationEntry[] {
  if (stack.length === 0) return stack;
  const next = stack.slice();
  const top = next[next.length - 1];
  next[next.length - 1] = { ...top, scrollTop };
  return next;
}

function isSameEntryView(
  a: NavigationEntry | undefined,
  b: Omit<NavigationEntry, "scrollTop">
): boolean {
  return Boolean(
    a &&
      a.tab === b.tab &&
      a.selectedPlaylistId === b.selectedPlaylistId &&
      a.selectedAlbumId === b.selectedAlbumId &&
      a.selectedArtistId === b.selectedArtistId &&
      a.selectedVibeId === b.selectedVibeId
  );
}

export interface UseMusicNavigationOptions {
  onNavigate?: () => void;
  scrollContainerRef?: RefObject<HTMLElement | null>;
  /** Sync forward/back navigation with browser history. Defaults to `true`. */
  enableHistory?: boolean;
}

/** A swipe through screens, or a step back in the browser's history, writes the address once, at the end. */
const ADDRESS_DELAY_MS = 300;

/** The app's own number of a browser history entry; 0 for an entry the app did not add. */
function readHistorySeq(state: unknown): number {
  const seq = state && typeof state === "object" ? (state as { mwNavSeq?: unknown }).mwNavSeq : undefined;
  return typeof seq === "number" ? seq : 0;
}

export function useMusicNavigation(options?: UseMusicNavigationOptions) {
  const enableHistory = options?.enableHistory ?? true;
  const [navState, setNavState] = useState<NavState>(createInitialNavState);
  const navStateRef = useRef<NavState>(navState);
  navStateRef.current = navState;

  const [globalSearch, setGlobalSearch] = useState("");

  const onNavigateRef = useRef(options?.onNavigate);
  useEffect(() => {
    onNavigateRef.current = options?.onNavigate;
  });

  const scrollContainerRef = options?.scrollContainerRef;
  const scrollContainerRefStable = useRef(scrollContainerRef);
  scrollContainerRefStable.current = scrollContainerRef;

  const historyStackRef = useRef<HistoryRecord[]>([]);
  const nextHistorySeqRef = useRef(1);
  const lastAppliedVersionRef = useRef(0);

  useLayoutEffect(() => {
    if (lastAppliedVersionRef.current === navState.version) return;
    lastAppliedVersionRef.current = navState.version;
    const container = scrollContainerRefStable.current?.current;
    if (container) {
      container.scrollTop = navState.pendingScrollTop;
    }
  }, [navState.version, navState.pendingScrollTop]);

  const readScrollTop = useCallback((): number => {
    return scrollContainerRefStable.current?.current?.scrollTop ?? 0;
  }, []);

  const notifyNavigate = useCallback(() => {
    onNavigateRef.current?.();
  }, []);

  const pushBrowserHistory = useCallback(
    (record: Omit<HistoryRecord, "seq">) => {
      if (!enableHistory || typeof window === "undefined") return;
      // A page refresh starts this counter again, but the browser keeps history.state. Count on from
      // the number it holds: with a lower number, handlePopState took every Back for a step forward.
      const seq = Math.max(nextHistorySeqRef.current, readHistorySeq(window.history.state) + 1);
      nextHistorySeqRef.current = seq + 1;
      historyStackRef.current.push({ ...record, seq });
      try {
        const nextState = {
          ...(window.history.state && typeof window.history.state === "object"
            ? window.history.state
            : {}),
          mwNavSeq: seq,
          mwNavRoot: record.root,
        };
        window.history.pushState(nextState, "");
      } catch {
        // Ignore SecurityError in restricted environments.
      }
    },
    [enableHistory]
  );

  const trimTrailingHistoryForRoot = useCallback(
    (root: StackRootKey, kind?: "detail" | "search") => {
      if (!enableHistory || typeof window === "undefined") return;
      let contiguousTopCount = 0;
      const stack = historyStackRef.current;
      for (let i = stack.length - 1; i >= 0; i--) {
        const rec = stack[i];
        if (rec.root === root && (!kind || rec.kind === kind)) {
          contiguousTopCount++;
        } else {
          break;
        }
      }
      if (contiguousTopCount > 0) {
        stack.splice(stack.length - contiguousTopCount, contiguousTopCount);
      }
      // Also remove any non-top orphaned entries for this root/kind
      historyStackRef.current = stack.filter(
        (rec) => !(rec.root === root && (!kind || rec.kind === kind))
      );
      if (contiguousTopCount > 0) {
        try {
          window.history.go(-contiguousTopCount);
        } catch {
          // Ignore if history navigation is restricted.
        }
      }
    },
    [enableHistory]
  );

  // The server always sends Home, so the screen from before a refresh, or from a link, comes in here:
  // after the page's HTML is taken over, and before the next paint.
  useLayoutEffect(() => {
    if (!enableHistory) return;
    const seq = readHistorySeq(window.history.state);
    const saved = loadNavigation(seq);
    const linked = readAddress(window.location.href, ROOT_TABS);
    if (!saved && linked.root === "home" && !linked.detail) return;

    if (saved) historyStackRef.current = saved.history;
    setGlobalSearch(saved ? saved.search : linked.search);
    setNavState((prev) => {
      const activeRoot = saved?.activeRoot ?? linked.root;
      const linkedStack = [createRootEntry(linked.root)];
      if (linked.detail) linkedStack.push({ ...createRootEntry(linked.root), ...linked.detail });
      return {
        ...prev,
        activeRoot,
        stacks: { ...prev.stacks, ...(saved ? saved.stacks : { [activeRoot]: linkedStack }) },
        version: prev.version + 1,
        skipTransition: true,
      };
    });
  }, [enableHistory]);

  const addressTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const globalSearchRef = useRef(globalSearch);
  globalSearchRef.current = globalSearch;
  const rememberScreen = useCallback(() => {
    if (!enableHistory) return;
    clearTimeout(addressTimerRef.current);
    addressTimerRef.current = setTimeout(() => {
      const { activeRoot, stacks } = navStateRef.current;
      const search = globalSearchRef.current;
      saveNavigation({ activeRoot, stacks, history: historyStackRef.current, search });
      const address = addressOf(window.location.href, activeRoot, stacks[activeRoot][stacks[activeRoot].length - 1], search);
      if (address === window.location.href) return;
      try {
        window.history.replaceState(window.history.state, "", address);
      } catch {
        // Safari allows 100 changes in 30 s. The next change of screen writes the address again.
      }
    }, ADDRESS_DELAY_MS);
  }, [enableHistory]);
  useEffect(() => {
    rememberScreen();
    return () => clearTimeout(addressTimerRef.current);
  }, [navState, globalSearch, rememberScreen]);

  useEffect(() => {
    if (!enableHistory || typeof window === "undefined") return;

    const handlePopState = (event: PopStateEvent) => {
      const targetSeq = readHistorySeq(event.state);

      const mirror = historyStackRef.current;
      if (mirror.length === 0 || mirror[mirror.length - 1].seq <= targetSeq) {
        // The screen stays, but the browser has put the address of the other entry in its place.
        rememberScreen();
        return;
      }
      // The new screen writes its own address. Until then, the old one must not write the one it leaves.
      clearTimeout(addressTimerRef.current);

      const popped: HistoryRecord[] = [];
      while (mirror.length > 0 && mirror[mirror.length - 1].seq > targetSeq) {
        const entry = mirror.pop();
        if (entry) popped.push(entry);
      }
      if (popped.length === 0) return;

      const hasUAVisualTransition = Boolean(
        (event as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition
      );

      if (hasUAVisualTransition) {
        morphStore.clear();
      } else {
        const snapshot = navStateRef.current;
        const firstPopped = popped[0];
        if (firstPopped && firstPopped.kind === "detail") {
          const poppedStack = snapshot.stacks[firstPopped.root];
          const poppedEntry = poppedStack[poppedStack.length - 1];
          morphStore.setActiveByMorphId(poppedEntry?.morphId ?? null);
        } else {
          morphStore.clear();
        }
      }

      const applyPop = () => {
        setNavState((prev) => {
          let nextRoot = prev.activeRoot;
          const nextStacks = { ...prev.stacks };
          let restoredScroll = 0;

          for (const rec of popped) {
            if (rec.kind === "search") {
              const searchStack = nextStacks.search;
              if (searchStack.length > 1) {
                nextStacks.search = searchStack.slice(0, -1);
              }
              if (nextRoot === "search") {
                const returnRoot = rec.returnRoot ?? "home";
                nextRoot = returnRoot;
                const targetStack = nextStacks[returnRoot];
                restoredScroll = targetStack[targetStack.length - 1]?.scrollTop ?? 0;
              }
            } else {
              const targetStack = nextStacks[rec.root];
              if (targetStack.length > 1) {
                const trimmed = targetStack.slice(0, -1);
                nextStacks[rec.root] = trimmed;
                nextRoot = rec.root;
                restoredScroll = trimmed[trimmed.length - 1]?.scrollTop ?? 0;
              }
            }
          }

          return {
            activeRoot: nextRoot,
            stacks: nextStacks,
            pendingScrollTop: restoredScroll,
            version: prev.version + 1,
            skipTransition: hasUAVisualTransition,
            tabDirection: 0,
          };
        });
      };

      if (hasUAVisualTransition) {
        applyPop();
      } else if (isPhoneLayout()) {
        // React finishes a transition that starts inside a popstate event at once, without a view
        // transition. On phones, apply the pop one task later and tag it as a back move, so it animates.
        window.setTimeout(() => {
          startTransition(() => {
            addTransitionType(NAV_BACK);
            applyPop();
          });
        }, 0);
      } else {
        startTransition(applyPop);
      }
      notifyNavigate();
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [enableHistory, notifyNavigate, rememberScreen]);

  const navigate = useCallback(
    (tab: TabType) => {
      const currentScroll = readScrollTop();
      const prevSnapshot = navStateRef.current;
      morphStore.clear();

      if (isRootTab(tab) && prevSnapshot.activeRoot === tab) {
        if (prevSnapshot.stacks[tab].length > 1) {
          trimTrailingHistoryForRoot(tab, "detail");
        }
      } else if (prevSnapshot.activeRoot === "search" && tab !== "search") {
        trimTrailingHistoryForRoot("search");
      }

      const applyNavigate = (skipTransitionFlag: boolean) => {
        setNavState((prev) => {
          const targetRoot: StackRootKey = isRootTab(tab)
            ? tab
            : tab === "search"
              ? "search"
              : prev.activeRoot;

          if (isRootTab(tab) && prev.activeRoot === tab) {
            return {
              ...prev,
              stacks: {
                ...prev.stacks,
                [tab]: [createRootEntry(tab)],
              },
              pendingScrollTop: 0,
              version: prev.version + 1,
              skipTransition: skipTransitionFlag,
              tabDirection: 0,
            };
          }

          if (targetRoot !== prev.activeRoot) {
            const savedCurrentStack = withSavedScroll(
              prev.stacks[prev.activeRoot],
              currentScroll
            );
            const targetStack = prev.stacks[targetRoot];
            const targetTop = targetStack[targetStack.length - 1];
            return {
              ...prev,
              activeRoot: targetRoot,
              stacks: {
                ...prev.stacks,
                [prev.activeRoot]: savedCurrentStack,
              },
              pendingScrollTop: targetTop?.scrollTop ?? 0,
              version: prev.version + 1,
              skipTransition: skipTransitionFlag,
              tabDirection: tabDirectionBetween(prev.activeRoot, targetRoot),
            };
          }

          const updatedStack = withSavedScroll(prev.stacks[prev.activeRoot], currentScroll);
          return {
            ...prev,
            stacks: {
              ...prev.stacks,
              [prev.activeRoot]: [
                ...updatedStack,
                {
                  ...createRootEntry(prev.activeRoot),
                  tab,
                },
              ],
            },
            pendingScrollTop: 0,
            version: prev.version + 1,
            skipTransition: skipTransitionFlag,
            tabDirection: 0,
          };
        });
      };

      applyNavigate(true);
      notifyNavigate();
    },
    [notifyNavigate, readScrollTop, trimTrailingHistoryForRoot]
  );

  const pushDetail = useCallback(
    (
      entry: Omit<NavigationEntry, "scrollTop">,
      currentScroll: number,
      skipTransition = false
    ) => {
      const snapshot = navStateRef.current;
      const snapshotStack = snapshot.stacks[snapshot.activeRoot];
      const snapshotTop = snapshotStack[snapshotStack.length - 1];
      if (!isSameEntryView(snapshotTop, entry)) {
        pushBrowserHistory({ kind: "detail", root: snapshot.activeRoot });
        if (skipTransition) {
          morphStore.clear();
        } else if (entry.morphId) {
          const kind = parseMorphKind(entry.morphId);
          const entityId = parseMorphEntityId(entry.morphId);
          if (kind && entityId) {
            morphStore.ensureActiveSync(entry.morphId, kind, entityId);
          }
        } else {
          morphStore.clear();
        }
      }

      const applyDetail = () => {
        setNavState((prev) => {
          const currentStack = prev.stacks[prev.activeRoot];
          const top = currentStack[currentStack.length - 1];
          if (isSameEntryView(top, entry)) {
            return {
              ...prev,
              pendingScrollTop: 0,
              version: prev.version + 1,
              skipTransition,
              tabDirection: 0,
            };
          }
          const savedCurrentStack = withSavedScroll(currentStack, currentScroll);
          return {
            ...prev,
            stacks: {
              ...prev.stacks,
              [prev.activeRoot]: [...savedCurrentStack, { ...entry, scrollTop: 0 }],
            },
            pendingScrollTop: 0,
            version: prev.version + 1,
            skipTransition,
            tabDirection: 0,
          };
        });
      };

      if (skipTransition) {
        applyDetail();
      } else {
        startTransition(() => {
          if (isPhoneLayout()) addTransitionType(NAV_FORWARD);
          applyDetail();
        });
      }
    },
    [pushBrowserHistory]
  );

  const openPlaylist = useCallback(
    (
      id: string,
      sourceElement?: HTMLElement | null,
      navOptions?: { skipTransition?: boolean }
    ) => {
      const currentScroll = readScrollTop();
      pushDetail(
        {
          tab: "playlists",
          selectedPlaylistId: id,
          selectedAlbumId: null,
          selectedArtistId: null,
          selectedVibeId: null,
          sourceElement: sourceElement ?? null,
          morphId: extractMorphId(sourceElement),
        },
        currentScroll,
        Boolean(navOptions?.skipTransition)
      );
      notifyNavigate();
    },
    [notifyNavigate, pushDetail, readScrollTop]
  );

  const openAlbum = useCallback(
    (
      id: string,
      sourceElement?: HTMLElement | null,
      navOptions?: { skipTransition?: boolean }
    ) => {
      const currentScroll = readScrollTop();
      pushDetail(
        {
          tab: "album",
          selectedPlaylistId: null,
          selectedAlbumId: id,
          selectedArtistId: null,
          selectedVibeId: null,
          sourceElement: sourceElement ?? null,
          morphId: extractMorphId(sourceElement),
        },
        currentScroll,
        Boolean(navOptions?.skipTransition)
      );
      notifyNavigate();
    },
    [notifyNavigate, pushDetail, readScrollTop]
  );

  const openArtist = useCallback(
    (
      id: string,
      sourceElement?: HTMLElement | null,
      navOptions?: { skipTransition?: boolean }
    ) => {
      const currentScroll = readScrollTop();
      pushDetail(
        {
          tab: "artist",
          selectedPlaylistId: null,
          selectedAlbumId: null,
          selectedArtistId: id,
          selectedVibeId: null,
          sourceElement: sourceElement ?? null,
          morphId: extractMorphId(sourceElement),
        },
        currentScroll,
        Boolean(navOptions?.skipTransition)
      );
      notifyNavigate();
    },
    [notifyNavigate, pushDetail, readScrollTop]
  );

  const openVibe = useCallback(
    (id: string, sourceElement?: HTMLElement | null) => {
      const currentScroll = readScrollTop();
      pushDetail(
        {
          tab: "vibes",
          selectedPlaylistId: null,
          selectedAlbumId: null,
          selectedArtistId: null,
          selectedVibeId: id,
          sourceElement: sourceElement ?? null,
          morphId: extractMorphId(sourceElement),
        },
        currentScroll
      );
      notifyNavigate();
    },
    [notifyNavigate, pushDetail, readScrollTop]
  );

  const handleSearchChange = useCallback(
    (value: string) => {
      setGlobalSearch(value);
      const currentScroll = readScrollTop();
      const snapshot = navStateRef.current;
      morphStore.clear();

      if (snapshot.activeRoot !== "search") {
        pushBrowserHistory({
          kind: "search",
          root: "search",
          returnRoot: snapshot.activeRoot,
        });
      } else if (snapshot.stacks.search.length > 1) {
        trimTrailingHistoryForRoot("search", "detail");
      }

      setNavState((prev) => {
        if (prev.activeRoot === "search" && prev.stacks.search.length === 1) {
          return prev;
        }
        const savedCurrentStack =
          prev.activeRoot !== "search"
            ? withSavedScroll(prev.stacks[prev.activeRoot], currentScroll)
            : prev.stacks[prev.activeRoot];
        return {
          ...prev,
          activeRoot: "search",
          stacks: {
            ...prev.stacks,
            [prev.activeRoot]: savedCurrentStack,
            search: [createRootEntry("search")],
          },
          pendingScrollTop: 0,
          version: prev.version + 1,
          skipTransition: true,
          tabDirection: 0,
        };
      });
      notifyNavigate();
    },
    [notifyNavigate, pushBrowserHistory, readScrollTop, trimTrailingHistoryForRoot]
  );

  // handleClearSearch does not invoke onNavigate
  const handleClearSearch = useCallback(() => {
    setGlobalSearch("");
  }, []);

  const goBack = useCallback(() => {
    const snapshot = navStateRef.current;
    const snapshotStack = snapshot.stacks[snapshot.activeRoot];
    if (snapshotStack.length <= 1) {
      return;
    }

    const poppedEntry = snapshotStack[snapshotStack.length - 1];
    morphStore.setActiveByMorphId(poppedEntry?.morphId ?? null);

    if (enableHistory && typeof window !== "undefined") {
      const mirror = historyStackRef.current;
      const top = mirror[mirror.length - 1];
      if (top && top.kind === "detail" && top.root === snapshot.activeRoot) {
        try {
          window.history.back();
          return;
        } catch {
          // Fall through to in-memory pop if history.back() fails.
        }
      } else {
        const idx = [...mirror]
          .reverse()
          .findIndex((r) => r.kind === "detail" && r.root === snapshot.activeRoot);
        if (idx >= 0) {
          mirror.splice(mirror.length - 1 - idx, 1);
        }
      }
    }

    startTransition(() => {
      if (isPhoneLayout()) addTransitionType(NAV_BACK);
      setNavState((prev) => {
        const currentStack = prev.stacks[prev.activeRoot];
        if (currentStack.length <= 1) {
          return prev;
        }
        const nextStack = currentStack.slice(0, -1);
        const restored = nextStack[nextStack.length - 1];
        return {
          ...prev,
          stacks: {
            ...prev.stacks,
            [prev.activeRoot]: nextStack,
          },
          pendingScrollTop: restored?.scrollTop ?? 0,
          version: prev.version + 1,
          skipTransition: false,
          tabDirection: 0,
        };
      });
    });
    notifyNavigate();
  }, [enableHistory, notifyNavigate]);

  const handleBackFromPlaylist = goBack;
  const handleBackFromAlbum = goBack;
  const handleBackFromArtist = goBack;
  const handleBackFromVibe = goBack;

  const setSelectedPlaylistId = useCallback(
    (id: string | null) => {
      if (id === null) {
        goBack();
      } else {
        openPlaylist(id);
      }
    },
    [goBack, openPlaylist]
  );

  const currentStack = navState.stacks[navState.activeRoot];
  const currentEntry = currentStack[currentStack.length - 1];
  const highlightedTab: RootTabType | null =
    navState.activeRoot === "search" ? null : navState.activeRoot;

  useEffect(() => {
    const targetMorphId = currentEntry.morphId;
    if (morphStore.getSnapshot()?.morphId === targetMorphId) return;
    const timer = window.setTimeout(() => {
      morphStore.setActiveByMorphId(targetMorphId);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [currentEntry.morphId, navState.version]);

  return {
    activeTab: currentEntry.tab,
    highlightedTab,
    selectedPlaylistId: currentEntry.selectedPlaylistId,
    selectedAlbumId: currentEntry.selectedAlbumId,
    selectedArtistId: currentEntry.selectedArtistId,
    selectedVibeId: currentEntry.selectedVibeId,
    currentSourceElement: currentEntry.sourceElement,
    currentMorphId: currentEntry.morphId,
    pendingScrollTop: navState.pendingScrollTop,
    navVersion: navState.version,
    canGoBack: currentStack.length > 1,
    activeStackLength: currentStack.length,
    skipTransition: navState.skipTransition,
    tabDirection: navState.tabDirection,
    globalSearch,
    navigate,
    openPlaylist,
    openAlbum,
    openArtist,
    openVibe,
    goBack,
    handleSearchChange,
    handleClearSearch,
    handleBackFromPlaylist,
    handleBackFromAlbum,
    handleBackFromArtist,
    handleBackFromVibe,
    setSelectedPlaylistId,
  };
}
