import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MobileBottomNav } from "../MobileBottomNav";
import { MobileMiniPlayer } from "../../now-playing/MobileMiniPlayer";
import { useMobileBottomOffset } from "@/hooks/useMobileBottomBarHeight";
import { NowPlayingPanel } from "../../now-playing/NowPlayingPanel";
import { SegmentedControl } from "../../SegmentedControl";
import { AlbumHeader } from "../../AlbumHeader";
import { AlbumCard } from "../../AlbumCard";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";

vi.mock("@/hooks/useSpotify", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/useSpotify")>();
  return {
    ...actual,
    usePlaylists: () => ({
      data: [{ id: "pl-1", name: "Roadtrip Jams", images: [], tracks: { total: 12 } }],
    }),
  };
});

describe("Mobile Navigation & Mini Player", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    useSpotifyPlayerStore.setState({
      currentTrack: {
        id: "track-1",
        uri: "spotify:track:track-1",
        name: "Pink Pony Club",
        artists: [{ id: "a1", name: "Chappell Roan" }],
        album: { id: "alb1", name: "Midwest Princess", images: [] },
        duration_ms: 258000,
      },
      isPaused: true,
      duration: 258000,
      accountTier: "premium",
    });
  });

  it("does not leave the focus on a tapped tab, and takes it from the search field (PR-45)", () => {
    render(
      <QueryClientProvider client={queryClient}>
        <input aria-label="Search" />
        <MobileBottomNav activeTab="home" onNavigate={vi.fn()} onOpenPlaylist={vi.fn()} onCreatePlaylist={vi.fn()} />
      </QueryClientProvider>
    );
    screen.getByLabelText("Search").focus();
    // false: the default action (the button takes the focus) is off.
    expect(fireEvent.mouseDown(screen.getByRole("button", { name: /Playlists/i }))).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });

  it("renders primary mobile tabs and opens More drawer for Vibes, Library, Frequencies, and playlists", async () => {
    const onNavigate = vi.fn();
    const onOpenPlaylist = vi.fn();
    const onCreatePlaylist = vi.fn();

    render(
      <QueryClientProvider client={queryClient}>
        <MobileBottomNav
          activeTab="home"
          onNavigate={onNavigate}
          onOpenPlaylist={onOpenPlaylist}
          onCreatePlaylist={onCreatePlaylist}
        />
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Playlists/i }));
    expect(onNavigate).toHaveBeenCalledWith("playlists");

    const moreBtn = screen.getByRole("button", { name: /More/i });
    moreBtn.focus();
    fireEvent.click(moreBtn);
    expect(screen.getByRole("dialog", { name: /Explore & Library/i })).toBeDefined();
    expect(screen.getByText("Roadtrip Jams")).toBeDefined();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /Explore & Library/i })).toBeNull();
      expect(document.activeElement).toBe(moreBtn);
    });

    fireEvent.click(moreBtn);
    fireEvent.click(screen.getByRole("button", { name: /Vibes/i }));
    expect(onNavigate).toHaveBeenCalledWith("vibes");
  });

  it("recovers unhandled primary-tab pointer taps if click is retargeted or dropped during ViewTransition", async () => {
    const onNavigate = vi.fn();
    render(
      <QueryClientProvider client={queryClient}>
        <MobileBottomNav
          activeTab="home"
          onNavigate={onNavigate}
          onOpenPlaylist={vi.fn()}
          onCreatePlaylist={vi.fn()}
        />
      </QueryClientProvider>
    );

    const mixBtn = screen.getByRole("button", { name: /Mix/i });
    vi.spyOn(mixBtn, "getBoundingClientRect").mockReturnValue({
      left: 100,
      right: 180,
      top: 700,
      bottom: 760,
      width: 80,
      height: 60,
      x: 100,
      y: 700,
      toJSON: () => ({}),
    });

    // Normal pointerdown -> click calls onNavigate exactly once
    mixBtn.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    fireEvent.click(mixBtn);
    await new Promise((r) => setTimeout(r, 50));
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenLastCalledWith("mix");

    // Dropped/retargeted click (pointerdown on tab, pointerup inside bounds, click on document) still recovers
    const memoriesBtn = screen.getByRole("button", { name: /Memories/i });
    vi.spyOn(memoriesBtn, "getBoundingClientRect").mockReturnValue({
      left: 180,
      right: 260,
      top: 700,
      bottom: 760,
      width: 80,
      height: 60,
      x: 180,
      y: 700,
      toJSON: () => ({}),
    });
    memoriesBtn.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    document.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 200, clientY: 730 }));
    await waitFor(() => {
      expect(onNavigate).toHaveBeenCalledTimes(2);
      expect(onNavigate).toHaveBeenLastCalledWith("memories");
    });
  });

  it("causes exactly one navigation for a normal tap, a tap during transition (even with late click), and a tap on the active tab", async () => {
    const onNavigate = vi.fn();
    render(
      <QueryClientProvider client={queryClient}>
        <MobileBottomNav
          activeTab="playlists"
          onNavigate={onNavigate}
          onOpenPlaylist={vi.fn()}
          onCreatePlaylist={vi.fn()}
        />
      </QueryClientProvider>
    );

    const mockRect = (el: HTMLElement, left: number) =>
      vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
        left,
        right: left + 80,
        top: 700,
        bottom: 760,
        width: 80,
        height: 60,
        x: left,
        y: 700,
        toJSON: () => ({}),
      });

    // 1. Normal tap: pointerdown -> pointerup -> immediate click => exactly 1 navigation
    const mixBtn = screen.getByRole("button", { name: /Mix/i });
    mockRect(mixBtn, 160);
    mixBtn.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    document.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 190, clientY: 730 }));
    fireEvent.click(mixBtn);
    await new Promise((r) => setTimeout(r, 80));
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenLastCalledWith("mix");

    // 2. Tap during a running transition (recovered by pointerup timer, followed by delayed click) => exactly 1 navigation
    const memoriesBtn = screen.getByRole("button", { name: /Memories/i });
    mockRect(memoriesBtn, 240);
    memoriesBtn.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    document.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 270, clientY: 730 }));
    await waitFor(() => {
      expect(onNavigate).toHaveBeenCalledTimes(2);
      expect(onNavigate).toHaveBeenLastCalledWith("memories");
    });
    // Delayed synthetic click arriving after recovery must not double-navigate
    fireEvent.click(memoriesBtn);
    await new Promise((r) => setTimeout(r, 40));
    expect(onNavigate).toHaveBeenCalledTimes(2);

    // 3. Tap on the already-active tab ("Playlists") => exactly 1 navigation (no double-reset)
    const playlistsBtn = screen.getByRole("button", { name: /Playlists/i });
    mockRect(playlistsBtn, 80);
    playlistsBtn.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    document.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 110, clientY: 730 }));
    fireEvent.click(playlistsBtn);
    await new Promise((r) => setTimeout(r, 80));
    expect(onNavigate).toHaveBeenCalledTimes(3);
    expect(onNavigate).toHaveBeenLastCalledWith("playlists");
  });

  it("recovers dropped taps without duplicate calls for SegmentedControl, Back buttons, and detail cards", async () => {
    const onSegmentChange = vi.fn();
    const onBack = vi.fn();
    const onOpenAlbum = vi.fn();

    render(
      <QueryClientProvider client={queryClient}>
        <SegmentedControl value="short_term" onChange={onSegmentChange} />
        <AlbumHeader album={{ id: "alb-1", name: "OK Computer", artists: [{ name: "Radiohead" }], images: [] }} onBack={onBack} />
        <AlbumCard album={{ id: "alb-2", name: "Kid A", artists: [{ name: "Radiohead" }], images: [] }} onClick={onOpenAlbum} />
      </QueryClientProvider>
    );

    const mockRect = (el: HTMLElement) =>
      vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
        left: 20, right: 140, top: 100, bottom: 148,
        width: 120, height: 48, x: 20, y: 100, toJSON: () => ({}),
      });

    // 1. SegmentedControl: dropped click recovered once + delayed click suppressed
    const sixMonthsBtn = screen.getByRole("radio", { name: "6 months" });
    mockRect(sixMonthsBtn);
    sixMonthsBtn.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    document.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 60, clientY: 120 }));
    await waitFor(() => expect(onSegmentChange).toHaveBeenCalledTimes(1));
    expect(onSegmentChange).toHaveBeenLastCalledWith("medium_term");
    fireEvent.click(sixMonthsBtn);
    await new Promise((r) => setTimeout(r, 40));
    expect(onSegmentChange).toHaveBeenCalledTimes(1);

    // 2. Back button: dropped click recovered once + delayed click suppressed
    const backBtn = screen.getByRole("button", { name: "Go back" });
    mockRect(backBtn);
    backBtn.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    document.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 40, clientY: 120 }));
    await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1));
    fireEvent.click(backBtn);
    await new Promise((r) => setTimeout(r, 40));
    expect(onBack).toHaveBeenCalledTimes(1);

    // 3. Detail card: dropped click recovered once + delayed click suppressed
    const albumBtn = screen.getByRole("button", { name: "Open album Kid A" });
    mockRect(albumBtn);
    albumBtn.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    document.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 80, clientY: 120 }));
    await waitFor(() => expect(onOpenAlbum).toHaveBeenCalledTimes(1));
    expect(onOpenAlbum.mock.calls[0][0]).toBe("alb-2");
    fireEvent.click(albumBtn);
    await new Promise((r) => setTimeout(r, 40));
    expect(onOpenAlbum).toHaveBeenCalledTimes(1);
  });

  it("expands mobile player from MobileMiniPlayer and triggers togglePlay", () => {
    const onOpen = vi.fn();
    const togglePlay = vi.fn().mockResolvedValue(undefined);
    const toggleSaveTrack = vi.fn().mockResolvedValue(undefined);

    render(
      <MobileMiniPlayer
        onOpen={onOpen}
        togglePlay={togglePlay}
        isSaved={false}
        toggleSaveTrack={toggleSaveTrack}
        getPositionMs={() => 64500}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Pink Pony Club.*open Now Playing/i }));
    expect(onOpen).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(togglePlay).toHaveBeenCalledTimes(1);
  });

  it("renders Minimize button on NowPlayingPanel when isMobileOpen is true", () => {
    const onMobileClose = vi.fn();

    render(
      <QueryClientProvider client={queryClient}>
        <NowPlayingPanel
          showLyrics={false}
          onToggleLyrics={() => {}}
          isSaved={false}
          toggleSaveTrack={async () => {}}
          getPositionMs={() => 0}
          onSeek={() => {}}
          onDragSeek={() => {}}
          token="mock-token"
          togglePlay={async () => {}}
          prevTrack={() => {}}
          nextTrack={() => {}}
          toggleShuffle={async () => {}}
          toggleRepeat={async () => {}}
          onExpandQueue={() => {}}
          playQueueItem={async () => {}}
          playTrack={async () => {}}
          playContextTrack={async () => {}}
          handleAddToQueue={async () => {}}
          isMobileOpen={true}
          onMobileClose={onMobileClose}
        />
      </QueryClientProvider>
    );

    const minimizeBtn = screen.getByRole("button", { name: "Minimize Now Playing" });
    fireEvent.click(minimizeBtn);
    expect(onMobileClose).toHaveBeenCalledTimes(1);
  });

  it("updates --mobile-bottom-offset from MobileBottomNav and MobileMiniPlayer heights", () => {
    const proto = HTMLElement.prototype;
    const origGetBoundingClientRect = proto.getBoundingClientRect;
    proto.getBoundingClientRect = function () {
      if (this.getAttribute("aria-label") === "Mobile Navigation") {
        return { height: 62 } as DOMRect;
      }
      if (this.getAttribute("data-testid") === "mobile-mini-player") {
        return { height: 74 } as DOMRect;
      }
      return origGetBoundingClientRect.call(this);
    };

    function OffsetProbe() {
      const offset = useMobileBottomOffset();
      return <div data-testid="offset-probe" style={{ "--mobile-bottom-offset": offset } as React.CSSProperties} />;
    }

    try {
      const { rerender } = render(
        <QueryClientProvider client={queryClient}>
          <OffsetProbe />
          <MobileMiniPlayer
            onOpen={vi.fn()}
            togglePlay={vi.fn().mockResolvedValue(undefined)}
            isSaved={false}
            toggleSaveTrack={vi.fn().mockResolvedValue(undefined)}
            getPositionMs={() => 0}
          />
          <MobileBottomNav
            activeTab="home"
            onNavigate={vi.fn()}
            onOpenPlaylist={vi.fn()}
            onCreatePlaylist={vi.fn()}
          />
        </QueryClientProvider>
      );

      expect(screen.getByTestId("offset-probe").style.getPropertyValue("--mobile-bottom-offset")).toBe("136px");

      rerender(
        <QueryClientProvider client={queryClient}>
          <OffsetProbe />
          <MobileBottomNav
            activeTab="home"
            onNavigate={vi.fn()}
            onOpenPlaylist={vi.fn()}
            onCreatePlaylist={vi.fn()}
          />
        </QueryClientProvider>
      );

      expect(screen.getByTestId("offset-probe").style.getPropertyValue("--mobile-bottom-offset")).toBe("62px");
    } finally {
      proto.getBoundingClientRect = origGetBoundingClientRect;
    }
  });

  it("leaves the lift animation of the More tiles and playlist rows to .mw-card", () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MobileBottomNav
          activeTab="vibes"
          onNavigate={vi.fn()}
          onOpenPlaylist={vi.fn()}
          onCreatePlaylist={vi.fn()}
        />
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /More/i }));
    const sheet = screen.getByRole("dialog", { name: /Explore & Library/i });
    const cards = Array.from(sheet.querySelectorAll<HTMLElement>(".mw-card"));
    // 4 tiles, the "New Playlist" row and 1 playlist row.
    expect(cards).toHaveLength(6);
    for (const card of cards) {
      // A Tailwind transition utility replaces the .mw-card transition list. With a color-only list
      // the lift and the press are not animated: the tile jumps.
      const transitionUtilities = card.className.split(/\s+/).filter((name) => /^transition(-|$)/.test(name));
      expect(transitionUtilities).toEqual([]);
    }
  });
});
