import { getFreshToken, getLastSessionFailureReason, getSpotifySession } from './spotifyClient';

/**
 * A login lasts one hour, and a song must not stop when it ends. Two things look after that:
 *
 * 1. The page renews the login in good time, while the music plays.
 * 2. Spotify's player asks this page for the login and waits for the answer without an end. Until it gets one,
 *    it sends nothing more to Spotify, so no next song starts. A lost network must therefore only make the
 *    answer late. "No answer" would stop the player until the page is loaded again.
 */

/** The server renews a login that has less than ten minutes left. This is a little later, so it always does. */
const RENEW_BEFORE_END_MS = 9 * 60_000;
/** When the server could not renew it, and gave the old one back. */
const RENEW_AGAIN_MS = 60_000;
/** The waits while there is no answer. The last one repeats. */
const NEXT_TRY_MS = [1_000, 2_000, 4_000, 8_000, 15_000, 30_000];

/** Waits, but not longer than until the network or the page comes back. */
function waitOrReturn(ms: number): Promise<void> {
  return new Promise((done) => {
    const end = () => {
      clearTimeout(timer);
      window.removeEventListener('online', end);
      document.removeEventListener('visibilitychange', end);
      done();
    };
    const timer = setTimeout(end, ms);
    window.addEventListener('online', end);
    document.addEventListener('visibilitychange', end);
  });
}

/** Asks again until there is an answer. `null`: the login is really over, or nobody wants the answer any more. */
async function askUntilAnswer<T>(ask: () => Promise<T | null>, isWanted: () => boolean): Promise<T | null> {
  for (let round = 0; isWanted(); round++) {
    const answer = await ask();
    if (answer) return answer;
    if (getLastSessionFailureReason() !== 'unavailable') return null;
    await waitOrReturn(NEXT_TRY_MS[Math.min(round, NEXT_TRY_MS.length - 1)]);
  }
  return null;
}

/** The login for Spotify's player. It can come late, but it comes. */
export function tokenForPlayer(isWanted: () => boolean): Promise<string | null> {
  return askUntilAnswer(() => getFreshToken(), isWanted);
}

/** Renews the login before it ends, while the page is on screen or plays. Gives the function that stops it. */
export function keepLoginFresh(expiresAt: number | undefined, isPlaying: () => boolean): () => void {
  if (!expiresAt) return () => {};
  let isOn = true;
  let isAsking = false;
  let dueAt = expiresAt - RENEW_BEFORE_END_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const plan = () => {
    clearTimeout(timer);
    if (isOn) timer = setTimeout(renew, Math.max(0, dueAt - Date.now()));
  };
  const renew = async () => {
    // A page that nobody sees or hears needs no login. The return to it looks again.
    if (isAsking || Date.now() < dueAt || (document.hidden && !isPlaying())) return;
    isAsking = true;
    const session = await askUntilAnswer(() => getSpotifySession({ silent: true }), () => isOn);
    isAsking = false;
    if (!session) return;
    dueAt = Math.max(session.expiresAt - RENEW_BEFORE_END_MS, Date.now() + RENEW_AGAIN_MS);
    plan();
  };
  const onReturn = () => void renew();

  document.addEventListener('visibilitychange', onReturn);
  plan();
  return () => {
    isOn = false;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onReturn);
  };
}
