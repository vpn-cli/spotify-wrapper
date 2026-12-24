import { NextResponse } from 'next/server';
import { personOfPage, refuse } from '../person';
import { saveWidgetSong, type WidgetSong } from '../store';
import { spotifyPicture } from '../pictures';

const MAX_BODY_CHARS = 2_000;
const MAX_SONG_MS = 12 * 60 * 60 * 1000;

const words = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, 200) : null);
const ms = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(Math.max(0, value), MAX_SONG_MS) : null);

function songOf(body: Record<string, unknown> | null, now: number): WidgetSong | null {
  const id = typeof body?.id === 'string' && /^\w{1,64}$/.test(body.id) ? body.id : null;
  const title = words(body?.title);
  const duration = ms(body?.durationMs);
  const position = ms(body?.positionMs);
  if (!body || !id || !title || !duration || position === null) return null;
  const startedAt = now - Math.min(position, duration);
  return {
    title,
    artist: words(body.artist) ?? '',
    cover: spotifyPicture(body.cover),
    url: `https://open.spotify.com/track/${id}`,
    colour: typeof body.colour === 'string' && /^#[0-9a-f]{6}$/i.test(body.colour) ? body.colour : null,
    isPlaying: body.isPlaying === true,
    startedAt: new Date(startedAt).toISOString(),
    endsAt: new Date(startedAt + duration).toISOString(),
    heardAt: new Date(now).toISOString(),
  };
}

/** The open page tells which song plays. Only the person's own widget reads it. */
export async function POST(request: Request) {
  const person = await personOfPage(request, 'song');
  if ('refusal' in person) return person.refusal;

  let body: Record<string, unknown> | null = null;
  try {
    const text = await request.text();
    if (text.length <= MAX_BODY_CHARS) body = JSON.parse(text);
  } catch {
    // refused below
  }
  const song = songOf(body, Date.now());
  if (!song) return refuse(400, 'Not a song');
  try {
    // The page stops sending songs when the person has no widget.
    return NextResponse.json({ hasWidget: await saveWidgetSong(person.userId, song) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.warn('[Widget] The song was not kept:', error);
    return refuse(503, 'Widgets are not available');
  }
}
