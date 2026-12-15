import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { StaggerItem, useFirstMountStagger } from "../StaggerItem";
import { stagger } from "@/lib/motion/presets";

vi.mock("motion/react", () => ({
  m: {
    div: ({
      children,
      initial,
      animate,
      transition,
      className,
    }: {
      children: React.ReactNode;
      initial?: unknown;
      animate?: unknown;
      transition?: { delay?: number };
      className?: string;
    }) => (
      <div
        data-testid="stagger-motion"
        data-delay={transition?.delay ?? 0}
        data-initial={JSON.stringify(initial)}
        data-animate={JSON.stringify(animate)}
        className={className}
      >
        {children}
      </div>
    ),
  },
}));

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
    const { rerender } = render(<StaggerList items={initialItems} />);

    const animated = screen.getAllByTestId("stagger-motion");
    expect(animated).toHaveLength(stagger.maxItems);
    expect(animated[0].getAttribute("data-delay")).toBe("0");
    expect(animated[1].getAttribute("data-delay")).toBe(String(stagger.each));

    // Refetch adds a new item -> existing items stay mounted, new item does NOT animate
    rerender(<StaggerList items={[...initialItems, "item-new"]} />);
    expect(screen.getAllByTestId("stagger-motion")).toHaveLength(stagger.maxItems);
    expect(screen.getByText("item-new")).toBeTruthy();
  });

  it("skips stagger animation under prefers-reduced-motion: reduce and on desktop", () => {
    mockEnv(true, true);
    const { unmount } = render(<StaggerList items={["a", "b"]} />);
    expect(screen.queryAllByTestId("stagger-motion")).toHaveLength(0);
    unmount();

    mockEnv(false, false);
    render(<StaggerList items={["a", "b"]} />);
    expect(screen.queryAllByTestId("stagger-motion")).toHaveLength(0);
  });
});
