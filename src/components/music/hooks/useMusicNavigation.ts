"use client";

import {
  useState,
  useCallback,
  useRef,
  useEffect,
  useLayoutEffect,
  startTransition,
  type RefObject,
} from "react";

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

export interface NavigationEntry {
  tab: TabType;
  selectedPlaylistId: string | null;
  selectedAlbumId: string | null;
  selectedArtistId: string | null;
  selectedVibeId: string | null;
  sourceElement: HTMLElement | null;
  scrollTop: number;
}

interface NavState {
  activeRoot: StackRootKey;
  stacks: Record<StackRootKey, NavigationEntry[]>;
  pendingScrollTop: number;
  version: number;
}

function createRootEntry(tab: StackRootKey): NavigationEntry {
  return {
    tab,
    selectedPlaylistId: null,
    selectedAlbumId: null,
    selectedArtistId: null,
    selectedVibeId: null,
    sourceElement: null,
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
  };
}

function withSavedScroll(stack: NavigationEntry[], scrollTop: number): NavigationEntry[] {
  if (stack.length === 0) return stack;
  const next = stack.slice();
  const top = next[next.length - 1];
  next[next.length - 1] = { ...top, scrollTop };
  return next;
}

export interface UseMusicNavigationOptions {
  onNavigate?: () => void;
  scrollContainerRef?: RefObject<HTMLElement | null>;
}

export function useMusicNavigation(options?: UseMusicNavigationOptions) {
  const [navState, setNavState] = useState<NavState>(createInitialNavState);
  const [globalSearch, setGlobalSearch] = useState("");

  const onNavigateRef = useRef(options?.onNavigate);
  useEffect(() => {
    onNavigateRef.current = options?.onNavigate;
  });

  const scrollContainerRef = options?.scrollContainerRef;
  const scrollContainerRefStable = useRef(scrollContainerRef);
  scrollContainerRefStable.current = scrollContainerRef;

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

  const navigate = useCallback(
    (tab: TabType) => {
      const currentScroll = readScrollTop();
      startTransition(() => {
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
            };
          }

          // Fallback for non-root tabs navigated directly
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
          };
        });
      });
      notifyNavigate();
    },
    [notifyNavigate, readScrollTop]
  );

  const pushDetail = useCallback(
    (
      entry: Omit<NavigationEntry, "scrollTop">,
      currentScroll: number
    ) => {
      startTransition(() => {
        setNavState((prev) => {
          const currentStack = prev.stacks[prev.activeRoot];
          const top = currentStack[currentStack.length - 1];
          if (
            top &&
            top.tab === entry.tab &&
            top.selectedPlaylistId === entry.selectedPlaylistId &&
            top.selectedAlbumId === entry.selectedAlbumId &&
            top.selectedArtistId === entry.selectedArtistId &&
            top.selectedVibeId === entry.selectedVibeId
          ) {
            return {
              ...prev,
              pendingScrollTop: 0,
              version: prev.version + 1,
            };
          }
          const savedCurrentStack = withSavedScroll(currentStack, currentScroll);
          return {
            ...prev,
            stacks: {
              ...prev.stacks,
              [prev.activeRoot]: [
                ...savedCurrentStack,
                { ...entry, scrollTop: 0 },
              ],
            },
            pendingScrollTop: 0,
            version: prev.version + 1,
          };
        });
      });
    },
    []
  );

  const openPlaylist = useCallback(
    (id: string, sourceElement?: HTMLElement | null) => {
      const currentScroll = readScrollTop();
      pushDetail(
        {
          tab: "playlists",
          selectedPlaylistId: id,
          selectedAlbumId: null,
          selectedArtistId: null,
          selectedVibeId: null,
          sourceElement: sourceElement ?? null,
        },
        currentScroll
      );
      notifyNavigate();
    },
    [notifyNavigate, pushDetail, readScrollTop]
  );

  const openAlbum = useCallback(
    (id: string, sourceElement?: HTMLElement | null) => {
      const currentScroll = readScrollTop();
      pushDetail(
        {
          tab: "album",
          selectedPlaylistId: null,
          selectedAlbumId: id,
          selectedArtistId: null,
          selectedVibeId: null,
          sourceElement: sourceElement ?? null,
        },
        currentScroll
      );
      notifyNavigate();
    },
    [notifyNavigate, pushDetail, readScrollTop]
  );

  const openArtist = useCallback(
    (id: string, sourceElement?: HTMLElement | null) => {
      const currentScroll = readScrollTop();
      pushDetail(
        {
          tab: "artist",
          selectedPlaylistId: null,
          selectedAlbumId: null,
          selectedArtistId: id,
          selectedVibeId: null,
          sourceElement: sourceElement ?? null,
        },
        currentScroll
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
      startTransition(() => {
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
          };
        });
      });
      notifyNavigate();
    },
    [notifyNavigate, readScrollTop]
  );

  // handleClearSearch does not invoke onNavigate
  const handleClearSearch = useCallback(() => {
    setGlobalSearch("");
  }, []);

  const goBack = useCallback(() => {
    startTransition(() => {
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
        };
      });
    });
    notifyNavigate();
  }, [notifyNavigate]);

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

  return {
    activeTab: currentEntry.tab,
    highlightedTab,
    selectedPlaylistId: currentEntry.selectedPlaylistId,
    selectedAlbumId: currentEntry.selectedAlbumId,
    selectedArtistId: currentEntry.selectedArtistId,
    selectedVibeId: currentEntry.selectedVibeId,
    currentSourceElement: currentEntry.sourceElement,
    canGoBack: currentStack.length > 1,
    activeStackLength: currentStack.length,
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
