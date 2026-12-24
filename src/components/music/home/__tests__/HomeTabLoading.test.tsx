import React from "react";
import { act, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { HomeTab } from "../HomeTab";

const login = vi.hoisted(() => ({ answer: (_session: { accessToken: string; expiresAt: number }) => {} }));
vi.mock("@/lib/spotifyClient", () => ({
  getSpotifySession: () => new Promise((resolve) => { login.answer = resolve; }),
  getLastSessionFailureReason: () => "none",
  proxyFetch: async () => ({ items: [], total: 0, next: null }),
}));
vi.mock("../HeroSlideshow", () => ({ HeroSlideshow: () => null }));

it("Home says that nothing was played only after Spotify said so", async () => {
  const props = new Proxy({}, { get: () => () => {} }) as React.ComponentProps<typeof HomeTab>;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HomeTab {...props} onNavigate={() => {}} />
    </QueryClientProvider>
  );
  await act(async () => {});
  expect(screen.queryByText(/Nothing here yet/)).toBeNull();
  expect(screen.getByText("Loading your recent songs")).toBeTruthy();
  expect(screen.getByText("Loading your playlists")).toBeTruthy();

  await act(async () => login.answer({ accessToken: "token", expiresAt: 0 }));
  expect(await screen.findByText(/Nothing here yet/)).toBeTruthy();
});
