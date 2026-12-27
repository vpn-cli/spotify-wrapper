// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getFreshToken = vi.hoisted(() => vi.fn());
vi.mock('@/lib/spotifyClient', () => ({ getFreshToken }));

const song = { id: 'abc', uri: 'spotify:track:abc', name: 'Yellow', artists: [{ name: 'Coldplay' }] };
const spotifyUrl = 'https://open.spotify.com/track/abc';
const siteUrl = `${window.location.origin}/s/kBTKEjN1mp`;

const request = vi.fn<typeof fetch>();
const share = vi.fn();
const writeText = vi.fn();
const link = () => Response.json({ path: '/s/kBTKEjN1mp' });
const setDevice = (isPhone: boolean) => {
  vi.stubGlobal('matchMedia', () => ({ matches: isPhone }));
  Object.assign(navigator, { share });
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
};
/** The module remembers links, so each test takes a new copy. */
const load = () => import('../shareSong');

describe('shareSong with a link of this site', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('fetch', request);
    request.mockReset().mockImplementation(async () => link());
    share.mockReset().mockResolvedValue(undefined);
    writeText.mockReset().mockResolvedValue(undefined);
    getFreshToken.mockReset().mockResolvedValue(null);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('a phone shares the page of the song on this site', async () => {
    setDevice(true);
    const { shareSong } = await load();
    await shareSong(song);
    expect(share).toHaveBeenCalledWith({ title: 'Yellow by Coldplay', url: siteUrl });
    const [address, options] = request.mock.calls[0];
    expect(address).toBe('/api/share');
    expect(JSON.parse(String(options?.body))).toEqual({ trackId: 'abc' });
  });

  it('a computer copies the page of the song on this site', async () => {
    setDevice(false);
    const { shareSong } = await load();
    await shareSong(song);
    expect(writeText).toHaveBeenCalledWith(siteUrl);
    const { useToastStore } = await import('@/store/toastStore');
    expect(useToastStore.getState().toast?.message).toBe('Link copied');
  });

  it('a computer asks for the picture of the preview when it copies the link, a phone does not', async () => {
    const picture = `${siteUrl}/opengraph-image?1a2b`;
    request.mockImplementation(async (address) =>
      address === '/api/share' ? link() : new Response(`<meta property="og:image" content="${picture}"/>`),
    );
    const asked = () => request.mock.calls.map(([address]) => address);
    setDevice(true);
    const { shareSong } = await load();
    await shareSong(song);
    expect(asked()).toEqual(['/api/share']);

    setDevice(false);
    await shareSong(song);
    await vi.waitFor(() => expect(asked()).toEqual(['/api/share', siteUrl, picture]));
  });

  it('a computer that copies the Spotify link asks for no picture', async () => {
    setDevice(false);
    request.mockImplementation(async () => new Response('{}', { status: 503 }));
    const { shareSong } = await load();
    await shareSong(song);
    expect(writeText).toHaveBeenCalledWith(spotifyUrl);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('a prepared link needs no second request', async () => {
    setDevice(true);
    const { prepareSongLink, shareSong } = await load();
    prepareSongLink(song);
    prepareSongLink(song);
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    await shareSong(song);
    await shareSong(song);
    expect(request).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledTimes(2);
  });

  it('there is nothing to prepare for a local file', async () => {
    const { prepareSongLink } = await load();
    prepareSongLink({ uri: 'spotify:local:a:b:c:1', id: 'x' });
    prepareSongLink(null);
    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    ['refuses', async () => new Response('{}', { status: 503 })],
    ['cannot be reached', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['sends another address', async () => Response.json({ path: '//evil.example/s/x' })],
    ['sends no JSON', async () => new Response('<html>')],
  ])('shares the Spotify link when the server %s, and asks again next time', async (_name, answer) => {
    setDevice(true);
    const { shareSong } = await load();
    request.mockImplementationOnce(answer);
    await shareSong(song);
    expect(share).toHaveBeenLastCalledWith({ title: 'Yellow by Coldplay', url: spotifyUrl });
    await shareSong(song);
    expect(share).toHaveBeenLastCalledWith({ title: 'Yellow by Coldplay', url: siteUrl });
  });

  it('shares the Spotify link after 1.5 seconds, and the late link the next time', async () => {
    vi.useFakeTimers();
    setDevice(true);
    const { shareSong } = await load();
    let answer = (_response: Response) => {};
    request.mockImplementation(() => new Promise((resolve) => (answer = resolve)));

    const first = shareSong(song);
    await vi.advanceTimersByTimeAsync(1_400);
    expect(share).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    await first;
    expect(share).toHaveBeenCalledWith({ title: 'Yellow by Coldplay', url: spotifyUrl });

    answer(link());
    await vi.advanceTimersByTimeAsync(0);
    await shareSong(song);
    expect(share).toHaveBeenLastCalledWith({ title: 'Yellow by Coldplay', url: siteUrl });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('a double tap opens one share sheet and makes one link', async () => {
    setDevice(true);
    const { shareSong } = await load();
    await Promise.all([shareSong(song), shareSong(song)]);
    expect(request).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledTimes(1);
  });

  it('a share sheet that never answers does not block the button for ever', async () => {
    vi.useFakeTimers();
    setDevice(true);
    const { shareSong } = await load();
    share.mockReturnValue(new Promise(() => {}));
    void shareSong(song);
    await vi.advanceTimersByTimeAsync(3_100);
    void shareSong(song);
    await vi.advanceTimersByTimeAsync(0);
    expect(share).toHaveBeenCalledTimes(2);
  });

  it('renews an old login once, and then makes the link', async () => {
    setDevice(true);
    getFreshToken.mockResolvedValue('new-token');
    request.mockImplementationOnce(async () => new Response('{}', { status: 401 }));
    const { shareSong } = await load();
    await shareSong(song);
    expect(getFreshToken).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledWith({ title: 'Yellow by Coldplay', url: siteUrl });
  });

  it('gives a link that is still on its way to the clipboard as a promise, for Safari', async () => {
    setDevice(false);
    const write = vi.fn(async (items: { data: Record<string, Promise<Blob>> }[]) => {
      await items[0].data['text/plain'];
    });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText, write }, configurable: true });
    vi.stubGlobal('ClipboardItem', class { constructor(readonly data: Record<string, Promise<Blob>>) {} });
    const { shareSong } = await load();

    await shareSong(song);
    const blob = await write.mock.calls[0][0][0].data['text/plain'];
    expect(blob.size).toBe(siteUrl.length);
    expect(writeText).not.toHaveBeenCalled();

    // The link is there now, so the plain way is enough.
    await shareSong(song);
    expect(writeText).toHaveBeenCalledWith(siteUrl);
  });
});
