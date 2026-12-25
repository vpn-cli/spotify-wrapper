import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMemoriesStore } from "@/store/useMemoriesStore";

const haptic = vi.hoisted(() => vi.fn());
vi.mock("@/lib/haptics", () => ({ haptic }));
const createMutate = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/useSpotify", () => ({ usePlaylists: () => ({ data: [], isLoading: false }) }));
vi.mock("@/hooks/usePlaylistMutations", () => ({
  usePlaylistMutations: () => ({
    create: { mutate: createMutate, isPending: false },
    update: { mutate: vi.fn(), isPending: false },
    addItems: { mutateAsync: vi.fn(), isPending: false },
  }),
}));

import { MemoryEditorModal } from "../MemoryEditorModal";
import { CreatePlaylistForm } from "../PlaylistModals";

describe("a form answers a save", () => {
  beforeEach(() => {
    haptic.mockClear();
    createMutate.mockReset();
    useMemoriesStore.setState({ memories: [], error: null });
  });

  it("shakes and warns at each refused try, once for each", () => {
    render(<CreatePlaylistForm onCancel={vi.fn()} onSuccessComplete={vi.fn()} />);
    const field = screen.getByLabelText("Name").parentElement!;
    expect(field.className).not.toContain("pg-shake");
    const save = screen.getByRole("button", { name: "Save" });
    fireEvent.click(save);
    expect(field.className).toContain("pg-shake-a");
    expect(screen.getByRole("alert").textContent).toContain("Give the playlist a name.");
    fireEvent.click(save);
    expect(field.className).toContain("pg-shake-b");
    expect(haptic.mock.calls).toEqual([["warning"], ["warning"]]);
    // The general tap feeling stays off here: the form gives its own.
    expect(save.dataset.haptic).toBe("none");
  });

  it("gives the success feeling when Spotify has the playlist, not before", () => {
    render(<CreatePlaylistForm onCancel={vi.fn()} onSuccessComplete={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Evening" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(haptic).not.toHaveBeenCalled();
    createMutate.mock.calls[0][1].onSuccess({});
    return waitFor(() => expect(haptic.mock.calls).toEqual([["success"]]));
  });

  it("gives the success feeling when a memory is saved", () => {
    const entity = { id: "t1", uri: "spotify:track:t1", name: "No Surprises", album: { images: [] } };
    render(<MemoryEditorModal isOpen onClose={vi.fn()} entity={entity} entityType="track" />);
    fireEvent.change(screen.getByLabelText("PERSONAL NOTE (REQUIRED)"), { target: { value: "The night bus" } });
    fireEvent.click(screen.getByRole("button", { name: "SAVE" }));
    expect(haptic.mock.calls).toEqual([["success"]]);
  });
});
