import React from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import type { RowGestureHandlers } from "@/lib/motion/useDelegatedRowGestures";

const registered: { handlers: RowGestureHandlers | null } = { handlers: null };
vi.mock("@/lib/motion/useDelegatedRowGestures", () => ({
  registerRowGestures: (_el: HTMLElement | null, handlers: RowGestureHandlers | null) => {
    if (handlers) registered.handlers = handlers;
  },
}));

import { MobileListRow } from "../MobileListRow";

describe("MobileListRow: Add to queue tick (task 6 state change)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    registered.handlers = null;
  });
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it("a tap adds once and shows a tick for 1.2s; the button keeps its name; then the queue icon returns", () => {
    const onAddToQueue = vi.fn();
    const { container } = render(<MobileListRow title="Karma Police" onClick={vi.fn()} onAddToQueue={onAddToQueue} />);
    expect(container.querySelector('[data-testid="queue-tick"]')).toBeNull();

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Add to queue" }));
    });
    expect(onAddToQueue).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="queue-tick"]')).not.toBeNull();
    expect(screen.getByRole("button", { name: "Add to queue" })).toBeDefined();

    act(() => {
      vi.advanceTimersByTime(1250);
    });
    expect(container.querySelector('[data-testid="queue-tick"]')).toBeNull();
    expect(container.querySelector('use[href="#mw-icon-queue"]')).not.toBeNull();
  });

  it("a swipe to queue shows the same tick", () => {
    const onAddToQueue = vi.fn();
    const { container } = render(<MobileListRow title="Karma Police" onClick={vi.fn()} onAddToQueue={onAddToQueue} />);
    expect(registered.handlers?.onAddToQueue).toBeTypeOf("function");
    act(() => {
      registered.handlers!.onAddToQueue!();
    });
    expect(onAddToQueue).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="queue-tick"]')).not.toBeNull();
  });

  it("rows without Add to queue register no swipe", () => {
    render(<MobileListRow title="Karma Police" onClick={vi.fn()} />);
    expect(registered.handlers?.onAddToQueue).toBeUndefined();
  });

  it("globals.css stops the tick's motion under reduced motion", () => {
    const css = readFileSync(join(__dirname, "..", "..", "..", "app", "globals.css"), "utf8");
    const rule = css.search(/\.mw-queue-tick[^{]*\{\s*animation:\s*none\s*!important;/);
    expect(rule, "a reduced reset for .mw-queue-tick").toBeGreaterThan(-1);
    const open = css.lastIndexOf("@media (prefers-reduced-motion: reduce)", rule);
    let depth = 0;
    for (const ch of css.slice(open, rule)) depth += ch === "{" ? 1 : ch === "}" ? -1 : 0;
    expect(open > -1 && depth > 0, "inside a reduced-motion block").toBe(true);
  });
});

describe("MobileListRow: the playing song is marked on its cover", () => {
  // Late import so the gesture mock above applies.
  const setPlayer = async (state: { currentTrack: unknown; isPaused: boolean }) => {
    const { useSpotifyPlayerStore } = await import("@/store/spotifyStore");
    act(() => {
      useSpotifyPlayerStore.setState(state);
    });
  };

  it("playing: a tint with moving bars on the cover, and the row's button is aria-current", async () => {
    await setPlayer({ currentTrack: { uri: "spotify:track:k" }, isPaused: false });
    const { container } = render(<MobileListRow title="Karma Police" trackUri="spotify:track:k" imageUrl="/a.png" onClick={vi.fn()} />);
    const mark = container.querySelector('[data-testid="row-playing"]');
    expect(mark?.getAttribute("data-state")).toBe("playing");
    expect(mark?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector(".mw-row-main")?.getAttribute("aria-current")).toBe("true");
  });

  it("paused: the mark stays but its bars stand still", async () => {
    await setPlayer({ currentTrack: { uri: "spotify:track:k" }, isPaused: true });
    const { container } = render(<MobileListRow title="Karma Police" trackUri="spotify:track:k" imageUrl="/a.png" onClick={vi.fn()} />);
    expect(container.querySelector('[data-testid="row-playing"]')?.getAttribute("data-state")).toBe("paused");
  });

  it("a relinked song (linked_from) counts as the same song", async () => {
    await setPlayer({ currentTrack: { uri: "spotify:track:other", linked_from: { uri: "spotify:track:k" } }, isPaused: false });
    const { container } = render(<MobileListRow title="Karma Police" trackUri="spotify:track:k" imageUrl="/a.png" onClick={vi.fn()} />);
    expect(container.querySelector('[data-testid="row-playing"]')).not.toBeNull();
  });

  it("other songs, and rows without a song (albums, playlists), have no mark", async () => {
    await setPlayer({ currentTrack: { uri: "spotify:track:k" }, isPaused: false });
    const { container } = render(
      <>
        <MobileListRow title="No Surprises" trackUri="spotify:track:n" imageUrl="/a.png" onClick={vi.fn()} />
        <MobileListRow title="OK Computer" imageUrl="/a.png" onClick={vi.fn()} />
      </>
    );
    expect(container.querySelector('[data-testid="row-playing"]')).toBeNull();
    expect(container.querySelector('[aria-current]')).toBeNull();
  });

  it("globals.css stops the bars under reduced motion", () => {
    const css = readFileSync(join(__dirname, "..", "..", "..", "app", "globals.css"), "utf8");
    const rule = css.search(/\.mw-row-eq-bar[^{]*\{\s*animation:\s*none\s*!important;/);
    expect(rule, "a reduced reset for .mw-row-eq-bar").toBeGreaterThan(-1);
    const open = css.lastIndexOf("@media (prefers-reduced-motion: reduce)", rule);
    let depth = 0;
    for (const ch of css.slice(open, rule)) depth += ch === "{" ? 1 : ch === "}" ? -1 : 0;
    expect(open > -1 && depth > 0, "inside a reduced-motion block").toBe(true);
  });
});
