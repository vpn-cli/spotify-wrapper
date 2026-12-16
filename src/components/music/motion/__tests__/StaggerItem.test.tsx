import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { StaggerItem, useFirstMountStagger } from "../StaggerItem";
import { stagger } from "@/lib/motion/presets";

describe("StaggerItem and useFirstMountStagger", () => {
  const origMatchMedia = window.matchMedia;

  function mockEnv(isMobile: boolean, reduced: boolean) {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion")
        ? reduced
        : !isMobile,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  }

  beforeEach(() => {
    mockEnv(true, false);
  });

  afterEach(() => {
    window.matchMedia = origMatchMedia;
  });

  function StaggerList({ items }: { items: string[] }) {
    const enabled = useFirstMountStagger(items.length);
    return (
      <div>
        {items.map((label, idx) => (
          <StaggerItem key={label} index={idx} enabled={enabled}>
            <span>{label}</span>
          </StaggerItem>
        ))}
      </div>
    );
  }

  it("animates only the first stagger.maxItems on initial non-empty mount and skips subsequent refetches", () => {
    const initialItems = Array.from({ length: 10 }, (_, i) => `item-${i}`);
    const { container, rerender } = render(<StaggerList items={initialItems} />);

    const animated = container.querySelectorAll<HTMLElement>(".mw-stagger-item");
    expect(animated).toHaveLength(stagger.maxItems);
    expect(animated[0].style.getPropertyValue("--i")).toBe("0");
    expect(animated[1].style.getPropertyValue("--i")).toBe("1");

    // Refetch adds a new item -> existing items stay mounted, new item does NOT animate
    rerender(<StaggerList items={[...initialItems, "item-new"]} />);
    expect(container.querySelectorAll(".mw-stagger-item")).toHaveLength(stagger.maxItems);
    expect(screen.getByText("item-new")).toBeTruthy();
  });

  it("skips stagger animation under prefers-reduced-motion: reduce and on desktop", () => {
    mockEnv(true, true);
    const { container, unmount } = render(<StaggerList items={["a", "b"]} />);
    expect(container.querySelectorAll(".mw-stagger-item")).toHaveLength(0);
    unmount();

    mockEnv(false, false);
    const desktop = render(<StaggerList items={["a", "b"]} />);
    expect(desktop.container.querySelectorAll(".mw-stagger-item")).toHaveLength(0);
  });
});
