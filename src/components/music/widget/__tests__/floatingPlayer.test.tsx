import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";

vi.mock("../WidgetPlayer", () => ({ WidgetPlayer: () => <div data-testid="small-player" /> }));

/** A second page, like the one the browser makes for the floating window. */
function makeWindow() {
  const frame = document.createElement("iframe");
  document.body.append(frame);
  const made = frame.contentWindow as Window;
  made.close = vi.fn(() => void made.dispatchEvent(new Event("pagehide")));
  return made;
}

describe("floating player", () => {
  let made: Window;
  let requestWindow: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.resetModules();
    made = makeWindow();
    requestWindow = vi.fn().mockResolvedValue(made);
    vi.stubGlobal("documentPictureInPicture", { requestWindow });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.removeAttribute("style");
    document.querySelectorAll("iframe").forEach((frame) => frame.remove());
  });

  it("draws the small player in its own window, with the album colors, and takes it away again", async () => {
    const { FloatingPlayerHost, openFloatingPlayer, closeFloatingPlayer } = await import("../floatingPlayer");
    document.documentElement.style.setProperty("--color-vibrant", "red");
    render(<FloatingPlayerHost />);
    expect(made.document.querySelector("[data-testid=small-player]")).toBeNull();

    await act(() => openFloatingPlayer());
    expect(made.document.querySelector("[data-testid=small-player]")).not.toBeNull();
    expect(screen.queryByTestId("small-player")).toBeNull();
    expect(made.document.documentElement.style.getPropertyValue("--color-vibrant")).toBe("red");

    document.documentElement.style.setProperty("--color-vibrant", "blue");
    await vi.waitFor(() => expect(made.document.documentElement.style.getPropertyValue("--color-vibrant")).toBe("blue"));

    act(() => closeFloatingPlayer());
    expect(made.document.querySelector("[data-testid=small-player]")).toBeNull();
  });

  it("opens one window for two fast clicks, and closes it when the page leaves", async () => {
    const { FloatingPlayerHost, openFloatingPlayer } = await import("../floatingPlayer");
    const { unmount } = render(<FloatingPlayerHost />);
    await act(async () => void (await Promise.all([openFloatingPlayer(), openFloatingPlayer()])));
    expect(requestWindow).toHaveBeenCalledTimes(1);
    unmount();
    expect(made.close).toHaveBeenCalledTimes(1);
  });

  it("goes on when the browser says no", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    requestWindow.mockRejectedValueOnce(new Error("no click"));
    const { FloatingPlayerHost, openFloatingPlayer } = await import("../floatingPlayer");
    render(<FloatingPlayerHost />);
    await act(() => openFloatingPlayer());
    expect(made.document.querySelector("[data-testid=small-player]")).toBeNull();
    await act(() => openFloatingPlayer());
    expect(made.document.querySelector("[data-testid=small-player]")).not.toBeNull();
  });
});
