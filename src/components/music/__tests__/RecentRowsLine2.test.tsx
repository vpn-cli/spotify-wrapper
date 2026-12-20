import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";

const karma = {
  id: "t1",
  name: "Karma Police",
  uri: "spotify:track:t1",
  duration_ms: 261_000,
  artists: [{ name: "Radiohead" }],
  album: { images: [] },
};

vi.mock("@/hooks/useSpotify", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/useSpotify")>();
  return {
    ...actual,
    useRecentlyPlayed: () => ({
      data: [{ track: karma, played_at: "2026-12-19T09:00:00.000Z" }],
      isLoading: false,
      isError: false,
      error: null,
    }),
  };
});

import { TrackRow } from "../TrackRow";
import { RecentTab } from "../tabs/RecentTab";

describe("Recently played rows on phones: line 2 is \"Artist · 4:21 · 3h ago\" (PR-12), on every page", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 19, 12)));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("TrackRow: a song with a play time shows the artist, the length and the time", () => {
    render(<TrackRow track={{ ...karma, _playedAt: "2026-12-19T09:00:00.000Z" }} onPlay={vi.fn()} />);
    expect(screen.getByTestId("row-subtitle").textContent).toBe("Radiohead · 4:21 · 3h ago");
  });

  it("TrackRow: other songs keep the artist only", () => {
    render(<TrackRow track={karma} onPlay={vi.fn()} />);
    expect(screen.getByTestId("row-subtitle").textContent).toBe("Radiohead");
  });

  it("the Recent Plays page passes each play time to its rows", () => {
    render(<RecentTab playTrack={vi.fn()} onAddToQueue={vi.fn()} onAddToPlaylist={vi.fn()} onAddMemory={vi.fn()} />);
    expect(screen.getByTestId("row-subtitle").textContent).toBe("Radiohead · 4:21 · 3h ago");
  });
});

describe("Recent Plays page title", () => {
  // Liked Songs has a page title; Recent had a small uppercase label. Phones now get the same title.
  // Desktop keeps its label (rule 3): each sits in a block that CSS shows at one width only.
  it("phones get a page heading like Liked Songs; desktop keeps the old label", () => {
    render(<RecentTab playTrack={vi.fn()} onAddToQueue={vi.fn()} onAddToPlaylist={vi.fn()} onAddMemory={vi.fn()} />);
    const heading = screen.getByRole("heading", { level: 2, name: "Recently Played" });
    expect(heading.closest("header")?.className).toMatch(/(^|\s)lg:hidden(\s|$)/);
    const label = screen.getByText("RECENTLY PLAYED");
    expect(label.parentElement?.className).toMatch(/(^|\s)hidden lg:flex(\s|$)/);
  });
});
