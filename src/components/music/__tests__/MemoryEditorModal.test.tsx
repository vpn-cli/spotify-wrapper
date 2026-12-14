import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { MemoryEditorModal } from "../MemoryEditorModal";
import { useMemoriesStore } from "@/store/useMemoriesStore";

describe("MemoryEditorModal", () => {
  beforeEach(() => {
    useMemoriesStore.setState({ memories: [], error: null });
  });

  it("closes on Escape and focuses note textarea when opened with mouse/keyboard", async () => {
    const onClose = vi.fn();
    const track = {
      id: "t1",
      uri: "spotify:track:t1",
      name: "No Surprises",
      album: { images: [] },
    };

    render(
      <MemoryEditorModal
        isOpen={true}
        onClose={onClose}
        entity={track}
        entityType="track"
      />
    );

    expect(screen.getByRole("heading", { name: "ADD MEMORY" })).toBeTruthy();
    const noteField = screen.getByLabelText("PERSONAL NOTE (REQUIRED)");
    await waitFor(() => {
      expect(document.activeElement).toBe(noteField);
    });

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("loads existing memory fields fresh on reopen", async () => {
    useMemoriesStore.setState({
      memories: [
        {
          id: "m1",
          spotifyUri: "spotify:track:t1",
          entityType: "track",
          note: "Saved note",
          category: "Late Night",
          dateLabel: "Oct 2025",
          createdAt: "2025-10-01T00:00:00Z",
          updatedAt: "2025-10-01T00:00:00Z",
        },
      ],
    });

    const onClose = vi.fn();
    const track = {
      id: "t1",
      uri: "spotify:track:t1",
      name: "No Surprises",
      album: { images: [] },
    };

    const { rerender } = render(
      <MemoryEditorModal
        isOpen={true}
        onClose={onClose}
        entity={track}
        entityType="track"
        memoryId="m1"
      />
    );

    expect(screen.getByRole("heading", { name: "EDIT MEMORY" })).toBeTruthy();
    expect((screen.getByLabelText("PERSONAL NOTE (REQUIRED)") as HTMLTextAreaElement).value).toBe("Saved note");

    fireEvent.change(screen.getByLabelText("PERSONAL NOTE (REQUIRED)"), {
      target: { value: "Unsaved draft" },
    });

    rerender(
      <MemoryEditorModal
        isOpen={false}
        onClose={onClose}
        entity={null}
        entityType={null}
        memoryId={null}
      />
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    rerender(
      <MemoryEditorModal
        isOpen={true}
        onClose={onClose}
        entity={track}
        entityType="track"
        memoryId="m1"
      />
    );

    expect((screen.getByLabelText("PERSONAL NOTE (REQUIRED)") as HTMLTextAreaElement).value).toBe("Saved note");
  });
});
