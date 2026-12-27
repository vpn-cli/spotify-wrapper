// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET, POST, PATCH, clearUpstreamErrorCooldown } from '../route';

// Mock DB
const mockInsert = vi.fn();
const mockUpdate = vi.fn();
const mockSelect = vi.fn();

vi.mock('@/db', () => ({
  db: {
    select: () => mockSelect(),
    insert: (table: any) => mockInsert(table),
    update: (table: any) => mockUpdate(table),
  },
  lyricsCache: {
    spotifyId: 'spotify_id',
    source: 'source',
    synced: 'synced',
    plain: 'plain',
    instrumental: 'instrumental',
    fetchedAt: 'fetched_at',
    offsetMs: 'offset_ms',
  },
}));

vi.mock('@/lib/lyricsLookup', () => ({
  lookupLyrics: vi.fn(),
  extractPlainFromLrc: vi.fn((s) => s),
}));

vi.mock('@/lib/lyrics', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/lyrics')>();
  return {
    ...actual,
  };
});

const LOGGED_IN = { headers: { cookie: 'spotify_access_token=token' } };
const askSpotify = vi.hoisted(() => vi.fn());
vi.mock('@/app/api/spotify/proxy/[...path]/route', () => ({ GET: askSpotify }));

describe('Lyrics API Route (/api/lyrics)', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    clearUpstreamErrorCooldown();
    askSpotify.mockImplementation(async () =>
      Response.json({ name: 'Real Song', artists: [{ name: 'Real Artist' }], album: { name: 'Real Album' }, duration_ms: 200_000 })
    );
    process.env = { ...originalEnv, SCRAPBOOK_ADMIN_SECRET: 'test-admin-secret' };
  });

  describe('GET /api/lyrics', () => {
    it('returns offsetMs when cache HIT for manual track', async () => {
      mockSelect.mockReturnValue({
        from: () => ({
          where: () => ({
            limit: () => [
              {
                spotifyId: 'track-manual-1',
                source: 'manual',
                synced: '[00:01.00] line 1',
                plain: 'line 1',
                instrumental: false,
                fetchedAt: new Date(),
                offsetMs: 350,
              },
            ],
          }),
        }),
      });

      const req = new NextRequest('http://localhost:3000/api/lyrics?trackId=track-manual-1');
      const res = await GET(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.source).toBe('manual');
      expect(json.offsetMs).toBe(350);
    });

    it('returns offsetMs when cache HIT for lrclib track', async () => {
      mockSelect.mockReturnValue({
        from: () => ({
          where: () => ({
            limit: () => [
              {
                spotifyId: 'track-lrclib-1',
                source: 'lrclib',
                synced: '[00:01.00] line 1',
                plain: 'line 1',
                instrumental: false,
                fetchedAt: new Date(),
                offsetMs: -150,
              },
            ],
          }),
        }),
      });

      const req = new NextRequest('http://localhost:3000/api/lyrics?trackId=track-lrclib-1');
      const res = await GET(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.source).toBe('lrclib');
      expect(json.offsetMs).toBe(-150);
    });

    it('logs LRCLIB record id and returns offsetMs on cache MISS lookup', async () => {
      const consoleLogSpy = vi.spyOn(console, 'log');
      mockSelect.mockReturnValue({
        from: () => ({
          where: () => ({
            limit: () => [],
          }),
        }),
      });

      const { lookupLyrics } = await import('@/lib/lyricsLookup');
      (lookupLyrics as any).mockResolvedValue({
        result: {
          syncedLyrics: '[00:01.00] test',
          plainLyrics: 'test',
          instrumental: false,
        },
        matchedStep: 'a',
        hasUpstreamError: false,
        lrclibRecordId: 98765,
      });

      const onConflictDoUpdate = vi.fn((_args: { set: Record<string, unknown> }) => ({
        returning: () => [{ offsetMs: 0 }],
      }));
      mockInsert.mockReturnValue({ values: () => ({ onConflictDoUpdate }) });

      const req = new NextRequest(
        'http://localhost:3000/api/lyrics?trackId=track-lookup-1&title=Song&artist=Artist',
        LOGGED_IN
      );
      const res = await GET(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.offsetMs).toBe(0);
      // offsetMs is NOT in the conflict update set, so refreshing never resets offset_ms
      expect(onConflictDoUpdate).toHaveBeenCalledTimes(1);
      expect(onConflictDoUpdate.mock.calls[0][0].set).not.toHaveProperty('offsetMs');

      // Verify server log line includes LRCLIB record id used
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining('LRCLIB record id: 98765')
      );
    });

    it('returns 503 with status: upstream_error and notFound: false on upstream error', async () => {
      mockSelect.mockReturnValue({
        from: () => ({
          where: () => ({
            limit: () => [],
          }),
        }),
      });

      const { lookupLyrics } = await import('@/lib/lyricsLookup');
      (lookupLyrics as any).mockResolvedValue({
        result: null,
        matchedStep: 'none',
        hasUpstreamError: true,
        upstreamError: 'server_error',
      });

      const req = new NextRequest(
        'http://localhost:3000/api/lyrics?trackId=track-error-1&title=ErrorSong&artist=ErrorArtist',
        LOGGED_IN
      );
      const res = await GET(req);
      const json = await res.json();

      expect(res.status).toBe(503);
      expect(json.status).toBe('upstream_error');
      expect(json.notFound).toBe(false);
      expect(json.error).toContain('server_error');
      // DB insert must never be called on upstream error
      expect(mockInsert).not.toHaveBeenCalled();
    });

    it('returns 503 from in-memory cooldown on subsequent requests within cooldown period without re-calling lookupLyrics', async () => {
      mockSelect.mockReturnValue({
        from: () => ({
          where: () => ({
            limit: () => [],
          }),
        }),
      });

      const { lookupLyrics } = await import('@/lib/lyricsLookup');
      (lookupLyrics as any).mockResolvedValue({
        result: null,
        matchedStep: 'none',
        hasUpstreamError: true,
        upstreamError: 'timeout',
      });

      // First call hits lookupLyrics and fails
      const req1 = new NextRequest(
        'http://localhost:3000/api/lyrics?trackId=track-cooldown-1&title=TimeoutSong&artist=Artist',
        LOGGED_IN
      );
      const res1 = await GET(req1);
      expect(res1.status).toBe(503);
      expect(lookupLyrics).toHaveBeenCalledTimes(1);

      // Second call within 60s cooldown returns 503 immediately without calling lookupLyrics again
      const req2 = new NextRequest(
        'http://localhost:3000/api/lyrics?trackId=track-cooldown-1&title=TimeoutSong&artist=Artist',
        LOGGED_IN
      );
      const res2 = await GET(req2);
      const json2 = await res2.json();
      expect(res2.status).toBe(503);
      expect(json2.error).toContain('LRCLIB upstream cooldown: timeout');
      expect(lookupLyrics).toHaveBeenCalledTimes(1);
    });

    it('rate-limits ?refresh=true if not_found entry was fetched within last 10 minutes', async () => {
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
      mockSelect.mockReturnValue({
        from: () => ({
          where: () => ({
            limit: () => [
              {
                spotifyId: 'track-nf-recent',
                source: 'not_found',
                synced: null,
                plain: null,
                instrumental: false,
                fetchedAt: fiveMinutesAgo,
                offsetMs: 0,
              },
            ],
          }),
        }),
      });

      const { lookupLyrics } = await import('@/lib/lyricsLookup');

      const req = new NextRequest(
        'http://localhost:3000/api/lyrics?trackId=track-nf-recent&title=Song&artist=Artist&refresh=true',
        LOGGED_IN
      );
      const res = await GET(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.notFound).toBe(true);
      expect(json.status).toBe('not_found');
      // lookupLyrics should not be called because refresh is rate-limited (< 10 min)
      expect(lookupLyrics).not.toHaveBeenCalled();
    });

    it('allows ?refresh=true if not_found entry is older than 10 minutes', async () => {
      const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
      mockSelect.mockReturnValue({
        from: () => ({
          where: () => ({
            limit: () => [
              {
                spotifyId: 'track-nf-old',
                source: 'not_found',
                synced: null,
                plain: null,
                instrumental: false,
                fetchedAt: fifteenMinutesAgo,
                offsetMs: 0,
              },
            ],
          }),
        }),
      });

      const { lookupLyrics } = await import('@/lib/lyricsLookup');
      (lookupLyrics as any).mockResolvedValue({
        result: null,
        matchedStep: 'none',
        hasUpstreamError: false,
      });

      mockInsert.mockReturnValue({
        values: () => ({
          onConflictDoUpdate: () => ({
            returning: () => [{ offsetMs: 0 }],
          }),
        }),
      });

      const req = new NextRequest(
        'http://localhost:3000/api/lyrics?trackId=track-nf-old&title=Song&artist=Artist&refresh=true',
        LOGGED_IN
      );
      const res = await GET(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.notFound).toBe(true);
      // lookupLyrics was called because age > 10 min
      expect(lookupLyrics).toHaveBeenCalled();
    });
  });

  describe('GET /api/lyrics: saved timing that runs past the end of the song', () => {
    const saved = vi.fn((_row: Record<string, unknown>) => ({
      onConflictDoUpdate: () => ({ returning: () => [{ offsetMs: 0 }] }),
    }));
    const url = 'http://localhost:3000/api/lyrics?trackId=song1&title=Song&artist=Artist&duration=128';
    const lookUp = async (outcome: Record<string, unknown>) => {
      const { lookupLyrics } = await import('@/lib/lyricsLookup');
      vi.mocked(lookupLyrics).mockResolvedValue(outcome as unknown as Awaited<ReturnType<typeof lookupLyrics>>);
      return vi.mocked(lookupLyrics);
    };

    beforeEach(() => {
      const row = {
        spotifyId: 'song1', source: 'lrclib', synced: '[00:21.89] first\n[02:19.78] last', plain: 'first\nlast',
        instrumental: false, fetchedAt: new Date(), offsetMs: 0,
      };
      mockSelect.mockReturnValue({ from: () => ({ where: () => ({ limit: () => [row] }) }) });
      mockInsert.mockReturnValue({ values: saved });
    });

    it('looks the song up again and saves the better record', async () => {
      await lookUp({
        result: { syncedLyrics: '[00:01.36] first', plainLyrics: 'first', instrumental: false },
        matchedStep: 'c', hasUpstreamError: false,
      });
      const json = await (await GET(new NextRequest(url, LOGGED_IN))).json();
      expect(json.synced[0].timeMs).toBe(1360);
      expect(saved).toHaveBeenCalledWith(expect.objectContaining({ synced: '[00:01.36] first' }));
    });

    it('shows the words without timing to someone who may not start a lookup, or when LRCLIB is down', async () => {
      const lookupLyrics = await lookUp({ result: null, matchedStep: 'none', hasUpstreamError: true, upstreamError: 'timeout' });
      for (const init of [undefined, LOGGED_IN, LOGGED_IN]) {
        const res = await GET(new NextRequest(url, init));
        expect(res.status).toBe(200);
        expect(await res.json()).toMatchObject({ status: 'found', synced: null, plain: 'first\nlast' });
      }
      expect(lookupLyrics).toHaveBeenCalledTimes(1); // the third one is in the cooldown
      expect(saved).not.toHaveBeenCalled();
    });

    it('keeps the saved timing when it fits', async () => {
      const lookupLyrics = await lookUp({});
      const json = await (await GET(new NextRequest(url.replace('128', '141'), LOGGED_IN))).json();
      expect(json.synced).toHaveLength(2);
      expect(lookupLyrics).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/lyrics: what may be saved', () => {
    const saved = vi.fn((_row: Record<string, unknown>) => ({
      onConflictDoUpdate: () => ({ returning: () => [{ offsetMs: 0 }] }),
    }));

    beforeEach(async () => {
      mockSelect.mockReturnValue({ from: () => ({ where: () => ({ limit: () => [] }) }) });
      mockInsert.mockReturnValue({ values: saved });
      const { lookupLyrics } = await import('@/lib/lyricsLookup');
      vi.mocked(lookupLyrics).mockResolvedValue({
        result: { syncedLyrics: null, plainLyrics: 'words', instrumental: false },
        matchedStep: 'a',
        hasUpstreamError: false,
      } as Awaited<ReturnType<typeof lookupLyrics>>);
    });

    it('refuses to look up a new song for someone who is not logged in', async () => {
      const { lookupLyrics } = await import('@/lib/lyricsLookup');
      const res = await GET(new NextRequest('http://localhost:3000/api/lyrics?trackId=song1&title=Song&artist=Artist'));

      expect(res.status).toBe(401);
      expect(lookupLyrics).not.toHaveBeenCalled();
      expect(saved).not.toHaveBeenCalled();
    });

    it('looks up and saves the song that Spotify names, not the one the caller names', async () => {
      const { lookupLyrics } = await import('@/lib/lyricsLookup');
      const res = await GET(
        new NextRequest('http://localhost:3000/api/lyrics?trackId=song1&title=Other&artist=Other', LOGGED_IN)
      );

      expect(res.status).toBe(200);
      expect(lookupLyrics).toHaveBeenCalledWith(
        expect.objectContaining({ trackId: 'song1', title: 'Real Song', artist: 'Real Artist', durationSec: 200 })
      );
      expect(saved).toHaveBeenCalledTimes(1);
    });

    it('still answers, but saves nothing, when Spotify does not confirm the song', async () => {
      askSpotify.mockResolvedValue(Response.json({ error: 'rate limited' }, { status: 429 }));
      const res = await GET(
        new NextRequest('http://localhost:3000/api/lyrics?trackId=song1&title=Song&artist=Artist', LOGGED_IN)
      );

      expect(res.status).toBe(200);
      expect((await res.json()).plain).toBe('words');
      expect(saved).not.toHaveBeenCalled();
    });

    it('does not save "no lyrics" for a song that Spotify does not confirm', async () => {
      const { lookupLyrics } = await import('@/lib/lyricsLookup');
      vi.mocked(lookupLyrics).mockResolvedValue({ result: null, matchedStep: 'none', hasUpstreamError: false } as Awaited<
        ReturnType<typeof lookupLyrics>
      >);
      askSpotify.mockRejectedValue(new Error('offline'));
      const res = await GET(
        new NextRequest('http://localhost:3000/api/lyrics?trackId=song1&title=Song&artist=Artist', LOGGED_IN)
      );

      expect((await res.json()).status).toBe('not_found');
      expect(saved).not.toHaveBeenCalled();
    });

    it.each(['../me/player', 'a'.repeat(65), 'a b'])('refuses the song ID %s', async (trackId) => {
      const res = await GET(
        new NextRequest(`http://localhost:3000/api/lyrics?trackId=${encodeURIComponent(trackId)}`, LOGGED_IN)
      );

      expect(res.status).toBe(400);
      expect(mockSelect).not.toHaveBeenCalled();
      expect(askSpotify).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/lyrics when the database does not answer', () => {
    const databaseDown = () => {
      throw new Error('No database connection string was provided to `neon()`');
    };

    beforeEach(() => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      mockSelect.mockImplementation(databaseDown);
      mockInsert.mockImplementation(databaseDown);
    });

    it('still looks the lyrics up and returns them', async () => {
      const { lookupLyrics } = await import('@/lib/lyricsLookup');
      vi.mocked(lookupLyrics).mockResolvedValue({
        result: { syncedLyrics: '[00:01.00] test', plainLyrics: 'test', instrumental: false },
        matchedStep: 'a',
        hasUpstreamError: false,
        lrclibRecordId: 1,
      } as Awaited<ReturnType<typeof lookupLyrics>>);

      const res = await GET(new NextRequest('http://localhost:3000/api/lyrics?trackId=track-db-down-1&title=Song&artist=Artist', LOGGED_IN));
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.status).toBe('found');
      expect(json.synced).toHaveLength(1);
      expect(json.offsetMs).toBe(0);
    });

    it('still reports a song without lyrics as not found', async () => {
      const { lookupLyrics } = await import('@/lib/lyricsLookup');
      vi.mocked(lookupLyrics).mockResolvedValue({
        result: null,
        matchedStep: 'none',
        hasUpstreamError: false,
      } as Awaited<ReturnType<typeof lookupLyrics>>);

      const res = await GET(new NextRequest('http://localhost:3000/api/lyrics?trackId=track-db-down-2&title=Song&artist=Artist', LOGGED_IN));
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.status).toBe('not_found');
      expect(json.notFound).toBe(true);
    });
  });

  describe('PATCH /api/lyrics', () => {
    it.each([undefined, ''])('takes no secret when the server has none (%j)', async (unset) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      if (unset === undefined) delete process.env.SCRAPBOOK_ADMIN_SECRET;
      else process.env.SCRAPBOOK_ADMIN_SECRET = unset;
      const req = (method: string) => new NextRequest('http://localhost:3000/api/lyrics', { method, headers: { 'x-scrapbook-secret': '' }, body: '{}' });
      expect((await POST(req('POST'))).status).toBe(401);
      expect((await PATCH(req('PATCH'))).status).toBe(401);
    });

    it('rejects requests without valid x-scrapbook-secret with 401', async () => {
      const req = new NextRequest('http://localhost:3000/api/lyrics', {
        method: 'PATCH',
        headers: { 'x-scrapbook-secret': 'wrong-secret' },
        body: JSON.stringify({ trackId: 't1', offsetMs: 100 }),
      });

      const res = await PATCH(req);
      expect(res.status).toBe(401);
      const json = await res.json();
      expect(json.error).toBe('Unauthorized');
    });

    it('rejects invalid payload with 400', async () => {
      const req = new NextRequest('http://localhost:3000/api/lyrics', {
        method: 'PATCH',
        headers: { 'x-scrapbook-secret': 'test-admin-secret' },
        body: JSON.stringify({ trackId: '', offsetMs: 'invalid' }),
      });

      const res = await PATCH(req);
      expect(res.status).toBe(400);
    });

    it('clamps offsetMs to [-5000, 5000] and updates DB', async () => {
      let insertedValues: any = null;
      let conflictSet: any = null;

      mockInsert.mockReturnValue({
        values: (val: any) => {
          insertedValues = val;
          return {
            onConflictDoUpdate: (args: any) => {
              conflictSet = args.set;
              return Promise.resolve();
            },
          };
        },
      });

      // Test upper clamp: 8000 -> 5000
      const reqUpper = new NextRequest('http://localhost:3000/api/lyrics', {
        method: 'PATCH',
        headers: { 'x-scrapbook-secret': 'test-admin-secret' },
        body: JSON.stringify({ trackId: 'track-clamp', offsetMs: 8000 }),
      });

      const resUpper = await PATCH(reqUpper);
      expect(resUpper.status).toBe(200);
      const jsonUpper = await resUpper.json();
      expect(jsonUpper.offsetMs).toBe(5000);
      expect(insertedValues.offsetMs).toBe(5000);
      expect(conflictSet.offsetMs).toBe(5000);

      // Test lower clamp: -7000 -> -5000
      const reqLower = new NextRequest('http://localhost:3000/api/lyrics', {
        method: 'PATCH',
        headers: { 'x-scrapbook-secret': 'test-admin-secret' },
        body: JSON.stringify({ trackId: 'track-clamp', offsetMs: -7000 }),
      });

      const resLower = await PATCH(reqLower);
      expect(resLower.status).toBe(200);
      const jsonLower = await resLower.json();
      expect(jsonLower.offsetMs).toBe(-5000);
      expect(insertedValues.offsetMs).toBe(-5000);
      expect(conflictSet.offsetMs).toBe(-5000);
    });
  });

  describe('POST /api/lyrics', () => {
    it('accepts range block pastes and saves as synced manual lyrics', async () => {
      let insertedValues: any = null;

      mockInsert.mockReturnValue({
        values: (val: any) => {
          insertedValues = val;
          return {
            onConflictDoUpdate: () => ({
              returning: () => [{ offsetMs: 0 }],
            }),
          };
        },
      });

      const lyricsInput = `• 0:19 – 0:35 | first line
second line
• 0:35 – 0:50 | third line`;

      const req = new NextRequest('http://localhost:3000/api/lyrics', {
        method: 'POST',
        headers: { 'x-scrapbook-secret': 'test-admin-secret' },
        body: JSON.stringify({
          trackId: 'track-range-1',
          lyrics: lyricsInput,
        }),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const json = await res.json();

      expect(json.success).toBe(true);
      expect(json.source).toBe('manual');
      expect(json.warning).toBeUndefined();

      // Check DB values
      expect(insertedValues.spotifyId).toBe('track-range-1');
      expect(insertedValues.source).toBe('manual');
      expect(insertedValues.synced).toBe(
        '[00:19.00] first line\n[00:27.00] second line\n[00:35.00] third line'
      );
      expect(insertedValues.plain).toBe('first line\nsecond line\nthird line');

      // Check parsed synced output in JSON response
      expect(json.synced).toHaveLength(3);
      expect(json.synced[0].timeMs).toBe(19000);
      expect(json.synced[0].text).toBe('first line');
      expect(json.synced[1].timeMs).toBe(27000);
      expect(json.synced[1].text).toBe('second line');
      expect(json.synced[2].timeMs).toBe(35000);
      expect(json.synced[2].text).toBe('third line');
    });

    it('falls back to plain text when timestamps are not ascending and tells the user why', async () => {
      let insertedValues: any = null;

      mockInsert.mockReturnValue({
        values: (val: any) => {
          insertedValues = val;
          return {
            onConflictDoUpdate: () => ({
              returning: () => [{ offsetMs: 0 }],
            }),
          };
        },
      });

      // Out of order: 0:40 then 0:20
      const invalidLyrics = `• 0:40 – 0:50 | later line
• 0:20 – 0:30 | earlier line`;

      const req = new NextRequest('http://localhost:3000/api/lyrics', {
        method: 'POST',
        headers: { 'x-scrapbook-secret': 'test-admin-secret' },
        body: JSON.stringify({
          trackId: 'track-invalid-order',
          lyrics: invalidLyrics,
        }),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const json = await res.json();

      expect(json.success).toBe(true);
      expect(json.source).toBe('manual');
      expect(json.synced).toBeNull();
      expect(json.plain).toBe('later line\nearlier line');
      expect(json.warning).toContain('Timestamps must be ascending');

      expect(insertedValues.synced).toBeNull();
      expect(insertedValues.plain).toBe('later line\nearlier line');
    });

    it('falls back to plain text when timestamp exceeds track duration (+5s buffer)', async () => {
      let insertedValues: any = null;

      mockInsert.mockReturnValue({
        values: (val: any) => {
          insertedValues = val;
          return {
            onConflictDoUpdate: () => ({
              returning: () => [{ offsetMs: 0 }],
            }),
          };
        },
      });

      // Track is 180s (3:00). Max allowed is 185s. Line is at 3:15 (195s)
      const lyricsExceedingDuration = `• 3:00 – 3:15 | line exceeding track length`;

      const req = new NextRequest('http://localhost:3000/api/lyrics', {
        method: 'POST',
        headers: { 'x-scrapbook-secret': 'test-admin-secret' },
        body: JSON.stringify({
          trackId: 'track-exceed-dur',
          lyrics: lyricsExceedingDuration,
          durationMs: 180000,
        }),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const json = await res.json();

      expect(json.success).toBe(true);
      expect(json.source).toBe('manual');
      expect(json.synced).toBeNull();
      expect(json.plain).toBe('line exceeding track length');
      expect(json.warning).toContain('exceeds track duration');

      expect(insertedValues.synced).toBeNull();
      expect(insertedValues.plain).toBe('line exceeding track length');
    });

    it('saves as plain text when forcePlain is true', async () => {
      let insertedValues: any = null;

      mockInsert.mockReturnValue({
        values: (val: any) => {
          insertedValues = val;
          return {
            onConflictDoUpdate: () => ({
              returning: () => [{ offsetMs: 0 }],
            }),
          };
        },
      });

      const rangeInput = `• 0:19 – 0:35 | first line
• 0:35 – 0:50 | second line`;

      const req = new NextRequest('http://localhost:3000/api/lyrics', {
        method: 'POST',
        headers: { 'x-scrapbook-secret': 'test-admin-secret' },
        body: JSON.stringify({
          trackId: 'track-force-plain',
          lyrics: rangeInput,
          forcePlain: true,
        }),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const json = await res.json();

      expect(json.synced).toBeNull();
      expect(json.plain).toBe('first line\nsecond line');
      expect(insertedValues.synced).toBeNull();
      expect(insertedValues.plain).toBe('first line\nsecond line');
    });
  });
});
