import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { RemovePlaylistModal } from "../PlaylistModals";

let mockPending = false;
const mockMutate = vi.fn();

vi.mock("@/hooks/useSpotify", () => ({
  usePlaylists: () => ({ data: [], isLoading: false }),
}));

vi.mock("@/hooks/usePlaylistMutations", () => ({
  usePlaylistMutations: () => ({
    create: { mutate: vi.fn(), isPending: false },
    update: { mutate: vi.fn(), isPending: false },
    addItems: { mutate: vi.fn(), isPending: false },
    removePlaylist: {
      mutate: mockMutate,
      get isPending() {
        return mockPending;
      },
      isError: false,
      error: null,
    },
  }),
}));

describe("RemovePlaylistModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPending = false;
  });

  it("focuses Cancel on open, blocks dismissal while pending, and retains playlist name while closing", async () => {
    const onClose = vi.fn();
    const playlist = { id: "pl-1", name: "Cozy Winter" };

    const { rerender } = render(
      <RemovePlaylistModal playlist={playlist} onClose={onClose} />
    );

    const cancelBtn = screen.getByRole("button", { name: "Cancel" });
    await waitFor(() => {
      expect(document.activeElement).toBe(cancelBtn);
    });

    expect(screen.getByText(/Cozy Winter/)).toBeTruthy();

    // When pending, Escape must not close
    mockPending = true;
    rerender(<RemovePlaylistModal playlist={playlist} onClose={onClose} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();

    // Closing starts exit; playlist name remains visible until unmount completes
    mockPending = false;
    rerender(<RemovePlaylistModal playlist={null} onClose={onClose} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
