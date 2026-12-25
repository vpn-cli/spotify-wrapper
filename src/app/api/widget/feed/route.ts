import { after, NextResponse } from 'next/server';
import { memoryOfTheDay } from '../memoryOfTheDay';
import { refuse } from '../person';
import { inTime, personOfKey, readWidgetSong, secondsToWait } from '../store';

/** The song does not wait longer than this for the memory. */
const MEMORY_WAIT_MS = 2_000;

/** What a widget shows, on the iPhone and on Android. Read only, for one person, with its key in `Authorization`. */
export async function GET(request: Request) {
  try {
    const key = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? '';
    const userId = await personOfKey(key);
    if (!userId) return refuse(401, 'Unknown widget key');
    const wait = await secondsToWait('feed', userId);
    if (wait) return refuse(429, 'Too many calls', wait);

    // A slow memory goes on after the answer. Then it is there at the next look.
    const ofTheDay = memoryOfTheDay(userId);
    after(() => ofTheDay);
    const [song, memory] = await Promise.all([readWidgetSong(userId), inTime(ofTheDay, MEMORY_WAIT_MS).catch(() => null)]);
    const headers = { 'Cache-Control': 'no-store' };
    if (!song) return NextResponse.json({ v: 1, state: 'nothing', memory }, { headers });
    const { colour, isPlaying, ...shown } = song;
    const state = isPlaying && Date.parse(song.endsAt) > Date.now() ? 'playing' : 'last';
    return NextResponse.json({ v: 1, state, colour, song: shown, memory }, { headers });
  } catch (error) {
    console.warn('[Widget] The feed did not answer:', error);
    return refuse(503, 'Widgets are not available');
  }
}
