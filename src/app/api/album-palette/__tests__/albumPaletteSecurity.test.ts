// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GET } from '../route';

// Phase 8c.2 task 1: the palette route fetches only same-origin relative image
// paths and HTTPS images on Spotify's image hosts. Everything else is a 400,
// and the route never sends a request for a rejected URL.

const ORIGIN = 'http://127.0.0.1:3001';
const call = (url: string) =>
  GET(new Request(`${ORIGIN}/api/album-palette?url=${encodeURIComponent(url)}`));

const imageResponse = (init: { status?: number; headers?: Record<string, string>; body?: BodyInit | null } = {}) =>
  new Response(init.body ?? new Uint8Array([1, 2, 3]), {
    status: init.status ?? 200,
    headers: { 'content-type': 'image/jpeg', ...(init.headers ?? {}) },
  });

describe('/api/album-palette URL policy', () => {
  const originalFetch = global.fetch;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('rejects with 400 and never fetches', () => {
    const rejected: Array<[string, string]> = [
      ['another host', 'https://evil.example.com/cover.jpg'],
      ['a look-alike host', 'https://i.scdn.co.evil.example.com/image/abc'],
      ['a suffix-only match', 'https://eviliscdn.co/image/abc'],
      ['plain http on an allowed host', 'http://i.scdn.co/image/abc'],
      ['an IPv4 address', 'https://169.254.169.254/latest/meta-data'],
      ['a loopback IPv4 address', 'https://127.0.0.1:3000/soundscape_ref/finalui.png'],
      ['an IPv6 address', 'https://[::1]/cover.jpg'],
      ['localhost', 'https://localhost/cover.jpg'],
      ['http localhost', 'http://localhost:3000/cover.jpg'],
      ['credentials in the URL', 'https://user:pass@i.scdn.co/image/abc'],
      ['an allowed host hidden behind userinfo', 'https://i.scdn.co@evil.example.com/image/abc'],
      ['a non-default port', 'https://i.scdn.co:8443/image/abc'],
      ['a file: URL', 'file:///etc/passwd'],
      ['a data: URL', 'data:image/png;base64,AAAA'],
      ['a protocol-relative URL', '//evil.example.com/cover.jpg'],
      ['a backslash protocol-relative URL', '/\\evil.example.com/cover.jpg'],
      ['a relative path that climbs out', '/soundscape_ref/../../etc/passwd.png'],
      ['a relative path that is not an image', '/api/spotify/session'],
      ['a relative path to another API route', '/api/album-palette?url=https://evil.example.com/a.png'],
      ['a bare word', 'cover.jpg'],
    ];

    it.each(rejected)('%s', async (_label, url) => {
      const res = await call(url);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toBeTruthy();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('allows', () => {
    const allowed: Array<[string, string]> = [
      ['album art on i.scdn.co', 'https://i.scdn.co/image/ab67616d0000b273abc'],
      ['a playlist mosaic', 'https://mosaic.scdn.co/640/ab67616d0000b273abc'],
      ['a custom playlist cover (ak)', 'https://image-cdn-ak.spotifycdn.com/image/ab67706c0000da84abc'],
      ['a custom playlist cover (fa)', 'https://image-cdn-fa.spotifycdn.com/image/ab67706c0000da84abc'],
    ];

    it.each(allowed)('%s', async (_label, url) => {
      await call(url);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(String(fetchMock.mock.calls[0][0])).toBe(url);
    });

    it('a same-origin relative image path, fetched from the request origin', async () => {
      await call('/soundscape_ref/finalui.png');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(String(fetchMock.mock.calls[0][0])).toBe(`${ORIGIN}/soundscape_ref/finalui.png`);
    });
  });

  describe('redirects', () => {
    it('never lets fetch follow redirects on its own', async () => {
      await call('https://i.scdn.co/image/abc');
      const init = fetchMock.mock.calls[0][1] as RequestInit;
      expect(init?.redirect).toBe('manual');
    });

    it.each([
      ['another host', 'https://evil.example.com/a.jpg'],
      ['the metadata IP', 'http://169.254.169.254/latest/meta-data'],
      ['localhost', 'http://localhost:3000/api/spotify/session'],
      ['plain http on an allowed host', 'http://i.scdn.co/image/abc'],
    ])('rejects a redirect to %s with 400', async (_label, location) => {
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location } }));
      const res = await call('https://i.scdn.co/image/abc');
      expect(res.status).toBe(400);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('follows a redirect to another allowed host', async () => {
      fetchMock.mockResolvedValueOnce(
        new Response(null, { status: 302, headers: { location: 'https://mosaic.scdn.co/640/abc' } })
      );
      await call('https://i.scdn.co/image/abc');
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(String(fetchMock.mock.calls[1][0])).toBe('https://mosaic.scdn.co/640/abc');
    });

    it('rejects a redirect chain that is too long', async () => {
      fetchMock.mockImplementation(async () =>
        new Response(null, { status: 302, headers: { location: 'https://i.scdn.co/image/loop' } })
      );
      const res = await call('https://i.scdn.co/image/abc');
      expect(res.status).toBe(400);
      expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(4);
    });
  });

  describe('response checks', () => {
    it('rejects a response that is not image/* with 400', async () => {
      fetchMock.mockResolvedValueOnce(imageResponse({ headers: { 'content-type': 'text/html' } }));
      const res = await call('https://i.scdn.co/image/abc');
      expect(res.status).toBe(400);
    });

    it('rejects a response with no content-type with 400', async () => {
      const res0 = new Response(new Uint8Array([1, 2, 3]), { status: 200 });
      res0.headers.delete('content-type');
      fetchMock.mockResolvedValueOnce(res0);
      const res = await call('https://i.scdn.co/image/abc');
      expect(res.status).toBe(400);
    });

    it('rejects a declared content-length over the limit with 400', async () => {
      fetchMock.mockResolvedValueOnce(imageResponse({ headers: { 'content-length': String(50 * 1024 * 1024) } }));
      const res = await call('https://i.scdn.co/image/abc');
      expect(res.status).toBe(400);
    });

    it('rejects a streamed body over the limit with 400, without a content-length', async () => {
      const chunk = new Uint8Array(1024 * 1024);
      let sent = 0;
      const body = new ReadableStream<Uint8Array>({
        pull(controller) {
          if (sent++ < 40) controller.enqueue(chunk);
          else controller.close();
        },
      });
      fetchMock.mockResolvedValueOnce(imageResponse({ body }));
      const res = await call('https://i.scdn.co/image/abc');
      expect(res.status).toBe(400);
      expect(sent).toBeLessThan(40);
    });

    it('aborts a request that takes too long and falls back quietly', async () => {
      vi.useFakeTimers();
      fetchMock.mockImplementationOnce(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          })
      );
      const pending = call('https://i.scdn.co/image/abc');
      await vi.advanceTimersByTimeAsync(10_000);
      const res = await pending;
      const init = fetchMock.mock.calls[0][1] as RequestInit;
      expect(init.signal?.aborted).toBe(true);
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('public, max-age=60');
    });
  });
});
