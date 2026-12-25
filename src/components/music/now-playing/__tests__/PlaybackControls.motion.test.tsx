import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/haptics", () => ({ haptic: vi.fn(), playedHapticWithin: () => false }));
import { haptic } from "@/lib/haptics";
import { PlaybackControls } from "../PlaybackControls";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { fakeAnimations } from "../../motion/__tests__/fakeAnimations";

describe("PlaybackControls: each press has an answer", () => {
  let fake: ReturnType<typeof fakeAnimations>;
  const actions = {
    togglePlay: vi.fn(async () => {}),
    prevTrack: vi.fn(),
    nextTrack: vi.fn(),
    toggleShuffle: vi.fn(async () => {}),
    toggleRepeat: vi.fn(async () => {}),
  };
  const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const set = (state: object) => act(() => useSpotifyPlayerStore.setState(state));

  beforeEach(() => {
    fake = fakeAnimations();
    vi.clearAllMocks();
    useSpotifyPlayerStore.setState({ isPaused: true, isShuffle: false, repeatMode: "off", accountTier: "premium", isReady: true });
    render(<PlaybackControls token="t" {...actions} />);
  });
  afterEach(() => fake.restore());

  it("play and pause swap in the same button, and the first show does not move", () => {
    const icon = () => screen.getByRole("button", { name: /^(Play|Pause)$/ }).querySelector(".mw-icon-swap")!.getAttribute("data-show");
    expect(icon()).toBe("first");
    set({ isPaused: false });
    expect(icon()).toBe("second");
    expect(fake.played).toHaveLength(0);
  });

  it("Next and Previous push their icon in the direction of the skip, also on a fast second press", () => {
    press("Next track");
    press("Next track");
    press("Previous track");
    expect(actions.nextTrack).toHaveBeenCalledTimes(2);
    expect(actions.prevTrack).toHaveBeenCalledTimes(1);
    expect(fake.played.map((p) => p.frames[1].transform)).toEqual(["translateX(6px)", "translateX(6px)", "translateX(-6px)"]);
  });

  it("Shuffle and Repeat turn once for each change, and not for other news from the player", () => {
    set({ isShuffle: true });
    set({ repeatMode: "context" });
    set({ repeatMode: "track" });
    expect(fake.played.map((p) => p.frames[0].transform)).toEqual(["scaleY(-1)", "rotate(-180deg)", "rotate(-180deg)"]);
    set({ isPaused: false, duration: 1234 });
    expect(fake.played).toHaveLength(3);
  });

  it("the press has one feeling: a tap for play and skip, the general one for the modes", () => {
    press("Play");
    press("Next track");
    press("Previous track");
    press("Shuffle");
    press("Repeat mode");
    expect(vi.mocked(haptic).mock.calls).toEqual([["tap"], ["tap"], ["tap"]]);
  });
});
