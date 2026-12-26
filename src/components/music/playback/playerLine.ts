/**
 * Spotify's player needs a live line to Spotify: each next song goes over it. On a weak network (the phone says
 * "online", but nothing comes through) the player signs in again four times, within about 25 seconds. Then it
 * gives up for good and says nothing more. The song plays to the end of what is loaded, and the music stops.
 *
 * Each failed sign-in gives an "authentication_error". After the last one, this connects the player again until
 * Spotify answers with "ready". A connect on a healthy line does no harm.
 */

/** The player's own tries come at most 8 seconds apart. After this silence it has given up. The last wait repeats. */
const NEXT_TRY_MS = [10_000, 20_000, 40_000, 60_000];

/** `isNeeded` is false for a page that nobody sees or hears: its return connects again. */
export function createPlayerLine(connect: () => void, isNeeded: () => boolean) {
  let isCut = false;
  let tries = 0;
  let lastSignAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const waitMs = () => NEXT_TRY_MS[Math.min(tries, NEXT_TRY_MS.length - 1)];
  const plan = () => {
    clearTimeout(timer);
    timer = setTimeout(tryNow, waitMs());
  };
  const tryNow = () => {
    if (!isNeeded()) return;
    tries += 1;
    lastSignAt = Date.now();
    connect();
    plan();
  };

  return {
    onSignInFailed(): void {
      isCut = true;
      lastSignAt = Date.now();
      plan();
    },
    onReady(): void {
      isCut = false;
      tries = 0;
      clearTimeout(timer);
    },
    /** The network or the page is back: no need to wait for the next try. */
    onReturn(): void {
      if (!isCut || Date.now() - lastSignAt < NEXT_TRY_MS[0]) return;
      tries = 0;
      tryNow();
    },
    isCut: (): boolean => isCut,
    stop(): void {
      isCut = false;
      clearTimeout(timer);
    },
  };
}

export type PlayerLine = ReturnType<typeof createPlayerLine>;
