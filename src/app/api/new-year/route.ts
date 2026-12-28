import { NextResponse } from 'next/server';
import { isFromThisApp } from '@/lib/server/sameOrigin';
import { getAuthenticatedSpotifyUserId } from '@/lib/server/spotifyAuthUser';
import { isSpotifyMockMode } from '@/mocks/spotify/config';

/** A friend in another country, whom the app greets by name at New Year. */
interface Friend {
  name: string;
  /** The country in words, such as "Japan". */
  place: string;
  /** The time zone of the friend, such as "Asia/Tokyo". */
  zone: string;
  /** The Spotify id of the person who gets the small card about this friend. */
  friendOf: string;
}

/** The same zone has several names ("Japan", "Asia/Tokyo"). This gives one of them, or null for a zone that does not exist. */
function sameName(zone: unknown): string | null {
  try {
    return typeof zone === 'string' && zone ? new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone : null;
  } catch {
    return null;
  }
}

/** The friend is a setting of the server (NEW_YEAR_FRIEND), because this code is public and a name is private. */
function friendFromSettings(): Friend | null {
  if (!process.env.NEW_YEAR_FRIEND) return null;
  try {
    const { name, place, zone, friendOf } = JSON.parse(process.env.NEW_YEAR_FRIEND);
    const knownZone = sameName(zone);
    if (name && place && knownZone) return { name: String(name), place: String(place), zone: knownZone, friendOf: String(friendOf ?? '') };
  } catch {
    // The warning below holds for this too.
  }
  console.warn('[New Year] NEW_YEAR_FRIEND can not be read');
  return null;
}

const answer = (body: object, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Whom to greet on this phone. Only a logged-in person gets a name: the one person who has the card, by the checked login,
    and each phone on the friend's clock. So a second person in that country reads the name too. Vipin knows this and said yes
    (29 Dec 2026), because it needs no id or email of the friend. */
export async function GET(request: Request) {
  if (!isFromThisApp(request)) return answer({ error: 'Forbidden: Origin mismatch' }, 403);
  const friend = friendFromSettings();
  if (!friend) return answer({ friend: null });

  const auth = isSpotifyMockMode() ? ({ ok: true, userId: 'mock-user' } as const) : await getAuthenticatedSpotifyUserId();
  if (!auth.ok) return auth.reason === 'unauthenticated' ? answer({ error: 'Unauthorized' }, 401) : answer({ error: 'Try again later' }, 503);

  if (auth.userId === friend.friendOf) return answer({ friend: { name: friend.name, place: friend.place, zone: friend.zone } });
  const isThere = sameName(new URL(request.url).searchParams.get('zone')) === friend.zone;
  return answer({ friend: isThere ? { name: friend.name } : null });
}
