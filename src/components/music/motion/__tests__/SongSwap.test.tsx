import React from "react";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SongSwap } from "../SongSwap";
import { noteSkip } from "../songDirection";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { fakeAnimations } from "./fakeAnimations";

const song = (id: string) => ({ track: { id, uri: `spotify:track:${id}`, name: id } }) as never;
const view = (id: string, note = "") => (
  <SongSwap songKey={id}>
    <h3 data-testid="name" id="name">{`Song ${id}`}</h3>
    <p>{note}</p>
  </SongSwap>
);

describe("SongSwap", () => {
  let fake: ReturnType<typeof fakeAnimations>;
  let now = 1_000_000;

  beforeEach(() => {
    fake = fakeAnimations();
    // Each test starts long after the presses of the test before it.
    now += 60_000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
  });
  afterEach(() => {
    fake.restore();
    vi.restoreAllMocks();
  });

  const outAndIn = () => fake.played.map((p) => [p.id, p.frames.map((f) => f.transform)]);

  it("the next song pushes the old one out to the left and comes from the right", () => {
    const { rerender, container } = render(view("a"));
    noteSkip(1);
    rerender(view("b"));
    expect(outAndIn()).toEqual([
      ["song-out", ["translateX(0px)", "translateX(-18px)"]],
      ["song-in", ["translateX(18px)", "translateX(0px)"]],
    ]);
    expect(container.querySelector("[data-ghost]")?.textContent).toContain("Song a");
  });

  it("the previous song goes the other way", () => {
    const { rerender } = render(view("a"));
    noteSkip(-1);
    rerender(view("b"));
    expect(outAndIn()[0]).toEqual(["song-out", ["translateX(0px)", "translateX(18px)"]]);
  });

  it("a song that changes by itself follows the place in the queue", () => {
    useSpotifyPlayerStore.setState({ queue: [song("a"), song("b"), song("c")], queueIndex: 2 });
    const { rerender } = render(view("c"));
    act(() => useSpotifyPlayerStore.setState({ queueIndex: 1 }));
    rerender(view("b"));
    expect(outAndIn()[0]).toEqual(["song-out", ["translateX(0px)", "translateX(18px)"]]);
  });

  it("nothing moves while the song stays the same, however often the player reports", () => {
    const { rerender, container } = render(view("a"));
    for (let i = 0; i < 20; i++) rerender(view("a", `report ${i}`));
    expect(fake.played).toHaveLength(0);
    expect(container.querySelector("[data-ghost]")).toBeNull();
  });

  it("the copy of the old song has no name for tests and screen readers, and goes away", async () => {
    const { rerender, container, getByTestId } = render(view("a"));
    rerender(view("b"));
    const ghost = container.querySelector("[data-ghost]")!;
    expect(ghost.getAttribute("aria-hidden")).toBe("true");
    expect(ghost.querySelector("[id], [data-testid]")).toBeNull();
    expect(getByTestId("name").textContent).toBe("Song b");
    await act(async () => fake.played[0].finish());
    expect(container.querySelector("[data-ghost]")).toBeNull();
  });

  it("a fast second skip leaves one copy only", () => {
    const { rerender, container } = render(view("a"));
    rerender(view("b"));
    rerender(view("c"));
    expect(container.querySelectorAll("[data-ghost]")).toHaveLength(1);
    expect(container.querySelector("[data-ghost]")?.textContent).toContain("Song b");
  });

  it("reduced motion: a fade, no movement", () => {
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: query.includes("reduce") }) as MediaQueryList);
    const { rerender } = render(view("a"));
    rerender(view("b"));
    expect(fake.played.flatMap((p) => p.frames.map((f) => f.transform))).toEqual([undefined, undefined, undefined, undefined]);
  });
});
