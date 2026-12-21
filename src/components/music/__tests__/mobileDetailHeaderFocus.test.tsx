import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MobileDetailHeader } from "../MobileDetailHeader";

// A keyboard user (or a browser tool that focuses and presses Enter) sees a focus ring on the
// playlist page's round buttons. Without a focus style it is the browser's default ring, not the
// app's ring that Back and the description toggle use.
describe("MobileDetailHeader focus ring", () => {
  it("gives every header button the app's ring, not the browser's default", () => {
    render(
      <MobileDetailHeader
        backLabel="Back to Playlists"
        onBack={vi.fn()}
        morphKind="playlist"
        morphEntityId="pl_1"
        title="Late Night Vibes"
        onPlay={vi.fn()}
        onShuffle={vi.fn()}
        onToggleSave={vi.fn()}
        onMore={vi.fn()}
      />,
    );
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.getAttribute("aria-label") ?? b.textContent?.trim())).toEqual([
      "Back to Playlists",
      "Save to library",
      "More options",
      "Shuffle",
      "Play",
    ]);
    for (const button of buttons) {
      const classes = button.className.split(/\s+/);
      const label = button.getAttribute("aria-label") ?? button.textContent?.trim();
      expect(classes, `${label}: no default outline`).toContain("focus-visible:outline-none");
      expect(classes, `${label}: the app's ring`).toContain("focus-visible:ring-2");
      expect(classes, `${label}: the ring color`).toContain("focus-visible:ring-[var(--color-dark)]");
    }
  });
});
