import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ResponsiveSheet } from "../ResponsiveSheet";
import { OverlayStackProvider } from "@/context/OverlayStackContext";

// Base UI's focus guards send focus back into a sheet one animation frame after Tab lands on them.
// When the next Tab comes before that frame (a busy phone, a fast key repeat), focus left the sheet.
// These tests hold every animation frame, so only a same-frame Tab wrap passes them.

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

const TAB_STOP_SELECTOR = "button, a[href], input, select, textarea, [tabindex]";

function tabStops(root: ParentNode): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(TAB_STOP_SELECTOR)).filter(
    (el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && !el.closest("[inert]")
  );
}

/** Presses Tab as a browser does: keydown first, then (if not prevented) focus moves in document order. */
function pressTab(shift = false) {
  const active = (document.activeElement as HTMLElement | null) ?? document.body;
  const notPrevented = fireEvent.keyDown(active, { key: "Tab", code: "Tab", shiftKey: shift });
  if (!notPrevented) return;
  const stops = tabStops(document);
  const index = stops.indexOf(active);
  const next = shift
    ? stops[index <= 0 ? stops.length - 1 : index - 1]
    : stops[index === -1 || index === stops.length - 1 ? 0 : index + 1];
  act(() => next.focus());
}

function describeActive(): string {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return "null";
  return `${el.tagName}${el.getAttribute("aria-label") ? `[${el.getAttribute("aria-label")}]` : ""}${
    el.hasAttribute("data-base-ui-focus-guard") ? "[focus guard]" : ""
  } "${el.textContent ?? ""}"`;
}

function Sheet({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <ResponsiveSheet open onOpenChange={() => {}} title={title}>
      <button type="button">{`${title} first action`}</button>
      <button type="button">{`${title} last action`}</button>
      {children}
    </ResponsiveSheet>
  );
}

describe("ResponsiveSheet keeps Tab inside the sheet in the same frame", () => {
  const origMatchMedia = window.matchMedia;
  const origGetClientRects = HTMLElement.prototype.getClientRects;

  beforeEach(() => {
    // jsdom has no layout; give every element one box so the tab-stop helper sees it as visible.
    HTMLElement.prototype.getClientRects = function () {
      return [{ width: 1, height: 1 }] as unknown as DOMRectList;
    };
  });

  afterEach(() => {
    window.matchMedia = origMatchMedia;
    HTMLElement.prototype.getClientRects = origGetClientRects;
    vi.unstubAllGlobals();
  });

  async function openSheet(isDesktop: boolean, ui: React.ReactElement, dialogName: string) {
    mockMatchMedia(isDesktop);
    render(
      <OverlayStackProvider>
        <button type="button">Background button</button>
        {ui}
      </OverlayStackProvider>
    );
    const dialog = await screen.findByRole("dialog", { name: dialogName });
    // From here on no animation frame runs, so Base UI's deferred guard hand-off never happens.
    vi.stubGlobal("requestAnimationFrame", () => 0);
    return dialog;
  }

  for (const [layout, isDesktop] of [
    ["phone drawer", false],
    ["desktop dialog", true],
  ] as const) {
    it(`${layout}: Tab on the last stop goes to the first stop, and focus never leaves`, async () => {
      const dialog = await openSheet(isDesktop, <Sheet title="Trap" />, "Trap");
      const stops = tabStops(dialog);
      expect(stops.length).toBeGreaterThanOrEqual(2);

      act(() => stops[stops.length - 1].focus());
      pressTab();
      expect(document.activeElement, `after Tab focus was on ${describeActive()}`).toBe(stops[0]);

      for (let i = 0; i < stops.length + 2; i++) {
        pressTab();
        expect(dialog.contains(document.activeElement), `Tab #${i + 2} left the sheet: ${describeActive()}`).toBe(true);
      }
    });

    it(`${layout}: Shift+Tab on the first stop goes to the last stop, and focus never leaves`, async () => {
      const dialog = await openSheet(isDesktop, <Sheet title="Trap" />, "Trap");
      const stops = tabStops(dialog);

      act(() => stops[0].focus());
      pressTab(true);
      expect(document.activeElement, `after Shift+Tab focus was on ${describeActive()}`).toBe(stops[stops.length - 1]);

      for (let i = 0; i < stops.length + 2; i++) {
        pressTab(true);
        expect(dialog.contains(document.activeElement), `Shift+Tab #${i + 2} left the sheet: ${describeActive()}`).toBe(true);
      }
    });

    it(`${layout}: Shift+Tab with the sheet itself focused (touch open) goes to the last stop`, async () => {
      const dialog = await openSheet(isDesktop, <Sheet title="Trap" />, "Trap");
      const stops = tabStops(dialog);

      act(() => dialog.focus());
      expect(document.activeElement).toBe(dialog);
      pressTab(true);
      expect(document.activeElement, `after Shift+Tab focus was on ${describeActive()}`).toBe(stops[stops.length - 1]);
    });

    it(`${layout}: a nested sheet keeps Tab, and the sheet under it does not take focus back`, async () => {
      const nested = await openSheet(
        isDesktop,
        <Sheet title="Parent">
          <Sheet title="Nested" />
        </Sheet>,
        "Nested"
      );
      const stops = tabStops(nested);
      expect(stops.length).toBeGreaterThanOrEqual(2);

      act(() => stops[stops.length - 1].focus());
      pressTab();
      expect(document.activeElement, `after Tab focus was on ${describeActive()}`).toBe(stops[0]);
      for (let i = 0; i < stops.length * 2; i++) {
        pressTab();
        expect(nested.contains(document.activeElement), `Tab #${i + 2} left the nested sheet: ${describeActive()}`).toBe(true);
      }

      act(() => stops[0].focus());
      pressTab(true);
      expect(document.activeElement, `after Shift+Tab focus was on ${describeActive()}`).toBe(stops[stops.length - 1]);
      for (let i = 0; i < stops.length * 2; i++) {
        pressTab(true);
        expect(nested.contains(document.activeElement), `Shift+Tab #${i + 2} left the nested sheet: ${describeActive()}`).toBe(true);
      }
    });
  }
});
