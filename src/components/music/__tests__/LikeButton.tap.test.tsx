import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { LikeButton } from "../LikeButton";

vi.mock("@/lib/haptics", () => ({ haptic: vi.fn() }));
import { haptic } from "@/lib/haptics";

const star = () => screen.getByRole("button").querySelector("svg")!.getAttribute("fill");
const FULL = "currentColor";
const EMPTY = "none";

/** A request to Spotify that the test ends itself. */
function openRequest() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((ok, no) => {
    resolve = ok;
    reject = no;
  });
  return { promise, resolve, reject };
}

describe("LikeButton: the star answers the tap itself", () => {
  beforeEach(() => vi.mocked(haptic).mockClear());
  afterEach(() => vi.restoreAllMocks());

  it("is full in the same moment as the tap, while Spotify has not answered yet", async () => {
    const request = openRequest();
    const { rerender } = render(<LikeButton isSaved={false} onToggle={() => request.promise} />);
    fireEvent.click(screen.getByRole("button"));
    expect(star()).toBe(FULL);
    expect(screen.getByRole("button").getAttribute("aria-label")).toBe("Remove from Liked Songs");

    rerender(<LikeButton isSaved onToggle={() => request.promise} />);
    await act(async () => request.resolve());
    expect(star()).toBe(FULL);
  });

  it("is empty in the same moment as the tap when the song was liked", () => {
    render(<LikeButton isSaved onToggle={() => new Promise<void>(() => {})} />);
    fireEvent.click(screen.getByRole("button"));
    expect(star()).toBe(EMPTY);
  });

  it("goes back when the change did not happen", async () => {
    const request = openRequest();
    render(<LikeButton isSaved={false} onToggle={() => request.promise} />);
    fireEvent.click(screen.getByRole("button"));
    expect(star()).toBe(FULL);
    // The owner has shown its message and left the song as it was.
    await act(async () => request.resolve());
    expect(star()).toBe(EMPTY);
  });

  it("a fast double tap asks for the opposite the second time, and ends empty", async () => {
    const first = openRequest();
    const second = openRequest();
    const onToggle = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    render(<LikeButton isSaved={false} onToggle={onToggle} />);
    fireEvent.click(screen.getByRole("button"));
    fireEvent.click(screen.getByRole("button"));
    expect(onToggle.mock.calls).toEqual([[true], [false]]);
    expect(star()).toBe(EMPTY);
    // The end of the first tap must not touch the second one.
    await act(async () => first.resolve());
    expect(star()).toBe(EMPTY);
    await act(async () => second.resolve());
    expect(star()).toBe(EMPTY);
  });

  it("keeps the keyboard focus when the song changes, and starts from the new song's state", () => {
    const never = () => new Promise<void>(() => {});
    const { rerender } = render(<LikeButton trackId="a" isSaved={false} onToggle={never} />);
    const button = screen.getByRole("button");
    button.focus();
    fireEvent.click(button);
    expect(star()).toBe(FULL);
    rerender(<LikeButton trackId="b" isSaved={false} onToggle={never} />);
    expect(star()).toBe(EMPTY);
    expect(document.activeElement).toBe(button);
  });

  it("gives the feeling of a like only when it fills", () => {
    render(<LikeButton isSaved={false} onToggle={() => new Promise<void>(() => {})} />);
    fireEvent.click(screen.getByRole("button"));
    expect(vi.mocked(haptic).mock.calls).toEqual([["like"]]);
    fireEvent.click(screen.getByRole("button"));
    expect(haptic).toHaveBeenCalledTimes(1);
  });
});
