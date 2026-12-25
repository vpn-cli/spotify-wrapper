import { useSpotifyPlayerStore } from "@/store/spotifyStore";

/** 1: the next song, it comes from the right. -1: the previous one, from the left. */
export type SongDirection = 1 | -1;

/** After a press, the song can take a few seconds to change (a slow answer from Spotify). */
const PRESS_LASTS_MS = 5000;
const MOVE_LASTS_MS = 1000;

let pressed: { direction: SongDirection; at: number } | null = null;
let moved: { direction: SongDirection; at: number } | null = null;
let isWatching = false;

/** The Previous and Next buttons say which way the person goes. */
export function noteSkip(direction: SongDirection): void {
  pressed = { direction, at: performance.now() };
}

/** Follows the place in the queue, for a song that changes without a press (its end, a tap on a row, a key). */
export function watchSongDirection(): void {
  if (isWatching) return;
  isWatching = true;
  useSpotifyPlayerStore.subscribe((now, before) => {
    if (now.queue !== before.queue || now.queueIndex === before.queueIndex) return;
    moved = { direction: now.queueIndex > before.queueIndex ? 1 : -1, at: performance.now() };
  });
}

/** The way the last song change went. A song from another list comes in as the next one. */
export function songDirection(): SongDirection {
  const now = performance.now();
  if (pressed && now - pressed.at < PRESS_LASTS_MS) return pressed.direction;
  if (moved && now - moved.at < MOVE_LASTS_MS) return moved.direction;
  return 1;
}
