import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TrackActionsMenu } from "../TrackActionsMenu";
import { TrackActionsSheet } from "../TrackActionsSheet";
import { useMobileTrackActionsStore } from "@/store/mobileTrackActionsStore";

const { prepareSongLink } = vi.hoisted(() => ({ prepareSongLink: vi.fn() }));
vi.mock("@/lib/shareSong", async (original) => ({ ...(await original<object>()), prepareSongLink }));

const song = (id: string) => ({ id, name: id, uri: `spotify:track:${id}`, artists: [], album: { images: [] } });
const asked = () => prepareSongLink.mock.calls.map(([track]) => track?.uri);

describe("the link of a shared song is asked for when its menu opens", () => {
  beforeEach(() => {
    prepareSongLink.mockClear();
    useMobileTrackActionsStore.setState({ payload: null });
  });

  it("Now Playing: not for a menu that stays closed, and once for each song while it is open", () => {
    const { rerender } = render(<TrackActionsMenu track={song("a")} />);
    rerender(<TrackActionsMenu track={song("b")} />);
    expect(asked()).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "Track options" }));
    expect(asked()).toEqual(["spotify:track:b"]);
    rerender(<TrackActionsMenu track={song("b")} />);
    expect(asked()).toEqual(["spotify:track:b"]);
    rerender(<TrackActionsMenu track={song("c")} />);
    expect(asked()).toEqual(["spotify:track:b", "spotify:track:c"]);
  });

  it("the song sheet: only when it opens", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TrackActionsSheet onOpenArtist={() => {}} onOpenAlbum={() => {}} />
      </QueryClientProvider>
    );
    expect(asked()).toEqual([]);
    act(() => useMobileTrackActionsStore.getState().openTrackActions({ track: song("d") }));
    expect(asked()).toEqual(["spotify:track:d"]);
    act(() => useMobileTrackActionsStore.getState().closeTrackActions());
    expect(asked()).toEqual(["spotify:track:d"]);
  });
});
