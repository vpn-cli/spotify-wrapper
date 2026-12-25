import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueueModal } from "../QueueModal";
import { QueuePanel } from "../now-playing/QueuePanel";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";

const track = (i: number) => ({ id: `t${i}`, uri: `spotify:track:${i}`, name: `Song ${i}`, artists: [{ name: `Artist ${i}` }], duration_ms: 200000 });
const live = vi.hoisted(() => ({ data: null as { queue: unknown[] } | null }));

vi.mock("@/hooks/useSpotify", () => ({
  useRecentlyPlayed: () => ({ data: [], isLoading: false }),
  usePlayerQueue: () => ({ data: live.data, isLoading: false }),
}));

/** A finger holds a song of Up next and moves it (useRowDrag). Rows are 60px high here. */
describe("Hold a song in Up next and move it", () => {
  const ROW = 60;
  /** Touch, below 1024px wide. No animations, so a row is down at once. */
  const setMedia = (matches: (query: string) => boolean) =>
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query) => ({ matches: matches(query), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }) as unknown as MediaQueryList
    );

  beforeEach(() => {
    vi.useFakeTimers();
    live.data = null;
    setMedia((query) => /reduce|coarse/.test(query));
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(ROW);
    vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
      return Array.from(this.parentElement?.children ?? []).indexOf(this) * ROW;
    });
    useSpotifyPlayerStore.setState({
      queue: [0, 1, 2, 3, 4].map((i) => ({ track: track(i), contextUri: undefined })) as never,
      queueIndex: 1,
      currentTrack: track(1) as never,
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const at = (y: number) => ({ touches: [{ clientX: 100, clientY: y }] });
  const hold = (name: string) => {
    fireEvent.touchStart(screen.getByText(name), at(300));
    act(() => vi.advanceTimersByTime(400));
  };
  const dragBy = (name: string, dy: number) => {
    hold(name);
    fireEvent.touchMove(screen.getByText(name), at(300 + dy));
    fireEvent.touchEnd(screen.getByText(name), { touches: [] });
  };
  const order = () => useSpotifyPlayerStore.getState().queue.map((q) => (q.track as { id: string }).id);
  const modal = (props = {}) => <QueueModal isOpen onClose={vi.fn()} onPlayTrack={vi.fn()} {...props} />;

  it("the Queue of the phone moves the right songs of the store, and the playing song stays", () => {
    render(modal());
    expect(screen.getByTestId("queue-section-note").textContent).toBe("Hold a song to move it");
    // Up next shows songs 2, 3 and 4: two places down is the end.
    dragBy("Song 2", 2 * ROW);
    expect(order()).toEqual(["t0", "t1", "t3", "t4", "t2"]);
    expect(useSpotifyPlayerStore.getState().queueIndex).toBe(1);
    dragBy("Song 4", -ROW);
    expect(order()).toEqual(["t0", "t1", "t4", "t3", "t2"]);
  });

  it("a queue that Spotify holds becomes the queue of the app first", () => {
    live.data = { queue: [5, 6, 7].map(track) };
    useSpotifyPlayerStore.setState({ queue: [], queueIndex: -1 });
    render(modal());
    dragBy("Song 7", -2 * ROW);
    expect(order()).toEqual(["t7", "t5", "t6"]);
  });

  it("one song, or a search, leaves nothing to move", () => {
    const { unmount } = render(modal());
    fireEvent.click(screen.getByRole("button", { name: /search/i }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Song" } });
    hold("Song 2");
    expect(document.querySelector("[data-lifted]")).toBeNull();
    unmount();

    useSpotifyPlayerStore.setState({ queueIndex: 3 });
    render(modal());
    expect(screen.getByTestId("queue-section-note").textContent).toBe("Tap a song to play it");
    hold("Song 4");
    expect(document.querySelector("[data-lifted]")).toBeNull();
  });

  const panel = (
    <QueuePanel onExpand={vi.fn()} playQueueItem={vi.fn()} playTrack={vi.fn()} playContextTrack={vi.fn()} handleAddToQueue={vi.fn()} token="t" />
  );

  it("the docked queue does the same with a finger", () => {
    render(panel);
    dragBy("Song 3", ROW);
    expect(order()).toEqual(["t0", "t1", "t2", "t4", "t3"]);
  });

  it.each([
    ["the docked queue", () => panel],
    ["the Queue window", () => modal()],
  ])("%s on a computer: a mouse drags at once, without a hold", (_name, ui) => {
    setMedia((query) => /min-width|reduce/.test(query));
    render(ui());
    const title = screen.getByText("Song 2");
    const mouse = { pointerType: "mouse", button: 0, clientX: 100 };
    fireEvent.pointerDown(title, { ...mouse, clientY: 300 });
    fireEvent.pointerMove(window, { ...mouse, clientY: 303 });
    expect(document.querySelector("[data-lifted]")).toBeNull();
    fireEvent.pointerMove(window, { ...mouse, clientY: 300 + 2 * ROW });
    expect(document.querySelector("[data-lifted]")?.textContent).toContain("Song 2");
    fireEvent.pointerUp(window, { ...mouse, clientY: 300 + 2 * ROW });
    expect(order()).toEqual(["t0", "t1", "t3", "t4", "t2"]);
    expect(document.querySelector("[draggable='true']")).toBeNull();
  });
});
