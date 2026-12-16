import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { AddToPlaylistModal } from "../PlaylistModals";

vi.mock("@/hooks/useSpotify", () => ({
  usePlaylists: () => ({
    data: [{ id: "pl-1", name: "Roadtrip Jams", images: [] }],
    isLoading: false,
  }),
  useSpotifySession: () => ({
    isSuccess: true,
    data: { accessToken: "mock-token" },
  }),
  useSpotifyMutations: () => ({
    toggleSave: { mutateAsync: vi.fn(), isPending: false },
  }),
}));

vi.mock("@/hooks/useLikedTracks", () => ({
  useLikedTracks: () => ({
    data: { tracks: [] },
    isLoading: false,
  }),
}));

vi.mock("@/hooks/usePlaylistMutations", () => ({
  usePlaylistMutations: () => ({
    create: { mutate: vi.fn(), isPending: false },
    update: { mutate: vi.fn(), isPending: false },
    addItems: { mutate: vi.fn(), isPending: false },
    removeItems: { mutate: vi.fn(), isPending: false },
    removePlaylist: { mutate: vi.fn(), isPending: false, isError: false, error: null },
  }),
}));

describe("AddToPlaylistModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("switches to CreatePlaylistForm inside the same sheet, moves focus to Name, and returns focus on Cancel", async () => {
    const onClose = vi.fn();

    render(<AddToPlaylistModal trackUri="spotify:track:t1" onClose={onClose} />);

    expect(screen.getByRole("heading", { name: "ADD TO PLAYLIST" })).toBeTruthy();

    const createNewBtn = screen.getByRole("button", { name: /Create New Playlist/i });
    fireEvent.click(createNewBtn);

    expect(screen.getByRole("heading", { name: "CREATE PLAYLIST" })).toBeTruthy();

    const nameInput = screen.getByLabelText("Name");
    await waitFor(() => {
      expect(document.activeElement).toBe(nameInput);
    });

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByRole("heading", { name: "ADD TO PLAYLIST" })).toBeTruthy();
    const returnedBtn = screen.getByRole("button", { name: /Create New Playlist/i });
    await waitFor(() => {
      expect(document.activeElement).toBe(returnedBtn);
    });
  });
});
