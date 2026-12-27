import { NextResponse } from 'next/server';
import { press, type PlayerNeeds, type WidgetAction } from '@/lib/server/widgetPlayer';
import { bearerKey, feedResponse, readFeedMemory } from '../feedAnswer';
import { refuse } from '../person';
import { inTime, personOfKey, readWidgetSong, saveWidgetSong, secondsToWait, type WidgetSong } from '../store';

const MAX_BODY_CHARS = 200;
/** The phone waits for the answer, not for the store. */
const SAVE_WAIT_MS = 1_500;
const ACTIONS: ReadonlySet<string> = new Set<WidgetAction>(['pause', 'play', 'next', 'back']);
const NEEDS_ERROR: Record<PlayerNeeds, string> = {
  login: 'Connect your Spotify account for widget buttons',
  player: 'Open Spotify and play something first',
  premium: 'Spotify Premium is needed for widget buttons',
};

function actionOf(raw: string): WidgetAction | null {
  if (raw.length > MAX_BODY_CHARS) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const action = (parsed as Record<string, unknown>).do;
    return typeof action === 'string' && ACTIONS.has(action) ? (action as WidgetAction) : null;
  } catch {
    return null;
  }
}

/** Handles pause, play, next, and back from the Home Screen widget. */
export async function POST(request: Request) {
  const startedAt = Date.now();
  try {
    const userId = await personOfKey(bearerKey(request));
    if (!userId) return refuse(401, 'Unknown widget key');
    const wait = await secondsToWait('control', userId);
    if (wait) return refuse(429, 'Too many calls', wait);

    const action = actionOf(await request.text());
    if (!action) return refuse(400, 'Bad button');

    const result = await press(userId, action, startedAt);
    if (!result.ok) {
      if ('needs' in result) {
        return NextResponse.json(
          { error: NEEDS_ERROR[result.needs], needs: result.needs },
          { status: 409, headers: { 'Cache-Control': 'no-store' } },
        );
      }
      if ('waitSec' in result) return refuse(429, 'Too many calls', result.waitSec);
      return refuse(503, 'Spotify did not answer');
    }

    const memoryWork = readFeedMemory(userId);
    const keep = async (song: WidgetSong) => {
      const work = inTime(saveWidgetSong(userId, song), SAVE_WAIT_MS);
      await work.catch((error) => console.warn('[Widget] The song was not kept:', error));
    };
    const lastKnown = async () => {
      const kept = await readWidgetSong(userId).catch(() => null);
      return kept ? { ...kept, isPlaying: false } : null;
    };
    const shown = result.song ?? (await lastKnown());
    // An old song that nobody is sure about is not news: it is not kept.
    const [memory] = await Promise.all([memoryWork, result.song && !result.unsure ? keep(result.song) : null]);
    return feedResponse(shown, memory, true, result.unsure ? { unsure: true } : {});
  } catch (error) {
    console.warn('[Widget] The control did not answer:', error);
    return refuse(503, 'Widgets are not available');
  }
}
