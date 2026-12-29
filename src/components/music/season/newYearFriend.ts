import { create } from 'zustand';
import { askWithLogin } from '@/lib/askWithLogin';
import { getLastSessionFailureReason } from '@/lib/spotifyClient';

/** A friend in another country, for the small card on this phone. */
export interface FarFriend {
  name: string;
  /** Such as "Japan". */
  place: string;
  /** Such as "Asia/Tokyo". */
  zone: string;
}
/** Without a zone it is the person who holds this phone. */
type NewYearFriend = FarFriend | { name: string };

/** `undefined` until the server has answered. */
export const useNewYearFriend = create<{ friend: NewYearFriend | null | undefined }>(() => ({ friend: undefined }));

/** The sticker of the friend. It shows only where the name of the friend shows. */
export const FRIEND_STICKER = '/stickers/friend/bunny-dance.webp';

/** The name for the greeting on this phone, or nothing. */
export const useOwnName = () => useNewYearFriend((s) => (s.friend && !('zone' in s.friend) ? s.friend.name : null));

const RETRY_MS = 60_000;

/** Only an answer of the right shape gives a name. Anything else is "nobody", so a wrong answer cannot break the page. */
function friendFrom(answer: unknown): NewYearFriend | null {
  const friend = answer && typeof answer === 'object' ? (answer as { friend?: unknown }).friend : null;
  if (!friend || typeof friend !== 'object') return null;
  const { name, place, zone } = friend as Record<string, unknown>;
  if (typeof name !== 'string' || !name) return null;
  return typeof place === 'string' && typeof zone === 'string' ? { name, place, zone } : { name };
}

/** Asks the server once whom to greet. Without a network it asks again each minute. */
export function askForFriend(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isStopped = false;
  const ask = async () => {
    if (useNewYearFriend.getState().friend !== undefined) return;
    try {
      const answer = await askWithLogin(() => fetch('/api/new-year'));
      if (answer.ok) {
        const friend = friendFrom(await answer.json());
        // Her dance is one large picture. It loads now, so that it is there at midnight, also on a slow network.
        if (friend && typeof Image !== 'undefined') new Image().src = FRIEND_STICKER;
        return useNewYearFriend.setState({ friend });
      }
      // Nobody is logged in: the page loads again after a login. A login that only could not be renewed now is still there.
      const isLoggedOut = answer.status === 401 && getLastSessionFailureReason() !== 'unavailable';
      if (isLoggedOut || answer.status === 403) return;
    } catch {
      // No network. The show works without a name too.
    }
    if (!isStopped) timer = setTimeout(ask, RETRY_MS);
  };
  void ask();
  return () => {
    isStopped = true;
    clearTimeout(timer);
  };
}

/** True while the friend's zone already has the new year and this phone does not. */
export function isNewYearThere(zone: string, now: Date): boolean {
  const year = new Intl.DateTimeFormat('en-u-ca-gregory-nu-latn', { timeZone: zone, year: 'numeric' }).format(now);
  return Number(year) > now.getFullYear();
}
