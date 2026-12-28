// @vitest-environment node
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import {
  cleanTrackTitle,
  getPrimaryArtist,
  isCloseMatch,
  pickBestSearchResult,
  processCandidateLyrics,
  extractPlainFromLrc,
  lookupLyrics,
  LrclibTrack
} from '../lyricsLookup';

describe('lyricsLookup title and artist cleaners', () => {
  it('cleans track titles properly', () => {
    expect(cleanTrackTitle('Levitating (feat. DaBaby)')).toBe('Levitating');
    expect(cleanTrackTitle('Industry Baby (feat. Jack Harlow) - Radio Edit')).toBe('Industry Baby');
    expect(cleanTrackTitle('Rocket Man - Remastered 2014')).toBe('Rocket Man');
    expect(cleanTrackTitle('Yellow - Live at Glastonbury')).toBe('Yellow');
    expect(cleanTrackTitle('Wonderwall - Single Version')).toBe('Wonderwall');
    expect(cleanTrackTitle('Hotel California - 2013 Remaster')).toBe('Hotel California');
    expect(cleanTrackTitle('Something [with Justin Bieber]')).toBe('Something');
    expect(cleanTrackTitle('Shape of You')).toBe('Shape of You');
  });

  it('extracts primary artist correctly', () => {
    expect(getPrimaryArtist('Coldplay feat. BTS')).toBe('Coldplay');
    expect(getPrimaryArtist('Drake with Future')).toBe('Drake');
    expect(getPrimaryArtist('Taylor Swift, Bon Iver')).toBe('Taylor Swift');
    expect(getPrimaryArtist('The Beatles')).toBe('The Beatles');
    expect(getPrimaryArtist([{ name: 'Post Malone' }, { name: 'Swae Lee' }])).toBe('Post Malone');
  });
});

describe('lyricsLookup isCloseMatch', () => {
  it('matches valid songs and artists', () => {
    const target = { title: 'Yellow', artist: 'Coldplay' };
    const candidate: LrclibTrack = {
      trackName: 'Yellow',
      artistName: 'Coldplay',
    };
    expect(isCloseMatch(target, candidate)).toBe(true);
  });

  it('matches when candidate title has remaster suffix', () => {
    const target = { title: 'Rocket Man', artist: 'Elton John' };
    const candidate: LrclibTrack = {
      trackName: 'Rocket Man - Remastered 2014',
      artistName: 'Elton John',
    };
    expect(isCloseMatch(target, candidate)).toBe(true);
  });

  it('rejects completely different songs by the same artist', () => {
    const target = { title: 'Yellow', artist: 'Coldplay' };
    const candidate: LrclibTrack = {
      trackName: 'Fix You',
      artistName: 'Coldplay',
    };
    expect(isCloseMatch(target, candidate)).toBe(false);
  });

  it('rejects songs with extra title words like Yellow Submarine', () => {
    const target = { title: 'Yellow', artist: 'Coldplay' };
    const candidate: LrclibTrack = {
      trackName: 'Yellow Submarine',
      artistName: 'The Beatles',
    };
    expect(isCloseMatch(target, candidate)).toBe(false);
  });

  it('rejects songs with the same title by different artist (e.g. covers or tribute)', () => {
    const target = { title: 'Yellow', artist: 'Coldplay' };
    const candidate: LrclibTrack = {
      trackName: 'Yellow',
      artistName: 'Vitamin String Quartet',
    };
    expect(isCloseMatch(target, candidate)).toBe(false);
  });
});

