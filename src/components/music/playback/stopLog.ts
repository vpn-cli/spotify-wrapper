/**
 * The last stops of the music that nobody asked for here, kept on this phone only. The page /stops shows them in
 * words, so that a person can tell why the music stopped without a computer next to the phone.
 */

export type StopKind = 'paused' | 'other device' | 'silent' | 'goes on' | 'line cut' | 'line back';

export interface StopNote {
  at: number;
  kind: StopKind;
  /** Seconds into the song. */
  second?: number;
  isOnline: boolean;
  isHidden: boolean;
}

const KEY = 'kawaii_stops';
const MAX_NOTES = 40;

export function readStops(): StopNote[] {
  try {
    const notes: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(notes) ? notes : [];
  } catch {
    return [];
  }
}

export function noteStop(kind: StopKind, song?: { positionMs: number } | null): void {
  const note: StopNote = {
    at: Date.now(),
    kind,
    ...(song ? { second: Math.round(song.positionMs / 1000) } : {}),
    isOnline: navigator.onLine !== false,
    isHidden: document.hidden,
  };
  try {
    localStorage.setItem(KEY, JSON.stringify([...readStops(), note].slice(-MAX_NOTES)));
  } catch {
    // Private mode. The music matters more than the notes.
  }
}
