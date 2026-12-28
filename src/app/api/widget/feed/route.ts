import { hasWidgetLogin } from '@/lib/server/widgetLogin';
import { readPlayer } from '@/lib/server/widgetPlayer';
import { bearerKey, feedResponse, readFeedMemory, songAtRest } from '../feedAnswer';
import { refuse } from '../person';
import { inTime, personOfKey, readWidgetSong, saveWidgetSong, secondsToWait, type WidgetSong } from '../store';

/** The feed falls back to the kept song when Spotify takes longer than this. */
const LIVE_WAIT_MS = 2_500;

/** What a widget shows, on the iPhone and on Android. Read only, for one person, with its key in `Authorization`. */
export async function GET(request: Request) {
  try {
    const userId = await personOfKey(bearerKey(request));
    if (!userId) return refuse(401, 'Unknown widget key');
    const wait = await secondsToWait('feed', userId);
    if (wait) return refuse(429, 'Too many calls', wait);

    const memoryWork = readFeedMemory(userId);
    const [kept, hasLogin] = await Promise.all([readWidgetSong(userId), hasWidgetLogin(userId)]);
    let hasButtons = hasLogin;
    let song: WidgetSong | null = kept;
    let nobodyPaused = false;

    if (hasLogin) {
      const live = await inTime(readPlayer(userId, kept, LIVE_WAIT_MS), LIVE_WAIT_MS).catch(
        () => ({ ok: false, reason: 'upstream' }) as const,
      );
      if (live.ok) {
        if (live.player) {
          song = live.player.song;
          await saveWidgetSong(userId, song).catch((error) => console.warn('[Widget] The song was not kept:', error));
        } else {
          song = songAtRest(kept);
          nobodyPaused = live.playsOther === true;
        }
      } else if ('needs' in live && live.needs === 'login') {
        hasButtons = false;
      }
    }

    return feedResponse(song, await memoryWork, hasButtons, { nobodyPaused });
  } catch (error) {
    console.warn('[Widget] The feed did not answer:', error);
    return refuse(503, 'Widgets are not available');
  }
}
