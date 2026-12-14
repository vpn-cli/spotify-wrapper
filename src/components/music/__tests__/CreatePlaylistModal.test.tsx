import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { CreatePlaylistModal } from "../PlaylistModals";

let mockPending = false;
const mockCreateMutate = vi.fn();
const mockUpdateMutate = vi.fn();

vi.mock("@/hooks/useSpotify", () => ({
  usePlaylists: () => ({ data: [], isLoading: false }),
}));

vi.mock("@/hooks/usePlaylistMutations", () => ({
  usePlaylistMutations: () => ({
    create: {
      mutate: mockCreateMutate,
      get isPending() {
        return mockPending;
      },
    },
    update: {
      mutate: mockUpdateMutate,
      get isPending() {
        return mockPending;
      },
    },
    addItems: { mutate: vi.fn(), isPending: false },
    removePlaylist: { mutate: vi.fn(), isPending: false, isError: false, error: null },
  }),
}));

describe("CreatePlaylistModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPending = false;
  });

  it("shows fresh state for each edited playlist and blocks dismissal while saving", async () => {
    const onClose = vi.fn();
    const pl1 = { id: "pl-1", name: "First Mix", description: "Desc 1", public: true };
    const pl2 = { id: "pl-2", name: "Second Mix", description: "Desc 2", public: false };

    const { rerender } = render(
      <CreatePlaylistModal isOpen={true} playlistToEdit={pl1} onClose={onClose} />
    );

    expect(screen.getByRole("heading", { name: "EDIT PLAYLIST" })).toBeTruthy();
    expect((screen.getByDisplayValue("First Mix") as HTMLInputElement).value).toBe("First Mix");

    // Close and reopen with pl2
    rerender(<CreatePlaylistModal isOpen={false} playlistToEdit={null} onClose={onClose} />);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    rerender(<CreatePlaylistModal isOpen={true} playlistToEdit={pl2} onClose={onClose} />);
    expect((screen.getByDisplayValue("Second Mix") as HTMLInputElement).value).toBe("Second Mix");

    // Pending save prevents Escape dismissal
    mockPending = true;
    rerender(<CreatePlaylistModal isOpen={true} playlistToEdit={pl2} onClose={onClose} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });
});
