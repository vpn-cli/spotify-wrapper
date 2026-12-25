/**
 * After a lost network, Spotify's player signs in again, and until that is done it reports no change at all.
 * A song that starts in that gap plays on without a word: the screen keeps the old song, most often paused, and
 * `getCurrentState()` gives that old song too. Only the player's `progress` event still follows the sound.
 *
 * So this compares the two. When the sound does not fit the last report, a seek to the place where the sound is
 * already makes the player report again.
 */

/** A report and the sound are never exactly equal. More than this is another song, a pause that ended or a stall. */
const TOLERANCE_MS = 2500;
/** Sound moves on by the time that passed. A bigger step is a seek, not sound. */
const STEP_SLACK_MS = 1000;
/** The player often corrects itself in the first second of a song. */
const STALE_FOR_MS = 1500;
/** The waits after a seek that got no report, because the player was still signing in. The last one repeats. */
const NEXT_TRY_MS = [3_000, 6_000, 15_000, 30_000];
/** A report within this time after the seek is the answer to it. */
const ANSWER_MS = 2000;

interface PlayerReport {
  position: number;
  paused: boolean;
}

interface StaleReportWatchOptions {
  /** Moves the player to this time. The sound is there already, so it is hardly heard. */
  seek: (positionMs: number) => void;
  /** The same song goes on, but it stood still for a moment: only the clock on screen is ahead. */
  onLate: (positionMs: number) => void;
  /** True while a tapped song is on its way. The player still plays the old one then, and that is right. */
  isWaitingForSong: () => boolean;
}

export function createStaleReportWatch({ seek, onLate, isWaitingForSong }: StaleReportWatchOptions) {
  let report: (PlayerReport & { at: number }) | null = null;
  let sound: { position: number; at: number } | null = null;
  let isSameSong = true;
  let wrongSince: number | null = null;
  let tries = 0;
  let lastTryAt = -Infinity;
  let isAnswerDue = false;

  const soundNow = (now: number) => (sound ? sound.position + now - sound.at : 0);

  return {
    /** Every report goes through here. The first one after a seek can say 0:00, so it gets the time of the sound. */
    onReport<T extends PlayerReport>(state: T): T {
      const now = Date.now();
      const isAnswer = isAnswerDue && now - lastTryAt < ANSWER_MS && !state.paused && !isWaitingForSong();
      isAnswerDue = false;
      const corrected = isAnswer ? { ...state, position: soundNow(now) } : state;
      report = { position: corrected.position, paused: corrected.paused, at: now };
      isSameSong = true;
      wrongSince = null;
      return corrected;
    },

    /** The player sends this about twice a second while there is sound. */
    onProgress(event: { position?: number } | null | undefined): void {
      const position = event?.position;
      if (typeof position !== 'number') return;
      const now = Date.now();
      const step = sound ? position - sound.position : 0;
      const isJump = sound !== null && (step < 0 || step > now - sound.at + STEP_SLACK_MS);
      if (isJump) isSameSong = false;
      sound = { position, at: now };

      if (isWaitingForSong()) {
        wrongSince = null;
        return;
      }
      if (report && !report.paused && Math.abs(report.position + now - report.at - position) < TOLERANCE_MS) {
        wrongSince = null;
        tries = 0;
        return;
      }
      // A seek in a paused song gives an event too. Only a sound that moves on counts.
      if (wrongSince === null || isJump || step === 0) wrongSince = now;
      if (now - wrongSince < STALE_FOR_MS) return;

      if (report && !report.paused && isSameSong) {
        onLate(position);
        return;
      }
      if (tries > 0 && now - lastTryAt < NEXT_TRY_MS[Math.min(tries, NEXT_TRY_MS.length) - 1]) return;
      tries += 1;
      lastTryAt = now;
      isAnswerDue = true;
      seek(position);
    },
  };
}
