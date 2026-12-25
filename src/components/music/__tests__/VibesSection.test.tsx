import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { VibesSection } from "../VibesSection";

const artist = { id: "a1", name: "Radiohead", genres: ["art rock"], images: [] };
const track = { id: "t1", uri: "spotify:track:t1", name: "Karma Police", artists: [artist], album: { images: [] } };

vi.mock("@/hooks/useSpotify", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/useSpotify")>()),
  useTopTracks: () => ({ data: [track], isLoading: false, isError: false }),
  useTopArtists: () => ({ data: [artist], isLoading: false, isError: false }),
}));

describe("VibesSection cards", () => {
  it("has Open and Play side by side, and each one does only its own action", () => {
    const onOpenVibe = vi.fn();
    const onPlayTracks = vi.fn();
    render(
      <VibesSection
        selectedVibeId={null}
        onOpenVibe={onOpenVibe}
        onPlayTrack={vi.fn()}
        onPlayTracks={onPlayTracks}
        onAddToQueue={vi.fn()}
        onAddToPlaylist={vi.fn()}
        onClickArtist={vi.fn()}
        onAddMemory={vi.fn()}
        rateLimitTimer={null}
      />
    );
    const open = screen.getByRole("button", { name: "Open vibe ART ROCK" });
    const play = screen.getByRole("button", { name: "Play ART ROCK vibe" });
    expect(open.contains(play)).toBe(false);
    expect(document.querySelector('button button, [role="button"] button')).toBeNull();

    fireEvent.click(play);
    expect(onPlayTracks).toHaveBeenCalledWith(["spotify:track:t1"], [track]);
    expect(onOpenVibe).not.toHaveBeenCalled();

    fireEvent.click(open);
    expect(onOpenVibe).toHaveBeenCalledWith("art rock", open);
    expect(onPlayTracks).toHaveBeenCalledTimes(1);
  });
});
