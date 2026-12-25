import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SearchResults } from "../SearchResults";

const searchMock = vi.fn();

vi.mock("@/lib/spotify/search", () => ({
  searchSpotify: (...args: unknown[]) => searchMock(...args),
}));

vi.mock("@/hooks/useSpotify", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/useSpotify")>();
  return {
    ...actual,
    useSpotifySession: () => ({ isSuccess: true, data: { accessToken: "token" } }),
    usePlaylists: () => ({ data: [] }),
  };
});

const radiohead = { id: "artist-1", name: "Radiohead", images: [] };

function page(artists: unknown[]) {
  return {
    tracks: { items: [], next: null },
    artists: { items: artists, next: null },
    albums: { items: [], next: null },
    playlists: { items: [], next: null },
  };
}

const noop = () => {};

function renderResults(client: QueryClient, query: string, isPending = false) {
  return (
    <QueryClientProvider client={client}>
      <SearchResults
        query={query}
        isPending={isPending}
        onPlayTrack={noop}
        onClickPlaylist={noop}
        onClickAlbum={noop}
        onClickArtist={noop}
        onAddMemory={noop}
      />
    </QueryClientProvider>
  );
}

describe("SearchResults between searches (8c.4 task 1, F1)", () => {
  let client: QueryClient;

  beforeEach(() => {
    searchMock.mockReset();
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  it("names each group of results with a second-level heading, as the other pages do", async () => {
    searchMock.mockResolvedValueOnce(page([radiohead]));
    render(renderResults(client, "radiohead"));
    expect(await screen.findByRole("heading", { level: 2, name: "Artists" })).toBeTruthy();
  });

  it("keeps the old results mounted while the next search loads, and marks the list busy", async () => {
    searchMock.mockResolvedValueOnce(page([radiohead]));
    const { rerender } = render(renderResults(client, "ok computer"));
    const oldCard = await screen.findByRole("button", { name: "Open artist Radiohead" });

    let resolveNext!: (value: unknown) => void;
    searchMock.mockReturnValueOnce(new Promise((res) => { resolveNext = res; }));
    rerender(renderResults(client, "radiohead"));

    // No loading view replaces the list: the same button stays in the DOM, so a tap on it is not lost.
    expect(screen.queryByText(/Searching music world/)).toBeNull();
    expect(screen.getByRole("button", { name: "Open artist Radiohead" })).toBe(oldCard);
    expect(screen.getByTestId("search-results").getAttribute("aria-busy")).toBe("true");

    resolveNext(page([radiohead]));
    await waitFor(() =>
      expect(screen.getByTestId("search-results").getAttribute("aria-busy")).toBe("false")
    );
  });

  it("marks the list busy while the typed text waits for the debounce", async () => {
    searchMock.mockResolvedValueOnce(page([radiohead]));
    render(renderResults(client, "ok computer", true));
    await screen.findByRole("button", { name: "Open artist Radiohead" });
    expect(screen.getByTestId("search-results").getAttribute("aria-busy")).toBe("true");
  });
});

describe("Search song rows have both row icons on phones (PR-12: one row style for every song list)", () => {
  const karma = { id: "t1", name: "Karma Police", uri: "spotify:track:t1", artists: [{ name: "Radiohead" }], album: { images: [] } };
  const withTrack = { ...page([]), tracks: { items: [karma], next: null } };

  function renderWithActions(client: QueryClient, onAddToPlaylist = vi.fn()) {
    return render(
      <QueryClientProvider client={client}>
        <SearchResults
          query="karma"
          onPlayTrack={noop}
          onAddToQueue={noop}
          onAddToPlaylist={onAddToPlaylist}
          onClickPlaylist={noop}
          onClickAlbum={noop}
          onClickArtist={noop}
          onAddMemory={noop}
        />
      </QueryClientProvider>
    );
  }

  beforeEach(() => {
    searchMock.mockReset();
  });

  it("phone: Add to queue and Add to playlist, and + opens Add to playlist for that song", async () => {
    searchMock.mockResolvedValueOnce(withTrack);
    const onAddToPlaylist = vi.fn();
    renderWithActions(new QueryClient({ defaultOptions: { queries: { retry: false } } }), onAddToPlaylist);
    await screen.findByText("Karma Police");
    expect(screen.getByRole("button", { name: "Add to queue" })).toBeTruthy();
    screen.getByRole("button", { name: "Add to playlist" }).click();
    expect(onAddToPlaylist).toHaveBeenCalledWith("spotify:track:t1");
  });

  it("desktop: the search row does not change (rule 3)", async () => {
    const original = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === "(min-width: 1024px)" || query === "(min-width: 640px)",
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    try {
      searchMock.mockResolvedValueOnce(withTrack);
      renderWithActions(new QueryClient({ defaultOptions: { queries: { retry: false } } }));
      await screen.findByText("Karma Police");
      expect(screen.queryByRole("button", { name: "Add Karma Police to playlist" })).toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });
});
