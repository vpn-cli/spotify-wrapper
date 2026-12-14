import { NextRequest, NextResponse } from 'next/server';
import { parseLrc } from '@/lib/lyrics';
import { lookupLyrics } from '@/lib/lyricsLookup';
import { cookies } from 'next/headers';

const lyricsMemCache = new Map<string, any>();

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const trackId = searchParams.get('trackId');
  const isRefresh = searchParams.get('refresh') === 'true';

  if (!trackId) {
    return NextResponse.json({ error: 'Missing trackId' }, { status: 400 });
  }

  if (!isRefresh && lyricsMemCache.has(trackId)) {
    return NextResponse.json(lyricsMemCache.get(trackId));
  }

  try {
    let trackName = searchParams.get('title') || searchParams.get('track_name');
    let artistName = searchParams.get('artist') || searchParams.get('artist_name');
    let albumName = searchParams.get('album') || searchParams.get('album_name') || undefined;
    const durParam = searchParams.get('duration');
    let durationSec = durParam ? parseInt(durParam, 10) : 0;

    if (!trackName || !artistName) {
      const proxyUrl = new URL(`/api/spotify/proxy/tracks/${trackId}`, request.url);
      const cookieStore = await cookies();
      const cookieHeader = cookieStore.getAll().map(c => `${c.name}=${c.value}`).join('; ');

      const spotifyRes = await fetch(proxyUrl, {
        headers: { Cookie: cookieHeader },
      });

      if (!spotifyRes.ok) {
        return NextResponse.json({ error: 'Failed to fetch track from Spotify' }, { status: spotifyRes.status });
      }

      const track = await spotifyRes.json();
      artistName = track.artists?.map((a: any) => a?.name).filter(Boolean).join(', ') || track.artists?.[0]?.name;
      trackName = track.name;
      albumName = track.album?.name;
      durationSec = Math.round((track.duration_ms || 0) / 1000);
    }

    if (!artistName || !trackName) {
      return NextResponse.json({ error: 'Invalid track data' }, { status: 400 });
    }

    const { result, matchedStep, hasUpstreamError, upstreamError } = await lookupLyrics({
      trackId,
      title: trackName,
      artist: artistName,
      album: albumName,
      durationSec,
    });

    if (result) {
      const payload = {
        status: result.instrumental ? 'instrumental' : 'found',
        synced: result.syncedLyrics ? parseLrc(result.syncedLyrics) : null,
        plain: result.plainLyrics,
        instrumental: result.instrumental,
        source: 'lrclib',
        notFound: false,
        step: matchedStep,
        offsetMs: 0,
      };
      lyricsMemCache.set(trackId, payload);
      return NextResponse.json(payload);
    }

    if (hasUpstreamError) {
      return NextResponse.json({
        status: 'upstream_error',
        synced: null,
        plain: null,
        instrumental: false,
        source: null,
        notFound: false,
        step: 'none',
        error: upstreamError || 'LRCLIB upstream error',
      }, { status: 503 });
    }

    const notFoundPayload = {
      status: 'not_found',
      synced: null,
      plain: null,
      instrumental: false,
      source: 'not_found',
      notFound: true,
      step: 'none',
      offsetMs: 0,
    };
    lyricsMemCache.set(trackId, notFoundPayload);
    return NextResponse.json(notFoundPayload);
  } catch (err: any) {
    return NextResponse.json({
      status: 'error',
      error: err?.message || 'Internal error',
    }, { status: 500 });
  }
}