describe('lyricsLookup picking and duration rule', () => {
  it('prefers candidates with syncedLyrics', () => {
    const target = { title: 'Yellow', artist: 'Coldplay', durationSec: 269 };
    const candidates: LrclibTrack[] = [
      {
        trackName: 'Yellow',
        artistName: 'Coldplay',
        duration: 269,
        plainLyrics: 'Look at the stars...',
        syncedLyrics: null,
      },
      {
        trackName: 'Yellow',
        artistName: 'Coldplay',
        duration: 270,
        plainLyrics: 'Look at the stars...',
        syncedLyrics: '[00:35.00] Look at the stars',
      },
    ];

    const best = pickBestSearchResult(candidates, target);
    expect(best).toBeDefined();
    expect(best?.syncedLyrics).toBeTruthy();
  });

  it('prefers candidates with closest duration when synced status is identical', () => {
    const target = { title: 'Yellow', artist: 'Coldplay', durationSec: 269 };
    const candidates: LrclibTrack[] = [
      {
        trackName: 'Yellow',
        artistName: 'Coldplay',
        duration: 290,
        syncedLyrics: '[00:35.00] Look at the stars',
      },
      {
        trackName: 'Yellow',
        artistName: 'Coldplay',
        duration: 270,
        syncedLyrics: '[00:35.00] Look at the stars',
      },
    ];

    const best = pickBestSearchResult(candidates, target);
    expect(best?.duration).toBe(270);
  });

  it('discards syncedLyrics and uses plainLyrics if duration diff > 3s', () => {
    const candidate: LrclibTrack = {
      trackName: 'Yellow',
      artistName: 'Coldplay',
      duration: 280, // diff = 11s (> 3s)
      syncedLyrics: '[00:35.00] Look at the stars\n[00:40.00] Look how they shine',
      plainLyrics: 'Look at the stars\nLook how they shine',
    };

    const processed = processCandidateLyrics(candidate, 269);
    expect(processed.syncedLyrics).toBeNull();
    expect(processed.plainLyrics).toBe('Look at the stars\nLook how they shine');
  });

  it('keeps syncedLyrics if duration diff <= 3s', () => {
    const candidate: LrclibTrack = {
      trackName: 'Yellow',
      artistName: 'Coldplay',
      duration: 270, // diff = 1s (<= 3s)
      syncedLyrics: '[00:35.00] Look at the stars',
      plainLyrics: 'Look at the stars',
    };

    const processed = processCandidateLyrics(candidate, 269);
    expect(processed.syncedLyrics).toBe('[00:35.00] Look at the stars');
    expect(processed.plainLyrics).toBe('Look at the stars');
  });

  it('handles instrumental tracks properly', () => {
    const candidate: LrclibTrack = {
      trackName: 'Orion',
      artistName: 'Metallica',
      duration: 500,
      instrumental: true,
      syncedLyrics: null,
      plainLyrics: null,
    };

    const processed = processCandidateLyrics(candidate, 500);
    expect(processed.instrumental).toBe(true);
    expect(processed.syncedLyrics).toBeNull();
    expect(processed.plainLyrics).toBeNull();
  });

  it('extracts plain lyrics from LRC string cleanly', () => {
    const lrc = '[00:10.00] Hello world\n[00:15.50] How are you';
    expect(extractPlainFromLrc(lrc)).toBe('Hello world\nHow are you');
  });
});

describe('lyricsLookup timing of another version', () => {
  // As LRCLIB answers for "METAMORPHOSIS 3" (128 s): its first record has words until 2:19.
  const wrong: LrclibTrack = {
    id: 1, trackName: 'METAMORPHOSIS 3', artistName: 'INTERWORLD', duration: 128,
    plainLyrics: 'first\nlast', syncedLyrics: '[00:21.89] first\n[02:19.78] last\n[02:21.28] ',
  };
  const right: LrclibTrack = {
    id: 2, trackName: 'METAMORPHOSIS 3', artistName: 'INTERWORLD, zxcursed, Sadfriendd', duration: 128,
    plainLyrics: 'first\nlast', syncedLyrics: '[00:01.36] first\n[02:05.89] last\n[02:06.32] ',
  };
  const song = { trackId: 't', title: 'METAMORPHOSIS 3', artist: 'INTERWORLD', album: 'METAMORPHOSIS 3', durationSec: 128 };

  /** `get` and `search` give the answers of the two LRCLIB addresses. */
  const answerWith = (get: LrclibTrack | null, search: () => Response) => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      asked.push(new URL(url).pathname);
      if (url.includes('/api/search')) return search();
      return get ? Response.json(get) : new Response('{}', { status: 404 });
    }));
    return asked;
  };
  afterEach(() => vi.unstubAllGlobals());

  it('takes no timing that goes on after the end of the song, and keeps the words', () => {
    expect(processCandidateLyrics(wrong, 128)).toEqual({ syncedLyrics: null, plainLyrics: 'first\nlast', instrumental: false });
    expect(processCandidateLyrics(right, 128).syncedLyrics).toBe(right.syncedLyrics);
  });

  it('looks for another record when the first one has wrong timing', async () => {
    const asked = answerWith(wrong, () => Response.json([wrong, right]));
    const outcome = await lookupLyrics(song);
    expect(outcome.lrclibRecordId).toBe(2);
    expect(outcome.result?.syncedLyrics).toBe(right.syncedLyrics);
    expect(asked).toEqual(['/api/get', '/api/search']);
  });

  it('gives the words without timing when no record fits', async () => {
    answerWith(wrong, () => Response.json([wrong]));
    const outcome = await lookupLyrics(song);
    expect(outcome.result).toEqual({ syncedLyrics: null, plainLyrics: 'first\nlast', instrumental: false });
    expect(outcome.hasUpstreamError).toBe(false);
  });

  it('says so when the search for the timing failed, so the words are not saved for good', async () => {
    answerWith(wrong, () => new Response('{}', { status: 400 }));
    const outcome = await lookupLyrics(song);
    expect(outcome.result?.plainLyrics).toBe('first\nlast');
    expect(outcome.hasUpstreamError).toBe(true);
  });
});

