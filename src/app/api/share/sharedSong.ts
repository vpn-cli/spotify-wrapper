import { isSpotifyCover } from './cover';
import { isTrackId } from './shareId';

/** Everything that a shared song keeps. It says nothing about the person who shared it. */
export interface SharedSong {
  trackId: string;
  title: string;
  artists: string[];
  /** The picture on i.scdn.co, or null. */
  cover: string | null;
  /** The strongest color of the cover, or null. */
  color: string | null;
}

const MAX_TITLE = 300;
const MAX_ARTIST = 120;
const MAX_ARTISTS = 12;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** One line of plain text: no control characters, no direction overrides, no runs of spaces. */
function cleanLine(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  const line = value.replace(/[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(line).slice(0, max).join('');
}

/** Reads a stored song again as if it came from outside. Null when it is not a song. */
export function parseSharedSong(value: unknown): SharedSong | null {
  if (!value || typeof value !== 'object') return null;
  const { trackId, title, artists, cover, color } = value as Record<string, unknown>;
  const cleanTitle = cleanLine(title, MAX_TITLE);
  if (!isTrackId(trackId) || !cleanTitle) return null;
  return {
    trackId,
    title: cleanTitle,
    artists: (Array.isArray(artists) ? artists : [])
      .map((name) => cleanLine(name, MAX_ARTIST))
      .filter(Boolean)
      .slice(0, MAX_ARTISTS),
    cover: isSpotifyCover(cover) ? cover : null,
    color: typeof color === 'string' && HEX_COLOR.test(color) ? color : null,
  };
}

/** The song from Spotify's own answer to GET /tracks/{id}. The color comes later, from the cover. */
export function songFromSpotify(trackId: string, track: unknown): SharedSong | null {
  const { name, artists, album } = (track ?? {}) as {
    name?: unknown;
    artists?: { name?: unknown }[];
    album?: { images?: { url?: unknown }[] };
  };
  const covers = Array.isArray(album?.images) ? album.images.map((image) => image?.url) : [];
  return parseSharedSong({
    trackId,
    title: name,
    artists: Array.isArray(artists) ? artists.map((artist) => artist?.name) : [],
    cover: covers.find(isSpotifyCover) ?? null,
    color: null,
  });
}
