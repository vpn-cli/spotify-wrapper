import { after, NextResponse } from 'next/server';
import { PHONE_WAITS_MS, press, type PlayerNeeds, type WidgetAction } from '@/lib/server/widgetPlayer';
import { bearerKey, feedResponse, readFeedMemory, songAtRest } from '../feedAnswer';
import { refuse } from '../person';
import { inTime, personOfKey, readWidgetSong, saveWidgetSong, secondsToWait, type WidgetSong } from '../store';

const MAX_BODY_CHARS = 200;
/** The phone waits for the answer, not for the store: a tenth of its time, 1.5 of 15 seconds. */
const SAVE_PART = 0.1;
const ACTIONS: ReadonlySet<string> = new Set<WidgetAction>(['pause', 'play', 'next', 'back']);
const NEEDS_ERROR: Record<PlayerNeeds, string> = {
  login: 'Connect your Spotify account for widget buttons',
  player: 'Open Spotify and play something first',
  premium: 'Spotify Premium is needed for widget buttons',
};

/** `tap` is the number of the tap, `waits` the seconds that the phone waits. The older widget scripts send neither. */
function tapOf(raw: string): { action: WidgetAction; tapId: string | null; phoneWaitsMs: number } | null {
  if (raw.length > MAX_BODY_CHARS) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const { do: action, tap, waits } = parsed as Record<string, unknown>;
    if (typeof action !== 'string' || !ACTIONS.has(action)) return null;
    return {
      action: action as WidgetAction,
      tapId: typeof tap === 'string' && /^[\w-]{8,40}$/.test(tap) ? tap : null,
      phoneWaitsMs: typeof waits === 'number' && waits >= 1 ? Math.min(waits * 1000, PHONE_WAITS_MS) : PHONE_WAITS_MS,
    };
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

    const tap = tapOf(await request.text());
    if (!tap) return refuse(400, 'Bad button');

    const memoryWork = readFeedMemory(userId); // beside the press: a slow memory does not make the answer late
    const result = await press(userId, tap.action, startedAt, tap);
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

    const keep = async (song: WidgetSong) => {
      const work = saveWidgetSong(userId, song).catch((error) => console.warn('[Widget] The song was not kept:', error));
      after(() => work); // a slow store ends its work after the answer
      await inTime(work, tap.phoneWaitsMs * SAVE_PART).catch(() => undefined);
    };
    const lastKnown = async () => songAtRest(await readWidgetSong(userId).catch(() => null));
    const shown = result.song ?? (await lastKnown());
    // An old song that nobody is sure about is not news: it is not kept.
    const [memory] = await Promise.all([memoryWork, result.song && !result.unsure ? keep(result.song) : null]);
    const nobodyPaused = !result.song && tap.action !== 'pause';
    return feedResponse(shown, memory, true, { nobodyPaused, ...(result.unsure ? { unsure: true } : {}) });
  } catch (error) {
    console.warn('[Widget] The control did not answer:', error);
    return refuse(503, 'Widgets are not available');
  }
}
