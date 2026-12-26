import { mockStore, readWidgetSong, type WidgetSong } from '@/app/api/widget/store';
import { hashToken, keyPrefix } from '@/lib/server/redis';

interface MockWidgetSong {
  id: string;
  title: string;
  artist: string;
  durationMs: number;
}

export const MOCK_WIDGET_SONGS: readonly MockWidgetSong[] = [
  { id: 'mockSong01', title: 'Lantern Walk', artist: 'Paper Harbour', durationMs: 198_000 },
  { id: 'mockSong02', title: 'Rain on the Glass', artist: 'Sunday Kites', durationMs: 214_000 },
  { id: 'mockSong03', title: 'Two Stops Past Home', artist: 'Mint Bicycle', durationMs: 185_000 },
];

const indexPath = (userId: string) => `${keyPrefix()}widget:mock-song:${hashToken(userId)}`;

function songFrom(track: MockWidgetSong, isPlaying: boolean, now: number): WidgetSong {
  return {
    title: track.title,
    artist: track.artist,
    cover: null,
    url: `https://open.spotify.com/track/${track.id}`,
    colour: null,
    isPlaying,
    startedAt: new Date(now).toISOString(),
    endsAt: new Date(now + track.durationMs).toISOString(),
    heardAt: new Date(now).toISOString(),
  };
}

/** Handles widget button taps in mock mode using the same map as store.ts. */
export async function pressMockWidgetPlayer(
  userId: string,
  action: 'pause' | 'play' | 'next' | 'back',
): Promise<WidgetSong> {
  const now = Date.now();
  const kept = await readWidgetSong(userId);
  const store = mockStore();
  const matched = kept ? MOCK_WIDGET_SONGS.findIndex((track) => kept.url.endsWith(`/track/${track.id}`)) : -1;
  const saved = store.get(indexPath(userId));
  const current = matched >= 0 ? matched : typeof saved === 'number' ? saved % MOCK_WIDGET_SONGS.length : 0;

  if (action === 'pause' || action === 'play') {
    const base = kept ?? songFrom(MOCK_WIDGET_SONGS[current], action === 'play', now);
    const isPlaying = action === 'play';
    const endsAtMs = Date.parse(base.endsAt);
    const startedAtMs = Date.parse(base.startedAt);
    const durationMs = Math.max(1, endsAtMs - startedAtMs);
    if (isPlaying && endsAtMs <= now) {
      return {
        ...base,
        isPlaying: true,
        startedAt: new Date(now).toISOString(),
        endsAt: new Date(now + durationMs).toISOString(),
        heardAt: new Date(now).toISOString(),
      };
    }
    return { ...base, isPlaying, heardAt: new Date(now).toISOString() };
  }

  const next = (current + (action === 'next' ? 1 : -1) + MOCK_WIDGET_SONGS.length) % MOCK_WIDGET_SONGS.length;
  store.set(indexPath(userId), next);
  return songFrom(MOCK_WIDGET_SONGS[next], true, now);
}
