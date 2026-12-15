import React, { useState } from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ResponsiveSheet } from "../ResponsiveSheet";
import { useRetainedValue } from "@/hooks/useRetainedValue";
import { OverlayStackProvider, useIsAppShellInert, useOverlayLayer, useOverlayStack } from "@/context/OverlayStackContext";

function mockMatchMedia(isDesktop: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: isDesktop ? query.includes("min-width") : false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

function StatefulBody() {
  const [text, setText] = useState("initial");
  return (
    <div>
      <input
        aria-label="Stateful input"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </div>
  );
}

describe("ResponsiveSheet, useRetainedValue, and OverlayStackContext", () => {
  const origMatchMedia = window.matchMedia;

  beforeEach(() => {
    mockMatchMedia(false);
  });

  afterEach(() => {
    window.matchMedia = origMatchMedia;
  });

  it("unmounts popup content when closed so inner state resets on reopen (Drawer & Dialog)", async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button onClick={() => setOpen(true)}>Open</button>
          <ResponsiveSheet open={open} onOpenChange={setOpen} title="Test Sheet">
            <StatefulBody />
          </ResponsiveSheet>
        </div>
      );
    }

    render(<Harness />);
    expect(screen.queryByLabelText("Stateful input")).toBeNull();

    fireEvent.click(screen.getByText("Open"));
    const input = await screen.findByLabelText("Stateful input");
    fireEvent.change(input, { target: { value: "edited" } });
    expect((input as HTMLInputElement).value).toBe("edited");

    fireEvent.click(screen.getByRole("button", { name: "Close modal" }));
    await waitFor(() => {
      expect(screen.queryByLabelText("Stateful input")).toBeNull();
    });

    fireEvent.click(screen.getByText("Open"));
    const reopenedInput = await screen.findByLabelText("Stateful input");
    expect((reopenedInput as HTMLInputElement).value).toBe("initial");
  });

  it("renders Dialog above breakpoint and blocks dismissal when dismissible=false", async () => {
    mockMatchMedia(true);
    const onOpenChange = vi.fn();

    render(
      <ResponsiveSheet
        open={true}
        onOpenChange={onOpenChange}
        title="Locked Dialog"
        dismissible={false}
      >
        <p>Pending delete</p>
      </ResponsiveSheet>
    );

    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("retains last non-null value in useRetainedValue until onOpenChangeComplete(false)", () => {
    function RetainedHarness({ item }: { item: { name: string } | null }) {
      const { open, value, onOpenChangeComplete } = useRetainedValue(item);
      return (
        <div>
          <span data-testid="open">{String(open)}</span>
          <span data-testid="name">{value?.name ?? "none"}</span>
          <button onClick={() => onOpenChangeComplete(false)}>Complete Close</button>
        </div>
      );
    }

    const { rerender } = render(<RetainedHarness item={{ name: "Roadtrip" }} />);
    expect(screen.getByTestId("open").textContent).toBe("true");
    expect(screen.getByTestId("name").textContent).toBe("Roadtrip");

    rerender(<RetainedHarness item={null} />);
    expect(screen.getByTestId("open").textContent).toBe("false");
    expect(screen.getByTestId("name").textContent).toBe("Roadtrip");

    fireEvent.click(screen.getByText("Complete Close"));
    expect(screen.getByTestId("name").textContent).toBe("none");
  });

  it("tracks top layer and background lock in OverlayStackContext", () => {
    function LayerProbe({ id, active }: { id: string; active: boolean }) {
      useOverlayLayer(id, active);
      const { isTopLayer } = useOverlayStack();
      return <span data-testid={`top-${id}`}>{String(isTopLayer(id))}</span>;
    }

    function StackProbe() {
      const { isBackgroundLocked, stack } = useOverlayStack();
      return (
        <div>
          <span data-testid="locked">{String(isBackgroundLocked)}</span>
          <span data-testid="stack">{stack.join(",")}</span>
        </div>
      );
    }

    const { rerender } = render(
      <OverlayStackProvider>
        <StackProbe />
        <LayerProbe id="base" active={true} />
        <LayerProbe id="child" active={false} />
      </OverlayStackProvider>
    );

    expect(screen.getByTestId("locked").textContent).toBe("true");
    expect(screen.getByTestId("stack").textContent).toBe("base");
    expect(screen.getByTestId("top-base").textContent).toBe("true");

    act(() => {
      rerender(
        <OverlayStackProvider>
          <StackProbe />
          <LayerProbe id="base" active={true} />
          <LayerProbe id="child" active={true} />
        </OverlayStackProvider>
      );
    });

    expect(screen.getByTestId("stack").textContent).toBe("base,child");
    expect(screen.getByTestId("top-base").textContent).toBe("false");
    expect(screen.getByTestId("top-child").textContent).toBe("true");
  });

  it("applies inertAppShell only after open settles and removes it only after close completes", async () => {
    function InertProbe() {
      const isAppShellInert = useIsAppShellInert();
      return <div data-testid="app-shell" inert={isAppShellInert ? true : undefined} />;
    }

    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <OverlayStackProvider>
          <InertProbe />
          <button onClick={() => setOpen(true)}>Open</button>
          <button onClick={() => setOpen(false)}>Close</button>
          <ResponsiveSheet open={open} onOpenChange={setOpen} title="Inert Test">
            <p>Sheet content</p>
          </ResponsiveSheet>
        </OverlayStackProvider>
      );
    }

    render(<Harness />);
    expect(screen.getByTestId("app-shell").hasAttribute("inert")).toBe(false);

    fireEvent.click(screen.getByText("Open"));
    await waitFor(() => {
      expect(screen.getByTestId("app-shell").hasAttribute("inert")).toBe(true);
    });

    fireEvent.click(screen.getByText("Close"));
    await waitFor(() => {
      expect(screen.getByTestId("app-shell").hasAttribute("inert")).toBe(false);
    });
  });
});
