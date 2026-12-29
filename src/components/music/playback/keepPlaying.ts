import { useOtherDevice } from './otherDevice';
import { pausedByPerson } from './playbackHelpers';
import { getNewestTicket, isPlayRequestRunning } from './queueOrder';
import { noteStop } from './stopLog';

/**
 * Music that a lost network stopped goes on by itself when the network is back.
 *
 * Only after a fault: the player says that it could not play, its line to Spotify is cut, or the next song did not
 * start. A pause without a fault is somebody's wish (Pause here, on the lock screen or on another device, a call,
 * another app with sound), and nothing here ends it.
 */

export interface HeardSong {
  uri: string;
  positionMs: number;
  durationMs: number;
}

/** The player often repairs itself in this time. */
const SILENT_MS = 8_000;
/** After this much silence, music out of nothing would only startle. */
const GIVE_UP_MS = 5 * 60_000;
/** A fault belongs to the music that sounded this short time before it. */
const BELONGS_MS = 60_000;
/** The player tells about its sound twice a second. */
const JUST_NOW_MS = 1_500;
const PLAYER_FAULT_MS = 3_000;
const LOOK_MS = 4_000;
/** The waits after a try that brought no sound. After the last one it stops. */
const NEXT_TRY_MS = [10_000, 30_000, 60_000, 60_000];
const END_MS = 2_000;

let heard: (HeardSong & { at: number }) | null = null;
let fault: { at: number; ticket: number } | null = null;
let playerFaultAt = -Infinity;
let tries = 0;
let nextTryAt = 0;
let timer: ReturnType<typeof setInterval> | undefined;
let isLineCut: () => boolean = () => false;
let goOn: ((song: HeardSong) => Promise<void>) | null = null;

export const isAtEnd = (song: HeardSong): boolean => song.durationMs > 0 && song.positionMs >= song.durationMs - END_MS;

function forgetFault(): void {
  fault = null;
  tries = 0;
  nextTryAt = 0;
  clearInterval(timer);
  timer = undefined;
}

/** The music has ended for a good reason. A fault that comes later must not start it, for example in a call. */
function forgetMusic(): void {
  forgetFault();
  heard = null;
}

/** The sound of the player itself, so it is true also when the reports of the player are late. */
export function noteHeard(song: HeardSong): void {
  heard = { ...song, at: Date.now() };
}

export function msSinceSound(): number {
  return heard ? Date.now() - heard.at : Infinity;
}

/** True while music plays, and for the time in which a stop of it can still be repaired. */
export function isMusicWanted(): boolean {
  return msSinceSound() < GIVE_UP_MS && !pausedByPerson.current;
}

/** True when this song has just sounded to its end. The player's reports do not always show that. */
export function hasHeardTheEnd(uri: string | null | undefined): boolean {
  return Boolean(heard && uri && heard.uri === uri && isAtEnd(heard) && msSinceSound() < SILENT_MS);
}

/**
 * True while a fault waits for its repair: the music is silent, or the line is away and the song only plays
 * on from what is loaded. A new start by the app itself would fail then. A fault after which the music plays
 * again, with a line, waits for nothing.
 */
export const isRepairWaiting = (): boolean =>
  fault !== null && (msSinceSound() > JUST_NOW_MS || navigator.onLine === false || isLineCut());

/**
 * A start by the app itself did not play: it failed, or it was taken back. It was no wish of the person, so
 * a repair that waited right before it goes on, as if that start had never been. `ticket` is the ticket of
 * that start.
 */
export function noteOwnStartLost(ticket: number): void {
  if (fault && fault.ticket === ticket - 1 && getNewestTicket() === ticket) fault.ticket = ticket;
}

export function noteFault(isFromPlayer = false): void {
  if (isFromPlayer) playerFaultAt = Date.now();
  if (fault) {
    fault.at = Date.now();
    return;
  }
  if (msSinceSound() > BELONGS_MS || pausedByPerson.current) return;
  fault = { at: Date.now(), ticket: getNewestTicket() };
  timer = setInterval(() => void look(), LOOK_MS);
}

/** The player says "paused". Right out of the sound and without a fault of the player, that was a wish. */
export function noteOwnPause(): void {
  if (!heard || msSinceSound() > JUST_NOW_MS || isAtEnd(heard)) return;
  if (Date.now() - playerFaultAt < PLAYER_FAULT_MS) return;
  if (!pausedByPerson.current) noteStop('paused', heard);
  forgetMusic();
}

/** Another device has the song now. */
export function noteTakenAway(): void {
  if (msSinceSound() < SILENT_MS) noteStop('other device', heard);
  forgetMusic();
}

async function look(): Promise<void> {
  if (!fault || !heard) return forgetFault();
  const silentFor = msSinceSound();
  if (silentFor < SILENT_MS) {
    if (Date.now() - fault.at > BELONGS_MS) forgetFault();
    return;
  }
  const isOver =
    silentFor > GIVE_UP_MS ||
    tries >= NEXT_TRY_MS.length ||
    pausedByPerson.current ||
    useOtherDevice.getState().device !== null ||
    getNewestTicket() !== fault.ticket; // Somebody has started a song since.
  if (isOver) return forgetFault();
  if (tries === 0 && nextTryAt === 0) {
    noteStop('silent', heard);
    nextTryAt = 1;
  }
  if (!goOn || navigator.onLine === false || isLineCut() || isPlayRequestRunning() || Date.now() < nextTryAt) return;

  nextTryAt = Date.now() + NEXT_TRY_MS[tries];
  tries += 1;
  noteStop('goes on', heard);
  const start = goOn({ uri: heard.uri, positionMs: heard.positionMs, durationMs: heard.durationMs });
  fault.ticket = getNewestTicket();
  await start.catch(() => {});
}

/** `start` plays the song from that place, or the next one when it was over. */
export function setGoOn(start: ((song: HeardSong) => Promise<void>) | null): void {
  goOn = start;
}

export function setLineCheck(check: () => boolean): void {
  isLineCut = check;
}

export function resetKeepPlaying(): void {
  forgetMusic();
  playerFaultAt = -Infinity;
}
