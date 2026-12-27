"use client";

import { useEffect, useRef } from "react";
import { getSharedPositionMs, subscribeToClockJumps } from "@/components/music/playback/playbackClock";
import { pickImage } from "@/lib/spotify/images";
import { askWithLogin } from "@/lib/askWithLogin";
import { useSpotifyPlayerStore } from "@/store/spotifyStore";
import { useWidgetSetup } from "./widgetSetup";

/** Skips do not count, and by now the colours of the cover are on the page. */
const SETTLE_MS = 3000;
/** After a lost connection or a busy server. Then only the network that comes back, or a new song, tries again. */
const RETRY_MS = [5_000, 20_000, 60_000];
/** A lost network can leave a call open for minutes. */
const TIMEOUT_MS = 10_000;
/** The widget counts the time in the song by itself. It hears of a seek or a repeat, not of a small correction. */
const JUMP_MS = 4_000;
/** The widgets draw a cover up to 100 points wide, with 3 pixels in a point: the 300 pixel cover, not the 640. */
const COVER_PX = 150;

/**
 * Tells the server which song plays, for the person's own widget: once for each song, pause, play and seek.
 * The server answers when the person has no widget. Then the page stops asking until it opens again, or
 * until a widget is made here.
 */
export function useWidgetSong() {
  const track = useSpotifyPlayerStore((s) => s.currentTrack);
  const isPaused = useSpotifyPlayerStore((s) => s.isPaused);
  const duration = useSpotifyPlayerStore((s) => s.duration);
  const keysMade = useWidgetSetup((s) => s.keysMade);
  const withoutWidgetAt = useRef(-1);

  useEffect(() => {
    if (!track?.id || !(duration > 0)) return;
    let timer: ReturnType<typeof setTimeout>;
    let call: AbortController | null = null;
    let tries = 0;
    let isWaiting = false; // for another try
    let isOver = false;
    let toldStart: number | null = null; // when the song began, as the widget has it

    const send = async () => {
      isWaiting = false;
      clearTimeout(timer);
      if (withoutWidgetAt.current === keysMade) return;
      call?.abort();
      const mine = (call = new AbortController());
      const limit = setTimeout(() => mine.abort(), TIMEOUT_MS);
      let askedToWaitMs = 0;
      try {
        const answer = await askWithLogin(() => {
          const positionMs = getSharedPositionMs(); // a second call, after a new login, comes later
          toldStart = Date.now() - positionMs;
          return fetch("/api/widget/song", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            keepalive: true,
            signal: mine.signal,
            body: JSON.stringify({
              id: track.id,
              title: track.name,
              artist: track.artists?.map((artist: { name: string }) => artist.name).join(", "),
              cover: pickImage(track.album?.images, COVER_PX),
              colour: getComputedStyle(document.documentElement).getPropertyValue("--color-vibrant").trim(),
              durationMs: duration,
              positionMs,
              isPlaying: !isPaused,
            }),
          });
        });
        if (answer.ok) {
          if (!(await answer.json()).hasWidget) withoutWidgetAt.current = keysMade;
          return;
        }
        if (answer.status !== 429 && answer.status < 500) return; // the same call gets the same answer
        askedToWaitMs = (Number(answer.headers.get("Retry-After")) || 0) * 1000;
      } catch {
        // No connection, or no answer in time.
      } finally {
        clearTimeout(limit);
      }
      if (isOver || call !== mine) return;
      isWaiting = true;
      if (tries >= RETRY_MS.length) return;
      clearTimeout(timer); // a seek during this call waits for the same try
      timer = setTimeout(send, Math.max(RETRY_MS[tries++], askedToWaitMs));
    };
    const onOnline = () => {
      if (!isWaiting) return;
      clearTimeout(timer);
      tries = 0;
      void send();
    };

    const onJump = () => {
      if (isPaused || toldStart === null || Math.abs(Date.now() - getSharedPositionMs() - toldStart) < JUMP_MS) return;
      clearTimeout(timer);
      timer = setTimeout(send, SETTLE_MS);
    };

    timer = setTimeout(send, SETTLE_MS);
    const stopJumps = subscribeToClockJumps(onJump);
    window.addEventListener("online", onOnline);
    return () => {
      isOver = true;
      clearTimeout(timer);
      stopJumps();
      call?.abort(); // an old song must not arrive after the new one
      window.removeEventListener("online", onOnline);
    };
  }, [track, isPaused, duration, keysMade]);
}
