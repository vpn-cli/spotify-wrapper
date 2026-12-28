import { after, NextResponse } from 'next/server';
import { memoryOfTheDay } from './memoryOfTheDay';
import { inTime, type WidgetMemory, type WidgetSong } from './store';

/** The song does not wait longer than this for the memory. */
const MEMORY_WAIT_MS = 2_000;

export const bearerKey = (request: Request) => /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? '';

/** Starts the memory lookup; a slow memory goes on after the answer so it is ready at the next look. */
export function readFeedMemory(userId: string): Promise<WidgetMemory | null> {
  const ofTheDay = memoryOfTheDay(userId);
  after(() => ofTheDay);
  return inTime(ofTheDay, MEMORY_WAIT_MS).catch(() => null);
}

/** Spotify shows no song now. The kept one was stopped, or it ran out: then its end is past, and nobody paused it. */
export const songAtRest = (kept: WidgetSong | null, wasLeft = kept?.wasLeft): WidgetSong | null =>
  kept && Date.parse(kept.endsAt) > Date.now() ? { ...kept, isPlaying: false, wasLeft } : kept;

/** The same answer for the feed and for a button. `buttons` is there only when they work: a widget without it has none. */
export function feedResponse(song: WidgetSong | null, memory: WidgetMemory | null, hasButtons: boolean, more: { unsure?: true } = {}): NextResponse {
  const headers = { 'Cache-Control': 'no-store' };
  const buttons = hasButtons ? { buttons: 'on' } : {};
  if (!song) return NextResponse.json({ v: 1, state: 'nothing', memory, ...buttons, ...more }, { headers });
  const { colour, isPlaying, wasLeft, ...shown } = song;
  const state = isPlaying && Date.parse(song.endsAt) > Date.now() ? 'playing' : 'last';
  // A song that ran out was not paused: nobody looked, or it rests at its end.
  const paused = !isPlaying && !wasLeft && Date.parse(song.heardAt) < Date.parse(song.endsAt) ? { paused: true } : {};
  return NextResponse.json({ v: 1, state, ...paused, colour, song: shown, memory, ...buttons, ...more }, { headers });
}
