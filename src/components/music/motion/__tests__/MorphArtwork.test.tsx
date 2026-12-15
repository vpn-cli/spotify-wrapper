import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { MorphArtwork } from "../MorphArtwork";
import { makeMorphId, morphStore } from "@/lib/motion/morphStore";

vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return {
    ...actual,
    ViewTransition: ({
      name,
      share,
      children,
    }: {
      name?: string;
      share?: unknown;
      children: React.ReactNode;
    }) => (
      <div
        data-testid="vt-probe"
        data-vt-name={name ?? ""}
        data-vt-share={typeof share === "string" ? share : ""}
      >
        {children}
      </div>
    ),
  };
});

describe("MorphArtwork and morphStore", () => {
  const origMatchMedia = window.matchMedia;

  beforeEach(() => {
    morphStore.clear();
    window.matchMedia = vi.fn().mockImplementation(() => ({
      matches: false,
      media: "(prefers-reduced-motion: reduce)",
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  afterEach(() => {
    window.matchMedia = origMatchMedia;
    morphStore.clear();
  });

  it("names only the tapped card and matching detail target, leaving other cards unnamed", () => {
    const idA = makeMorphId("playlist", "pl-1", "home-continue", 0);
    const idB = makeMorphId("playlist", "pl-2", "home-continue", 1);

    const mockVisibleRect = (el: HTMLElement | null) => {
      if (!el) return;
      el.getBoundingClientRect = () =>
        ({ top: 120, bottom: 240, left: 10, right: 170, width: 160, height: 120, x: 10, y: 120, toJSON: () => {} } as DOMRect);
      if (el.parentElement) {
        el.parentElement.getBoundingClientRect = () =>
          ({ top: 120, bottom: 240, left: 10, right: 170, width: 160, height: 120, x: 10, y: 120, toJSON: () => {} } as DOMRect);
      }
    };

    const { rerender } = render(
      <div
        className="mw-content-column"
        ref={(el) => {
          if (el) {
            el.getBoundingClientRect = () =>
              ({ top: 56, bottom: 720, left: 0, right: 390, width: 390, height: 664, x: 0, y: 56, toJSON: () => {} } as DOMRect);
          }
        }}
      >
        <MorphArtwork kind="playlist" entityId="pl-1" morphId={idA}>
          <span ref={mockVisibleRect}>Cover A</span>
        </MorphArtwork>
        <MorphArtwork kind="playlist" entityId="pl-2" morphId={idB}>
          <span ref={mockVisibleRect}>Cover B</span>
        </MorphArtwork>
      </div>
    );

    const probes = screen.getAllByTestId("vt-probe");
    expect(probes[0].getAttribute("data-vt-name")).toBe("");
    expect(probes[1].getAttribute("data-vt-name")).toBe("");

    act(() => {
      morphStore.setActive(idA, "playlist", "pl-1");
    });

    const probesAfterTap = screen.getAllByTestId("vt-probe");
    const activeNameA = probesAfterTap[0].getAttribute("data-vt-name") ?? "";
    expect(activeNameA).toMatch(/^mw-morph-playlist-\d+$/);
    expect(probesAfterTap[0].getAttribute("data-vt-share")).toBe("mw-vt-morph");
    expect(probesAfterTap[1].getAttribute("data-vt-name")).toBe("");

    rerender(
      <div className="mw-content-column">
        <MorphArtwork kind="playlist" entityId="pl-1" isTarget>
          <span>Header A</span>
        </MorphArtwork>
      </div>
    );
    const targetProbe = screen.getByTestId("vt-probe");
    expect(targetProbe.getAttribute("data-vt-name")).toBe(activeNameA);

    act(() => {
      morphStore.clear();
    });
    expect(targetProbe.getAttribute("data-vt-name")).toBe("");
  });

  it("suppresses morph naming when the source card is outside .mw-content-column viewport", () => {
    const idA = makeMorphId("artist", "art-1", "mix-artists", 0);
    morphStore.setActive(idA, "artist", "art-1");

    render(
      <div
        className="mw-content-column"
        ref={(el) => {
          if (el) {
            el.getBoundingClientRect = () =>
              ({ top: 100, bottom: 700, left: 0, right: 390, width: 390, height: 600, x: 0, y: 100, toJSON: () => {} } as DOMRect);
          }
        }}
      >
        <MorphArtwork kind="artist" entityId="art-1" morphId={idA}>
          <div
            ref={(el) => {
              const host = el?.parentElement;
              if (host) {
                host.getBoundingClientRect = () =>
                  ({ top: 900, bottom: 960, left: 10, right: 70, width: 60, height: 60, x: 10, y: 900, toJSON: () => {} } as DOMRect);
              }
            }}
          >
            Offscreen
          </div>
        </MorphArtwork>
      </div>
    );

    const probe = screen.getByTestId("vt-probe");
    expect(probe.getAttribute("data-vt-name")).toBe("");
  });

  it("disables morph naming under prefers-reduced-motion: reduce", () => {
    window.matchMedia = vi.fn().mockImplementation(() => ({
      matches: true,
      media: "(prefers-reduced-motion: reduce)",
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    const idA = makeMorphId("album", "alb-1", "search-albums", 0);
    morphStore.setActive(idA, "album", "alb-1");

    render(
      <MorphArtwork kind="album" entityId="alb-1" morphId={idA}>
        <span>Album</span>
      </MorphArtwork>
    );

    const probe = screen.getByTestId("vt-probe");
    expect(probe.getAttribute("data-vt-name")).toBe("");
  });
});
