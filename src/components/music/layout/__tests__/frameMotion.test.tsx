import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MobileBottomNav } from "../MobileBottomNav";
import { PlayerSidebar } from "../PlayerSidebar";

vi.mock("@/hooks/useSpotify", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/useSpotify")>()),
  usePlaylists: () => ({ data: [] }),
}));

const sidebar = (activeTab: string) => (
  <PlayerSidebar activeTab={activeTab} onNavigate={vi.fn()} onOpenPlaylist={vi.fn()} onCreatePlaylist={vi.fn()} />
);
const bottomNav = (activeTab: string) => (
  <MobileBottomNav activeTab={activeTab} onNavigate={vi.fn()} onOpenPlaylist={vi.fn()} onCreatePlaylist={vi.fn()} />
);

describe("the sidebar's gliding sticker", () => {
  it("lies under the open page, and fades out in its place when none of the pages is open", () => {
    const { rerender } = render(sidebar("mix"));
    const pill = screen.getByTestId("sidebar-pill");
    expect(pill.style.transform).toContain("2 *");
    rerender(sidebar("library"));
    expect(pill.style.transform).toContain("4 *");
    expect(pill.style.opacity).toBe("1");
    rerender(sidebar("search"));
    expect(pill.style.transform).toContain("4 *");
    expect(pill.style.opacity).toBe("0");
  });

  it("makes the picked sticker hop, but not the one that is open at the start", () => {
    const { rerender } = render(sidebar("home"));
    const item = (name: string) => screen.getByRole("button", { name });
    expect(item("Home").className).not.toContain("mw-side-arrived");
    rerender(sidebar("mix"));
    expect(item("Mix").className).toContain("mw-side-arrived");
    expect(item("Home").className).not.toContain("mw-side-arrived");
  });
});

describe("the phone's bottom bar", () => {
  it("has the same hop for a picked tab", () => {
    const { container, rerender } = render(bottomNav("home"));
    expect(container.querySelector(".mw-tab-hop")).toBeNull();
    rerender(bottomNav("mix"));
    expect(container.querySelector('[data-nav-tab="mix"] .mw-tab-hop')).not.toBeNull();
    expect(container.querySelectorAll(".mw-tab-hop")).toHaveLength(1);
  });

  it("offers the install in More, between the playlists and Logout", async () => {
    render(bottomNav("home"));
    fireEvent.click(screen.getByRole("button", { name: /More/i }));
    const install = await screen.findByRole("button", { name: /Install punkrose/i });
    const logout = screen.getByRole("button", { name: /Logout/i });
    expect(install.compareDocumentPosition(logout) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(install);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Explore & Library/i })).toBeNull());
  });
});
