import { NextResponse } from 'next/server';
import { isFromThisApp } from '@/lib/server/sameOrigin';
import { getAuthenticatedSpotifyUserId } from '@/lib/server/spotifyAuthUser';
import { isSpotifyMockMode } from '@/mocks/spotify/config';

/** A friend in another country, whom the app greets by name at New Year. */
interface Friend {
  name: string;
  /** The Spotify id of the friend. */
  id: string;
  /** The country in words, such as "Japan". */
  place: string;
  /** The time zone of the friend, such as "Asia/Tokyo". */
  zone: string;
  /** The Spotify id of the person who gets the small card about this friend. */
  friendOf: string;
}

/** The friend is a setting of the server (NEW_YEAR_FRIEND), because this code is public and a name is private. */
function friendFromSettings(): Friend | null {
  if (!process.env.NEW_YEAR_FRIEND) return null;
  try {
    const { name, id, place, zone, friendOf } = JSON.parse(process.env.NEW_YEAR_FRIEND);
    if (name && id && place && zone && friendOf) {
      new Intl.DateTimeFormat('en', { timeZone: zone }); // It throws for a zone that does not exist.
      return { name: String(name), id: String(id), place: String(place), zone: String(zone), friendOf: String(friendOf) };
    }
  } catch {
    // The warning below holds for this too.
  }
  console.warn('[New Year] NEW_YEAR_FRIEND can not be read');
  return null;
}

const answer = (body: object, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Whom to greet on this phone. Two people get the name, by the checked login, and nobody else (Vipin, 29 Dec 2026):
    the friend, and the one person who sees the same and also has the small card about the friend's country. */
export async function GET(request: Request) {
  if (!isFromThisApp(request)) return answer({ error: 'Forbidden: Origin mismatch' }, 403);
  const friend = friendFromSettings();
  if (!friend) return answer({ friend: null });

  const auth = isSpotifyMockMode() ? ({ ok: true, userId: 'mock-user' } as const) : await getAuthenticatedSpotifyUserId();
  if (!auth.ok) return auth.reason === 'unauthenticated' ? answer({ error: 'Unauthorized' }, 401) : answer({ error: 'Try again later' }, 503);

  if (auth.userId === friend.id) return answer({ friend: { name: friend.name } });
  if (auth.userId === friend.friendOf) return answer({ friend: { name: friend.name, place: friend.place, zone: friend.zone } });
  return answer({ friend: null });
}
