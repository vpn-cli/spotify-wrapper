import { NextResponse } from 'next/server';
import { memoryOfTheDay } from '../memoryOfTheDay';
import { refuse } from '../person';
import { personOfKey, readWidgetSong, secondsToWait } from '../store';

/** What a widget shows, on the iPhone and on Android. Read only, for one person, with its key in `Authorization`. */
export async function GET(request: Request) {
  try {
    const key = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? '';
    const userId = await personOfKey(key);
    if (!userId) return refuse(401, 'Unknown widget key');
    const wait = await secondsToWait('feed', userId);
    if (wait) return refuse(429, 'Too many calls', wait);

    const [song, memory] = await Promise.all([readWidgetSong(userId), memoryOfTheDay(userId)]);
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
