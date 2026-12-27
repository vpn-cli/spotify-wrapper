// @vitest-environment node
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const APP = 'https://app.example';
const PUBLIC = join(process.cwd(), 'public');
type Handler = (event: any) => void;

let on: Record<string, Handler>;
let saved: Map<string, Map<string, string>>;
let internet: ReturnType<typeof vi.fn>;

/** Runs the real public/sw.js with a small pretend browser around it. */
beforeEach(() => {
  on = {};
  saved = new Map([['old-build', new Map([['/', 'old app']])]]);
  internet = vi.fn(async (request: any) => `live ${new URL(request.url).pathname}`);
  const caches = {
    keys: async () => [...saved.keys()],
    delete: async (key: string) => saved.delete(key),
    open: async (key: string) => ({
      addAll: async (requests: { url: string }[]) => {
        saved.set(key, new Map(requests.map((r) => [r.url, `saved ${r.url}`])));
      },
    }),
    match: async (path: string) => [...saved.values()].map((files) => files.get(path)).find(Boolean),
  };
  const self = {
    location: { origin: APP },
    addEventListener: (name: string, handler: Handler) => (on[name] = handler),
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  class FakeRequest {
    constructor(public url: string) {}
  }
  new Function('self', 'caches', 'fetch', 'Request', readFileSync(join(PUBLIC, 'sw.js'), 'utf8'))(self, caches, internet, FakeRequest);
});

const run = async (name: string) => {
  let work: Promise<unknown> = Promise.resolve();
  on[name]({ waitUntil: (p: Promise<unknown>) => (work = p) });
  await work;
};
const ask = async (path: string, request: Record<string, unknown> = {}) => {
  let answer: Promise<unknown> | undefined;
  on.fetch({
    request: { url: `${APP}${path}`, method: 'GET', mode: 'cors', destination: '', headers: new Headers(), ...request },
    respondWith: (p: Promise<unknown>) => (answer = p),
  });
  return answer;
};
const goOffline = () => internet.mockRejectedValue(new TypeError('Failed to fetch'));

describe('the service worker', () => {
  it('shows the offline page, with its font and sticker, when the app cannot load', async () => {
    await run('install');
    await run('activate');
    goOffline();
    expect(await ask('/', { mode: 'navigate' })).toBe('saved /offline.html');
    expect(await ask('/?view=widget', { mode: 'navigate' })).toBe('saved /offline.html');
    expect(await ask('/fonts/fredoka-v17-latin.woff2', { destination: 'font' })).toBe('saved /fonts/fredoka-v17-latin.woff2');
    expect(await ask('/stickers/snoopy-v1/r5c1.png', { destination: 'image' })).toBe('saved /stickers/snoopy-v1/r5c1.png');
  });

  it('always gives the live app when there is internet, and removes old saved builds', async () => {
    await run('install');
    await run('activate');
    expect(await ask('/', { mode: 'navigate' })).toBe('live /');
    expect([...saved.keys()]).toEqual(['offline-v1']);
    expect([...saved.get('offline-v1')!.keys()]).not.toContain('/');
  });

  it('leaves music, pictures and the app\'s own requests alone', async () => {
    expect(await ask('/api/spotify/proxy/me')).toBeUndefined();
    expect(await ask('/videos/a.mp4', { destination: 'video' })).toBeUndefined();
    expect(await ask('/', { method: 'POST' })).toBeUndefined();
  });

  it('saves only files that are there, and every file that the offline page uses', async () => {
    await run('install');
    const files = [...saved.get('offline-v1')!.keys()];
    for (const file of files) expect(existsSync(join(PUBLIC, file)), file).toBe(true);
    const page = readFileSync(join(PUBLIC, 'offline.html'), 'utf8');
    const used = [...page.matchAll(/(?:src="|url\()(\/[^")]+)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    expect(files).toEqual(expect.arrayContaining(used));
  });
});
