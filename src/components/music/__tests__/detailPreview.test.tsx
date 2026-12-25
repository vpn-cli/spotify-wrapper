import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const answers = vi.hoisted(() => ({
  playlist: { data: undefined as unknown, isLoading: true },
  album: { data: undefined as unknown, isLoading: true },
}));
vi.mock("@/hooks/usePlaylist", () => ({
  usePlaylist: () => answers.playlist,
  usePlaylistItems: () => ({ data: undefined, isLoading: true }),
}));
vi.mock("@/hooks/useAlbum", () => ({
  useAlbum: () => answers.album,
  useAlbumTracks: () => ({ data: undefined, isLoading: true }),
  useAlbumSavedStatus: () => ({ data: false }),
  useAlbumMutations: () => ({ toggleSaveAlbum: { mutateAsync: vi.fn() } }),
}));
vi.mock("@/hooks/useIsBelowBreakpoint", () => ({ useIsBelowBreakpoint: () => false }));

import { AlbumDetail } from "../AlbumDetail";
import { rememberPreview } from "../detailPreview";
import { PlaylistDetail } from "../PlaylistDetail";

const openPlaylist = (id: string) => {
  const client = new QueryClient();
  client.setQueryData(["spotify", "playlists"], [{ id: "pl", name: "Rainy Tokyo", uri: "spotify:playlist:pl", images: [] }]);
  return render(
    <QueryClientProvider client={client}>
      <PlaylistDetail playlistId={id} onBack={vi.fn()} onPlayPlaylist={vi.fn()} onPlayTrack={vi.fn()} />
    </QueryClientProvider>
  );
};
const openAlbum = (id: string) =>
  render(<AlbumDetail albumId={id} onBack={vi.fn()} onPlayAlbum={vi.fn()} onPlayTrack={vi.fn()} />);

describe("a detail page shows what the card knows, before Spotify answers", () => {
  it("draws the name of the playlist at once, with places for the songs", () => {
    openPlaylist("pl");
    expect(screen.getByRole("heading", { name: "Rainy Tokyo" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Loading songs");
  });

  it("still says that it loads when it knows nothing", () => {
    openPlaylist("other");
    expect(screen.getByText("Loading playlist…")).toBeTruthy();
  });

  it("draws the name of the album at once", () => {
    rememberPreview("album", { id: "al", name: "OK Computer", artists: [{ name: "Radiohead" }] });
    openAlbum("al");
    expect(screen.getByRole("heading", { name: "OK Computer" })).toBeTruthy();
  });

  it("does not keep the preview when Spotify has no such album", () => {
    rememberPreview("album", { id: "gone", name: "Gone" });
    answers.album = { data: undefined, isLoading: false };
    openAlbum("gone");
    expect(screen.getByText("ALBUM NOT FOUND")).toBeTruthy();
  });
});
