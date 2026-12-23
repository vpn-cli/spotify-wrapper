import { NextResponse } from 'next/server';
import { Vibrant } from 'node-vibrant/node';
import { generatePalette } from '@/lib/palette';
import { isFromThisApp } from '@/lib/server/sameOrigin';
import {
  FETCH_TIMEOUT_MS,
  MAX_IMAGE_BYTES,
  MAX_REDIRECTS,
  isAllowedSpotifyImage,
  resolveImageUrl,
} from './imagePolicy';

/** The caller asked for something the route will not fetch or read: a 400. */
class RejectedImage extends Error {}

async function readCapped(res: Response): Promise<Buffer> {
  if (!res.body) return Buffer.alloc(0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_IMAGE_BYTES) {
      await reader.cancel().catch(() => {});
      throw new RejectedImage('Image too large');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

async function fetchImage(first: URL, signal: AbortSignal): Promise<Buffer> {
  let target = first;
  for (let hop = 0; ; hop++) {
    const res = await fetch(target, { redirect: 'manual', signal, headers: { accept: 'image/*' } });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location || hop >= MAX_REDIRECTS) throw new RejectedImage('Redirect not allowed');
      const next = new URL(location, target);
      if (!isAllowedSpotifyImage(next)) throw new RejectedImage('Redirect not allowed');
      target = next;
      continue;
    }

    if (!res.ok) throw new Error('Failed to fetch image');

    const type = res.headers.get('content-type') ?? '';
    if (!type.toLowerCase().startsWith('image/')) throw new RejectedImage('Not an image');

    const length = Number(res.headers.get('content-length'));
    if (Number.isFinite(length) && length > MAX_IMAGE_BYTES) throw new RejectedImage('Image too large');

    return readCapped(res);
  }
}

export async function GET(request: Request) {
  // Reading a picture costs the server time, so other websites cannot ask for it.
  if (!isFromThisApp(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const url = searchParams.get('url');

  if (!url) {
    return NextResponse.json({ error: 'Missing image url' }, { status: 400 });
  }

  const target = resolveImageUrl(url, request.url);
  if (!target) {
    return NextResponse.json({ error: 'Image url not allowed' }, { status: 400 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  // We can cache aggressively in Next.js using Response headers
  try {
    const buffer = await fetchImage(target, controller.signal);

    const palette = await Vibrant.from(buffer).getPalette();
    const rawVibrant = palette.Vibrant?.hex || '#C2185B';

    const computed = generatePalette(rawVibrant);
    const baseColor = computed.vibrant;

    const colors = {
      vibrant: baseColor,
      muted: palette.Muted?.hex || null,
      darkVibrant: palette.DarkVibrant?.hex || null,
      darkMuted: palette.DarkMuted?.hex || null,
      lightVibrant: palette.LightVibrant?.hex || null,
      lightMuted: palette.LightMuted?.hex || null,
      computed,
    };

    return NextResponse.json(colors, {
      status: 200,
      headers: {
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (error: any) {
    if (error instanceof RejectedImage) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.warn(`[Album Palette] Failed to fetch or extract palette for "${url}": ${error?.message || error}. Falling back to default palette.`);
    const fallbackComputed = generatePalette('#C2185B');
    return NextResponse.json({
      vibrant: fallbackComputed.vibrant,
      muted: null,
      darkVibrant: null,
      darkMuted: null,
      lightVibrant: null,
      lightMuted: null,
      computed: fallbackComputed,
    }, {
      status: 200,
      headers: {
        'Cache-Control': 'public, max-age=60',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}
