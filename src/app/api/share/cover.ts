import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Vibrant } from 'node-vibrant/node';
import { isSpotifyMockMode } from '@/mocks/spotify/config';

const SPOTIFY_COVER = /^https:\/\/i\.scdn\.co\/image\/[0-9a-zA-Z]{16,80}$/;
const MOCK_COVER = /^\/(?:soundscape_ref|slideshow)\/[\w-]+\.(?:png|webp)$/;
const COVER_TIMEOUT_MS = 3_000;
const MAX_COVER_BYTES = 3 * 1024 * 1024;

/** Song covers come from this one Spotify address. Nothing else is stored, fetched or shown. */
export const isSpotifyCover = (url: unknown): url is string => typeof url === 'string' && SPOTIFY_COVER.test(url);

async function readCapped(response: Response): Promise<Buffer | null> {
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks);
    total += value.byteLength;
    if (total > MAX_COVER_BYTES) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
}

/** The picture, or null when it is missing, too large or too slow. It never throws. */
export async function loadCover(url: string | null): Promise<Buffer | null> {
  if (!url) return null;
  try {
    if (isSpotifyMockMode() && MOCK_COVER.test(url)) {
      return await readFile(path.join(/* turbopackIgnore: true */ process.cwd(), 'public', url));
    }
    if (!isSpotifyCover(url)) return null;
    const response = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(COVER_TIMEOUT_MS),
      headers: { accept: 'image/*' },
    });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) return null;
    return await readCapped(response);
  } catch (error) {
    console.warn('[Share] The cover did not load:', error instanceof Error ? error.message : error);
    return null;
  }
}

/** The color that the app itself takes from a cover (see /api/album-palette). */
export async function coverColor(cover: Buffer | null): Promise<string | null> {
  if (!cover) return null;
  try {
    return (await Vibrant.from(cover).getPalette()).Vibrant?.hex ?? null;
  } catch {
    return null;
  }
}
