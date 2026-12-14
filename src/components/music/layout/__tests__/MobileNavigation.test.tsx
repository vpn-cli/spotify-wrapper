import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MobileBottomNav } from "../MobileBottomNav";
import { MobileMiniPlayer } from "../../now-playing/MobileMiniPlayer";
import { NowPlayingPanel } from "../../now-playing/NowPlayingPanel";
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

    fireEvent.click(screen.getByRole("button", { name: /Open Now Playing for Pink Pony Club/i }));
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

    try {
      const { rerender } = render(
        <QueryClientProvider client={queryClient}>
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

      expect(document.documentElement.style.getPropertyValue("--mobile-bottom-offset")).toBe("136px");

      rerender(
        <QueryClientProvider client={queryClient}>
          <MobileBottomNav
            activeTab="home"
            onNavigate={vi.fn()}
            onOpenPlaylist={vi.fn()}
            onCreatePlaylist={vi.fn()}
          />
        </QueryClientProvider>
      );

      expect(document.documentElement.style.getPropertyValue("--mobile-bottom-offset")).toBe("62px");
    } finally {
      proto.getBoundingClientRect = origGetBoundingClientRect;
    }
  });
});
