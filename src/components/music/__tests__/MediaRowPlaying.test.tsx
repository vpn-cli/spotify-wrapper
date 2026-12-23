import React from "react";
import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";

vi.mock("@/hooks/useIsBelowBreakpoint", () => ({ useIsBelowBreakpoint: () => false }));

import { MediaRow } from "../MediaRow";
import { MobileListRow } from "../MobileListRow";

const play = (uri: string | null, isPaused = false) =>
  act(() => useSpotifyPlayerStore.setState({ currentTrack: (uri ? { uri } : null) as never, isPaused }));

describe("MediaRow on a computer: the playing song", () => {
  beforeEach(() => play(null));

  it("marks the row of the song, and the mark goes over to the next song", () => {
    render(
      <>
        <MediaRow title="Karma Police" trackUri="spotify:track:k" imageUrl="/a.png" onClick={vi.fn()} />
        <MediaRow title="No Surprises" trackUri="spotify:track:n" imageUrl="/a.png" onClick={vi.fn()} />
      </>
    );
    const [first, second] = screen.getAllByRole("button");
    expect(first.querySelector(".mw-row-eq")).toBeNull();

    play("spotify:track:k");
    expect(first.getAttribute("aria-current")).toBe("true");
    expect(first.querySelector('[data-testid="row-playing"]')?.getAttribute("data-state")).toBe("playing");
    expect(second.hasAttribute("aria-current")).toBe(false);

    play("spotify:track:n", true);
    expect(first.hasAttribute("aria-current")).toBe(false);
    // The mark of the first song stays for its fade, but it is not the playing row any more.
    expect(first.querySelector(".mw-row-eq")?.getAttribute("data-state")).toBe("none");
    expect(first.querySelector('[data-testid="row-playing"]')).toBeNull();
    expect(second.querySelector('[data-testid="row-playing"]')?.getAttribute("data-state")).toBe("paused");
  });

  it("gives song rows the play feeling on a phone tap, and leaves artist and playlist rows alone", () => {
    render(
      <>
        <MediaRow title="Karma Police" trackUri="spotify:track:k" onClick={vi.fn()} />
        <MediaRow title="Radiohead" imageShape="circle" onClick={vi.fn()} />
      </>
    );
    const [song, artist] = screen.getAllByRole("button");
    expect(song.dataset.haptic).toBe("tap");
    expect(artist.dataset.haptic).toBeUndefined();
    expect(artist.querySelector(".pg-song-cover")).toBeNull();
  });

  it("gives a phone row without a cover its own place for the mark, but only when its song plays", () => {
    render(<MobileListRow title="Karma Police" trackUri="spotify:track:k" hideCover onClick={vi.fn()} />);
    expect(document.querySelector(".mw-row-eq")).toBeNull();
    play("spotify:track:k");
    expect(screen.getByTestId("row-playing").getAttribute("data-state")).toBe("playing");
  });
});
