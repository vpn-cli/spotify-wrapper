import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const proxyFetch = vi.fn();
vi.mock("@/lib/spotifyClient", () => ({
  proxyFetch: (...args: unknown[]) => proxyFetch(...args),
  getSpotifySession: vi.fn().mockResolvedValue({ accessToken: "token" }),
  getLastSessionFailureReason: () => null,
}));

import { useSpotifyMutations } from "@/hooks/useSpotify";
import { savedSongKey } from "../songLikes";

const SONG = "song-1";
type Answer = { resolve: () => void; reject: (e: Error) => void };

describe("Liked Songs: the app shows the change at once", () => {
  let client: QueryClient;
  let answers: Answer[];
  let renders: number;
  const saved = () => client.getQueryData(savedSongKey(SONG));
  const sent = () => proxyFetch.mock.calls.map(([, init]) => init.method);

  const setup = (isSaved: boolean) => {
    client.setQueryData(savedSongKey(SONG), isSaved);
    const { result } = renderHook(
      () => {
        renders++;
        return useSpotifyMutations().toggleSave;
      },
      { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> }
    );
    renders = 0;
    return result.current;
  };

  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    answers = [];
    renders = 0;
    proxyFetch.mockReset().mockImplementation(
      () => new Promise<void>((resolve, reject) => answers.push({ resolve, reject }))
    );
  });

  it("the list of liked songs is out of date after a like, so it loads again when it opens", async () => {
    const list = ["spotify", "likedTracks", 0, 50];
    client.setQueryData(list, { tracks: [] });
    const likes = setup(false);
    let done!: Promise<unknown>;
    act(() => {
      done = likes.mutateAsync({ trackId: SONG, isSaved: false });
    });
    expect(client.getQueryState(list)?.isInvalidated).toBe(false);
    await act(async () => {
      answers[0].resolve();
      await done;
    });
    expect(client.getQueryState(list)?.isInvalidated).toBe(true);
  });

  it("is liked before Spotify answers, and does not draw the owner of the hook again", async () => {
    const likes = setup(false);
    let done!: Promise<unknown>;
    act(() => {
      done = likes.mutateAsync({ trackId: SONG, isSaved: false });
    });
    expect(saved()).toBe(true);
    expect(sent()).toEqual(["PUT"]);
    await act(async () => {
      answers[0].resolve();
      await done;
    });
    expect(saved()).toBe(true);
    expect(renders).toBe(0);
  });

  it("asks Spotify again after a refusal when the status was not known yet, and does not guess", async () => {
    const likes = setup(false);
    client.removeQueries({ queryKey: savedSongKey(SONG) });
    const done = likes.mutateAsync({ trackId: SONG, isSaved: false });
    expect(saved()).toBe(true);
    answers[0].reject(new Error("no"));
    await expect(done).rejects.toThrow("no");
    expect(saved()).toBeUndefined();
  });

  it("goes back and tells the caller when Spotify refuses", async () => {
    const likes = setup(false);
    const done = likes.mutateAsync({ trackId: SONG, isSaved: false });
    expect(saved()).toBe(true);
    answers[0].reject(new Error("no"));
    await expect(done).rejects.toThrow("no");
    expect(saved()).toBe(false);
  });

  it("a double tap sends one request after the other and ends as it began", async () => {
    const likes = setup(false);
    const first = likes.mutateAsync({ trackId: SONG, isSaved: false });
    const second = likes.mutateAsync({ trackId: SONG, isSaved: true });
    expect(saved()).toBe(false);
    expect(sent()).toEqual(["PUT"]);
    answers[0].resolve();
    await waitFor(() => expect(sent()).toEqual(["PUT", "DELETE"]));
    expect(saved()).toBe(false);
    answers[1].resolve();
    await Promise.all([first, second]);
    expect(saved()).toBe(false);
  });

  it("three fast taps need one request", async () => {
    const likes = setup(false);
    likes.mutate({ trackId: SONG, isSaved: false });
    likes.mutate({ trackId: SONG, isSaved: true });
    const last = likes.mutateAsync({ trackId: SONG, isSaved: false });
    answers[0].resolve();
    await last;
    expect(sent()).toEqual(["PUT"]);
    expect(saved()).toBe(true);
  });

  it("a refused like that was already taken back gives no error", async () => {
    const likes = setup(false);
    const onError = vi.fn();
    likes.mutate({ trackId: SONG, isSaved: false }, { onError });
    const back = likes.mutateAsync({ trackId: SONG, isSaved: true });
    answers[0].reject(new Error("no"));
    await back;
    expect(onError).not.toHaveBeenCalled();
    expect(saved()).toBe(false);
  });

  it("a status answer that was on its way does not put the old state back", async () => {
    const likes = setup(false);
    let answerStatus!: (v: boolean) => void;
    void client
      .fetchQuery({ queryKey: savedSongKey(SONG), queryFn: () => new Promise<boolean>((r) => (answerStatus = r)), staleTime: 0 })
      .catch(() => {});
    await waitFor(() => expect(answerStatus).toBeTypeOf("function"));
    const done = likes.mutateAsync({ trackId: SONG, isSaved: false });
    answerStatus(false);
    answers[0].resolve();
    await done;
    expect(saved()).toBe(true);
  });
});
