import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import MusicWorld from "../MusicWorld";
import { useMusicView } from "../hooks/useMusicView";

vi.mock("@/lib/audio", () => ({
  sfx: { select: vi.fn() },
}));

vi.mock("motion/react", () => ({
  m: {
    main: ({
      children,
      initial: _initial,
      animate: _animate,
      transition: _transition,
      ...props
    }: React.HTMLAttributes<HTMLElement> & {
      initial?: unknown;
      animate?: unknown;
      transition?: unknown;
    }) => <main {...props}>{children}</main>,
  },
  useReducedMotion: () => false,
}));

vi.mock("../SpotifyPlayerUI", () => ({
  default: () => <div data-testid="spotify-player-ui">Full Player</div>,
}));

vi.mock("../widget/WidgetPlayer", () => ({
  WidgetPlayer: () => <div data-testid="widget-player">Widget Player</div>,
}));

vi.mock("../hooks/useMusicWorldMemories", () => ({
  useMusicWorldMemories: vi.fn(),
}));

describe("MusicWorld view switching", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/?world=music");
  });

  it("switches from full player to widget and back without hook errors", () => {
    let controls: ReturnType<typeof useMusicView> | null = null;
    function TestController() {
      controls = useMusicView();
      return null;
    }

    render(
      <>
        <TestController />
        <MusicWorld />
      </>
    );

    // Initial state: full player
    expect(screen.getByTestId("spotify-player-ui")).toBeDefined();
    expect(screen.queryByTestId("widget-player")).toBeNull();

    // Switch to widget view in the same window
    act(() => {
      controls?.switchToWidget();
    });

    expect(screen.getByTestId("widget-player")).toBeDefined();
    expect(screen.queryByTestId("spotify-player-ui")).toBeNull();

    // Switch back to full player view
    act(() => {
      controls?.expandToFull();
    });

    expect(screen.getByTestId("spotify-player-ui")).toBeDefined();
    expect(screen.queryByTestId("widget-player")).toBeNull();
  });
});
