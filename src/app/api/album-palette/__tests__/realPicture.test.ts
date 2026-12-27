import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../route';

// A 24 px blue square. The other tests use no real picture, so they stay green when the reader itself is broken:
// the route then answers with the standard pink for every song.
const PICTURES = {
  'image/png': 'iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAMAAADXqc3KAAAAA1BMVEUUWshpvskqAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAD0lEQVQoz2NgGAWjgPoAAAJYAAF1NoZ3AAAAAElFTkSuQmCC',
  'image/jpeg':
    '/9j/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAYABgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFgEBAQEAAAAAAAAAAAAAAAAAAAUG/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AhgNMjAAAAAAP/9k=',
};

describe('/api/album-palette with a real picture', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(Object.entries(PICTURES))('reads the color of a picture of the type %s', async (type, base64) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(Buffer.from(base64, 'base64'), { headers: { 'content-type': type } })),
    );
    const url = encodeURIComponent('https://i.scdn.co/image/blue');
    const res = await GET(new Request(`http://127.0.0.1:3000/api/album-palette?url=${url}`));

    expect(res.headers.get('Cache-Control')).toContain('immutable'); // the answer without a color is kept for 60 s only
    const [red, green, blue] = (await res.json()).vibrant.match(/[0-9a-f]{2}/gi).map((part: string) => parseInt(part, 16));
    expect(blue).toBeGreaterThan(red + 60);
    expect(blue).toBeGreaterThan(green + 60);
  });

  // file-type 16 looks for more than 100 kinds of files, and a broken video header can keep it busy for ever. The
  // package in vendor/ knows pictures only. A PDF shows which of the two jimp gets, without a file that hangs.
  it('jimp gets the small package that knows only pictures', async () => {
    const fromJimp = createRequire(createRequire(import.meta.url).resolve('@jimp/core'));
    expect(await fromJimp('file-type').fromBuffer(Buffer.from('%PDF-1.7 '.padEnd(64)))).toBeUndefined();
  });
});
