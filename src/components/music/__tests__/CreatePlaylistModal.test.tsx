import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { CreatePlaylistModal } from "../PlaylistModals";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";

let mockPending = false;
const mockCreateMutate = vi.fn();
const mockUpdateMutate = vi.fn();
const mockAddItems = vi.fn();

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
    addItems: { mutate: vi.fn(), mutateAsync: mockAddItems, isPending: false },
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

  it("puts the songs of the queue in the new playlist, 100 at a time and in order", async () => {
    const uris = Array.from({ length: 150 }, (_, i) => `spotify:track:${i}`);
    useSpotifyPlayerStore.setState({ queue: uris.map((uri) => ({ track: { uri } })) as never });
    mockCreateMutate.mockImplementation((_data, { onSuccess }) => onSuccess({ id: "new" }));
    const onClose = vi.fn();
    render(<CreatePlaylistModal isOpen={true} onClose={onClose} />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Evening" } });
    fireEvent.click(screen.getByRole("switch", { name: "Add the 150 songs in the queue" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mockAddItems.mock.calls.map(([call]) => call)).toEqual([
      { playlistId: "new", uris: uris.slice(0, 100) },
      { playlistId: "new", uris: uris.slice(100) },
    ]);
    useSpotifyPlayerStore.setState({ queue: [] });
  });

  it("keeps Save ready, and asks for a name when it is empty or only spaces", () => {
    render(<CreatePlaylistModal isOpen={true} onClose={vi.fn()} />);
    const save = screen.getByRole("button", { name: "Save" }) as HTMLButtonElement;
    const name = screen.getByLabelText("Name");
    expect(save.disabled).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();

    for (const value of ["", "   "]) {
      fireEvent.change(name, { target: { value } });
      fireEvent.click(save);
      expect(screen.getByRole("alert").textContent).toBe("Give the playlist a name.");
      expect(name.getAttribute("aria-invalid")).toBe("true");
      expect(document.activeElement).toBe(name);
      expect(mockCreateMutate).not.toHaveBeenCalled();
    }

    fireEvent.change(name, { target: { value: "Rainy days" } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(save);
    expect(mockCreateMutate.mock.calls[0][0]).toMatchObject({ name: "Rainy days" });
  });
});
