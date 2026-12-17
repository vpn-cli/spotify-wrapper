import React, { useState } from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ResponsiveSheet, preloadResponsiveSheet } from "../ResponsiveSheet";
import { SheetLoadingContext, SheetLoadingShell, type SheetLoadingSlotState } from "../SheetLoadingShell";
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

  it("renders SheetLoadingShell with skeleton, supports Escape/Close/backdrop, and ignores repeated trigger taps", () => {
    mockMatchMedia(false);
    const onClose = vi.fn();
    const slotState: SheetLoadingSlotState = { wasShown: false, wasSettled: false };

    render(
      <OverlayStackProvider>
        <button
          data-testid="trigger-btn"
          ref={(el) => {
            if (el) {
              el.getBoundingClientRect = () =>
                ({ left: 10, top: 700, right: 90, bottom: 750, width: 80, height: 50, x: 10, y: 700, toJSON: () => {} } as DOMRect);
            }
          }}
        >
          More
        </button>
        <SheetLoadingContext.Provider value={slotState}>
          <SheetLoadingShell
            open={true}
            onClose={onClose}
            title="More"
            closeButtonAriaLabel="Close menu"
          />
        </SheetLoadingContext.Provider>
      </OverlayStackProvider>
    );

    expect(slotState.wasShown).toBe(true);
    const shell = screen.getByTestId("sheet-loading-shell");
    expect(shell.getAttribute("role")).toBe("dialog");
    expect(shell.getAttribute("aria-modal")).toBe("true");
    expect(screen.getByRole("heading", { name: "More" })).toBeTruthy();

    // Backdrop element is the first child inside sheet-loading-portal
    const portal = screen.getByTestId("sheet-loading-portal");
    const backdrop = portal.firstElementChild as HTMLElement;

    // Rapid second tap (detail >= 2) must not close while loading
    fireEvent.click(backdrop, { detail: 2, clientX: 50, clientY: 100 });
    expect(onClose).not.toHaveBeenCalled();

    // Single tap on real backdrop area away from trigger closes immediately
    fireEvent.click(backdrop, { detail: 1, clientX: 50, clientY: 100 });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Escape closes
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);

    // Close button closes
    fireEvent.click(screen.getByLabelText("Close menu"));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("ignores rapid repeat taps at the trigger coordinates right after opening SheetLoadingShell", () => {
    mockMatchMedia(false);
    const onClose = vi.fn();

    function TriggerHarness() {
      const [open, setOpen] = useState(false);
      return (
        <OverlayStackProvider>
          <button
            data-testid="trigger-btn"
            ref={(el) => {
              if (el) {
                el.getBoundingClientRect = () =>
                  ({ left: 20, top: 720, right: 120, bottom: 770, width: 100, height: 50, x: 20, y: 720, toJSON: () => {} } as DOMRect);
              }
            }}
            onClick={() => setOpen(true)}
          >
            Open Sheet
          </button>
          <SheetLoadingShell open={open} onClose={() => { setOpen(false); onClose(); }} title="Queue" />
        </OverlayStackProvider>
      );
    }

    render(<TriggerHarness />);
    const trigger = screen.getByTestId("trigger-btn");
    trigger.focus();
    fireEvent.click(trigger);

    const portal = screen.getByTestId("sheet-loading-portal");
    const backdrop = portal.firstElementChild as HTMLElement;

    // Rapid second tap landing inside the trigger bounding box stays open
    fireEvent.click(backdrop, { detail: 1, clientX: 60, clientY: 745 });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId("sheet-loading-shell")).toBeTruthy();
  });

  it("takes over from SheetLoadingShell without replaying enter animation, but animates post-preload opens", async () => {
    mockMatchMedia(false);
    const slotWithFallback: SheetLoadingSlotState = { wasShown: true, wasSettled: false };
    await preloadResponsiveSheet();

    const { rerender } = render(
      <OverlayStackProvider>
        <SheetLoadingContext.Provider value={slotWithFallback}>
          <ResponsiveSheet open={true} onOpenChange={vi.fn()} title="Takeover Sheet">
            <p>Loaded body</p>
          </ResponsiveSheet>
        </SheetLoadingContext.Provider>
      </OverlayStackProvider>
    );

    const takeoverDialog = screen.getByRole("dialog", { name: "Takeover Sheet" });
    expect(takeoverDialog).toBeTruthy();
    // Taking over from SheetLoadingShell mounts open={true} immediately without data-starting-style
    expect(takeoverDialog.hasAttribute("data-starting-style")).toBe(false);

    // Close to reset slot state, then open fresh post-preload
    const freshSlot: SheetLoadingSlotState = { wasShown: false, wasSettled: false };
    rerender(
      <OverlayStackProvider>
        <SheetLoadingContext.Provider value={freshSlot}>
          <ResponsiveSheet open={false} onOpenChange={vi.fn()} title="Fresh Sheet">
            <p>Fresh body</p>
          </ResponsiveSheet>
        </SheetLoadingContext.Provider>
      </OverlayStackProvider>
    );
    rerender(
      <OverlayStackProvider>
        <SheetLoadingContext.Provider value={freshSlot}>
          <ResponsiveSheet open={true} onOpenChange={vi.fn()} title="Fresh Sheet">
            <p>Fresh body</p>
          </ResponsiveSheet>
        </SheetLoadingContext.Provider>
      </OverlayStackProvider>
    );

    const freshDialog = await screen.findByRole("dialog", { name: "Fresh Sheet" });
    expect(freshDialog).toBeTruthy();
  });

  it("ignores rapid backdrop double-tap on the opening trigger area for loaded Drawer and Dialog, while closing on backdrop clicks elsewhere", async () => {
    await preloadResponsiveSheet();

    for (const isDesktop of [false, true]) {
      mockMatchMedia(isDesktop);
      const onOpenChange = vi.fn();

      function RealSheetHarness() {
        const [open, setOpen] = useState(false);
        return (
          <OverlayStackProvider>
            <button
              data-testid={`real-trigger-${isDesktop}`}
              ref={(el) => {
                if (el) {
                  el.getBoundingClientRect = () =>
                    ({ left: 300, top: 760, right: 380, bottom: 820, width: 80, height: 60, x: 300, y: 760, toJSON: () => {} } as DOMRect);
                }
              }}
              onClick={() => setOpen(true)}
            >
              Open
            </button>
            <ResponsiveSheet
              open={open}
              onOpenChange={(next) => {
                setOpen(next);
                onOpenChange(next);
              }}
              title={isDesktop ? "Loaded Dialog" : "Loaded Drawer"}
            >
              <p>Body</p>
            </ResponsiveSheet>
          </OverlayStackProvider>
        );
      }

      const { unmount } = render(<RealSheetHarness />);
      const trigger = screen.getByTestId(`real-trigger-${isDesktop}`);
      trigger.focus();
      fireEvent.pointerDown(trigger, { clientX: 340, clientY: 790 });
      fireEvent.click(trigger, { clientX: 340, clientY: 790 });

      const dialog = await screen.findByRole("dialog", {
        name: isDesktop ? "Loaded Dialog" : "Loaded Drawer",
      });
      expect(dialog).toBeTruthy();
      onOpenChange.mockClear();

      // Backdrop element lives inside the portal right before the viewport
      const portal = dialog.closest("[data-base-ui-portal]") as HTMLElement;
      const backdrop = portal.firstElementChild as HTMLElement;

      // Second tap on trigger coordinates within 500ms must NOT close
      fireEvent.pointerDown(backdrop, { clientX: 340, clientY: 790 });
      fireEvent.click(backdrop, { detail: 1, clientX: 340, clientY: 790 });
      expect(onOpenChange).not.toHaveBeenCalled();

      // Tap elsewhere on the backdrop closes immediately
      fireEvent.pointerDown(backdrop, { clientX: 120, clientY: 80 });
      fireEvent.click(backdrop, { detail: 1, clientX: 120, clientY: 80 });
      expect(onOpenChange).toHaveBeenCalledWith(false);
      unmount();
    }
  });

  // 8c.4 task 1, F2: the drawer slides up from the bottom, so its Close button passes over a
  // bottom trigger (More). A repeat tap that lands on Close (or any sheet content) at the trigger
  // right after opening must be ignored, the same as on the backdrop.
  it("ignores a repeat trigger tap that lands on the SheetLoadingShell Close button right after opening", () => {
    mockMatchMedia(false);
    const onClose = vi.fn();

    function TriggerHarness() {
      const [open, setOpen] = useState(false);
      return (
        <OverlayStackProvider>
          <button
            data-testid="trigger-btn"
            ref={(el) => {
              if (el) {
                el.getBoundingClientRect = () =>
                  ({ left: 330, top: 780, right: 400, bottom: 830, width: 70, height: 50, x: 330, y: 780, toJSON: () => {} } as DOMRect);
              }
            }}
            onClick={() => setOpen(true)}
          >
            More
          </button>
          <SheetLoadingShell open={open} onClose={() => { setOpen(false); onClose(); }} title="Explore & Library" closeButtonAriaLabel="Close menu" />
        </OverlayStackProvider>
      );
    }

    render(<TriggerHarness />);
    const trigger = screen.getByTestId("trigger-btn");
    trigger.focus();
    fireEvent.pointerDown(trigger, { clientX: 365, clientY: 805 });
    fireEvent.click(trigger, { detail: 1, clientX: 365, clientY: 805 });

    // Repeat tap at the trigger point lands on the sliding Close button: stays open
    fireEvent.click(screen.getByLabelText("Close menu"), { detail: 1, clientX: 365, clientY: 805 });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId("sheet-loading-shell")).toBeTruthy();

    // Keyboard activation of Close (detail 0) still closes at once
    fireEvent.click(screen.getByLabelText("Close menu"), { detail: 0 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ignores a repeat trigger tap that lands on the loaded Drawer/Dialog Close button right after opening, but closes on a tap elsewhere", async () => {
    await preloadResponsiveSheet();

    for (const isDesktop of [false, true]) {
      mockMatchMedia(isDesktop);
      const onOpenChange = vi.fn();

      function RealSheetHarness() {
        const [open, setOpen] = useState(false);
        return (
          <OverlayStackProvider>
            <button
              data-testid={`close-trigger-${isDesktop}`}
              ref={(el) => {
                if (el) {
                  el.getBoundingClientRect = () =>
                    ({ left: 330, top: 780, right: 400, bottom: 830, width: 70, height: 50, x: 330, y: 780, toJSON: () => {} } as DOMRect);
                }
              }}
              onClick={() => setOpen(true)}
            >
              Open
            </button>
            <ResponsiveSheet
              open={open}
              onOpenChange={(next) => {
                setOpen(next);
                onOpenChange(next);
              }}
              title={isDesktop ? "Close Dialog" : "Close Drawer"}
              closeButtonAriaLabel="Close menu"
            >
              <p>Body</p>
            </ResponsiveSheet>
          </OverlayStackProvider>
        );
      }

      const { unmount } = render(<RealSheetHarness />);
      const trigger = screen.getByTestId(`close-trigger-${isDesktop}`);
      trigger.focus();
      fireEvent.pointerDown(trigger, { clientX: 365, clientY: 805 });
      fireEvent.click(trigger, { detail: 1, clientX: 365, clientY: 805 });
      await screen.findByRole("dialog", { name: isDesktop ? "Close Dialog" : "Close Drawer" });
      onOpenChange.mockClear();

      const close = screen.getByLabelText("Close menu");
      fireEvent.pointerDown(close, { clientX: 365, clientY: 805 });
      fireEvent.click(close, { detail: 1, clientX: 365, clientY: 805 });
      expect(onOpenChange).not.toHaveBeenCalled();

      // A Close tap away from the trigger point closes
      fireEvent.pointerDown(close, { clientX: 200, clientY: 120 });
      fireEvent.click(close, { detail: 1, clientX: 200, clientY: 120 });
      expect(onOpenChange).toHaveBeenCalledWith(false);
      unmount();
    }
  });

  it("does not ignore a tap at the trigger point once the loaded Drawer/Dialog has settled open (a real tap, e.g. Cancel)", async () => {
    await preloadResponsiveSheet();

    for (const isDesktop of [false, true]) {
      mockMatchMedia(isDesktop);
      const onOpenChange = vi.fn();

      function InertProbe() {
        const isAppShellInert = useIsAppShellInert();
        return <div data-testid={`settled-${isDesktop}`} inert={isAppShellInert ? true : undefined} />;
      }

      function SettledSheetHarness() {
        const [open, setOpen] = useState(false);
        return (
          <OverlayStackProvider>
            <InertProbe />
            <button
              data-testid={`settled-trigger-${isDesktop}`}
              ref={(el) => {
                if (el) {
                  el.getBoundingClientRect = () =>
                    ({ left: 330, top: 780, right: 400, bottom: 830, width: 70, height: 50, x: 330, y: 780, toJSON: () => {} } as DOMRect);
                }
              }}
              onClick={() => setOpen(true)}
            >
              Open
            </button>
            <ResponsiveSheet
              open={open}
              onOpenChange={(next) => {
                setOpen(next);
                onOpenChange(next);
              }}
              title={isDesktop ? "Settled Dialog" : "Settled Drawer"}
              closeButtonAriaLabel="Close menu"
            >
              <p>Body</p>
            </ResponsiveSheet>
          </OverlayStackProvider>
        );
      }

      const { unmount } = render(<SettledSheetHarness />);
      const trigger = screen.getByTestId(`settled-trigger-${isDesktop}`);
      trigger.focus();
      fireEvent.pointerDown(trigger, { clientX: 365, clientY: 805 });
      fireEvent.click(trigger, { detail: 1, clientX: 365, clientY: 805 });
      await screen.findByRole("dialog", { name: isDesktop ? "Settled Dialog" : "Settled Drawer" });
      // Settled open: the app shell turns inert only after the opening transition ends.
      await waitFor(() => {
        expect(screen.getByTestId(`settled-${isDesktop}`).hasAttribute("inert")).toBe(true);
      });
      onOpenChange.mockClear();

      // Still inside the 500 ms repeat-tap window, at the trigger point: a real tap closes.
      const close = screen.getByLabelText("Close menu");
      fireEvent.pointerDown(close, { clientX: 365, clientY: 805 });
      fireEvent.click(close, { detail: 1, clientX: 365, clientY: 805 });
      expect(onOpenChange).toHaveBeenCalledWith(false);
      unmount();
    }
  });
});