describe('lyricsLookup error handling and failure detection', () => {
  // The clock jumps to the next timer by itself: the waits before a retry take no real time.
  beforeEach(() => void vi.useFakeTimers().setTimerTickMode('nextTimerAsync'));
  afterEach(() => void vi.useRealTimers());

  it('detects 429 rate limiting and sets hasUpstreamError', async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => new Response('Too Many Requests', { status: 429 }) as any;

    try {
      const outcome = await (await import('../lyricsLookup')).lookupLyrics({
        trackId: 'test_rate_limit',
        title: 'Song',
        artist: 'Artist',
        durationSec: 200,
      });

      expect(outcome.hasUpstreamError).toBe(true);
      expect(outcome.upstreamError).toBe('rate_limited');
      expect(outcome.result).toBeNull();
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('detects 500 server error and sets hasUpstreamError', async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => new Response('Internal Server Error', { status: 500 }) as any;

    try {
      const outcome = await (await import('../lyricsLookup')).lookupLyrics({
        trackId: 'test_500',
        title: 'Song',
        artist: 'Artist',
        durationSec: 200,
      });

      expect(outcome.hasUpstreamError).toBe(true);
      expect(outcome.upstreamError).toBe('server_error');
      expect(outcome.result).toBeNull();
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('detects network timeout and sets hasUpstreamError', async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => {
      const err = new Error('The operation was aborted due to timeout');
      err.name = 'TimeoutError';
      throw err;
    };

    try {
      const outcome = await (await import('../lyricsLookup')).lookupLyrics({
        trackId: 'test_timeout',
        title: 'Song',
        artist: 'Artist',
        durationSec: 200,
      });

      expect(outcome.hasUpstreamError).toBe(true);
      expect(outcome.upstreamError).toBe('timeout');
      expect(outcome.result).toBeNull();
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('marks clean 404 as hasUpstreamError: false', async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => new Response('Not Found', { status: 404 }) as any;

    try {
      const outcome = await (await import('../lyricsLookup')).lookupLyrics({
        trackId: 'test_clean_404',
        title: 'Song',
        artist: 'Artist',
        durationSec: 200,
      });

      expect(outcome.hasUpstreamError).toBe(false);
      expect(outcome.matchedStep).toBe('none');
      expect(outcome.result).toBeNull();
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('does NOT latch upstream error if search cleanly completes with 200 OK empty array', async () => {
    const originalFetch = global.fetch;
    // Step a/b /api/get fails with 500, but /api/search succeeds with 200 []
    global.fetch = async (url: any) => {
      if (String(url).includes('/api/get')) {
        return new Response('Server Busy', { status: 503 }) as any;
      }
      return new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } }) as any;
    };

    try {
      const outcome = await (await import('../lyricsLookup')).lookupLyrics({
        trackId: 'test_unlatch',
        title: 'Rare Track',
        artist: 'Indie Artist',
        durationSec: 180,
      });

      expect(outcome.hasUpstreamError).toBe(false);
      expect(outcome.matchedStep).toBe('none');
      expect(outcome.result).toBeNull();
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('retries transient 503 and succeeds on attempt 2', async () => {
    const originalFetch = global.fetch;
    let calls = 0;
    global.fetch = async () => {
      calls++;
      if (calls === 1) {
        return new Response('Overloaded', { status: 503 }) as any;
      }
      return new Response(
        JSON.stringify({
          id: 1234,
          trackName: 'Track One',
          artistName: 'Artist One',
          plainLyrics: 'La la la',
          duration: 180,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      ) as any;
    };

    try {
      const outcome = await (await import('../lyricsLookup')).lookupLyrics({
        trackId: 'test_retry_success',
        title: 'Track One',
        artist: 'Artist One',
        durationSec: 180,
      });

      expect(outcome.hasUpstreamError).toBe(false);
      expect(outcome.matchedStep).toBe('b');
      expect(outcome.result?.plainLyrics).toBe('La la la');
      expect(calls).toBe(2);
    } finally {
      global.fetch = originalFetch;
    }
  });
});

describe('lyricsLookup suffix stripping and tempo modified titles', () => {
  it('strips verses and remixes correctly', async () => {
    const { cleanTrackTitle } = await import('../lyricsLookup');
    expect(cleanTrackTitle('Duniya - Talwiinder Verse')).toBe('Duniya');
    expect(cleanTrackTitle('Kesariya (Arijit Singh Verse)')).toBe('Kesariya');
    expect(cleanTrackTitle('Starboy - Kygo Remix')).toBe('Starboy');
    expect(cleanTrackTitle('Shape of You (Club Remix)')).toBe('Shape of You');
  });

  it('detects tempo modified titles and only returns plain lyrics', async () => {
    const { isTempoModifiedTitle, processCandidateLyrics, cleanTrackTitle } = await import('../lyricsLookup');
    expect(isTempoModifiedTitle('After Hours - Slowed + Reverb')).toBe(true);
    expect(isTempoModifiedTitle('Starboy (Nightcore)')).toBe(true);
    expect(isTempoModifiedTitle('Blinding Lights (Sped Up)')).toBe(true);
    expect(isTempoModifiedTitle('Yellow')).toBe(false);

    expect(cleanTrackTitle('After Hours - Slowed + Reverb')).toBe('After Hours');

    const candidate = {
      trackName: 'After Hours',
      artistName: 'The Weeknd',
      duration: 360,
      syncedLyrics: '[00:10.00] Thought I almost died',
      plainLyrics: 'Thought I almost died',
    };

    const processed = processCandidateLyrics(candidate, 360, true);
    expect(processed.syncedLyrics).toBeNull();
    expect(processed.plainLyrics).toBe('Thought I almost died');
  });
});

