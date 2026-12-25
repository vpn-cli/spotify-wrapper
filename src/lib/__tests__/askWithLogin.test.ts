// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getFreshToken = vi.hoisted(() => vi.fn());
vi.mock('@/lib/spotifyClient', () => ({ getFreshToken }));

import { prefetchLyrics } from '@/components/music/lyrics/useLyrics';
import { turnWidgetOff } from '@/components/pwa/widgetSetup';
import { askWithLogin } from '../askWithLogin';

const LOGIN_OVER = () => new Response('{}', { status: 401 });
const ask = vi.fn<typeof fetch>();

describe('a login that has just run out', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', ask);
    ask.mockReset();
    getFreshToken.mockReset().mockResolvedValue('new');
  });

  it('is renewed once, and the same question goes out again', async () => {
    ask.mockResolvedValueOnce(LOGIN_OVER()).mockResolvedValueOnce(Response.json({ ok: true }));
    expect((await askWithLogin(() => fetch('/api/x'))).status).toBe(200);
    expect(getFreshToken).toHaveBeenCalledTimes(1);

    ask.mockImplementation(async () => LOGIN_OVER());
    expect((await askWithLogin(() => fetch('/api/x'))).status).toBe(401);
    expect(ask).toHaveBeenCalledTimes(4);
  });

  it('is not asked for twice when the person is not logged in', async () => {
    getFreshToken.mockResolvedValue(null);
    ask.mockResolvedValue(LOGIN_OVER());
    expect((await askWithLogin(() => fetch('/api/x'))).status).toBe(401);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('does not take the lyrics or the widget steps away', async () => {
    ask.mockResolvedValueOnce(LOGIN_OVER()).mockResolvedValueOnce(Response.json({ synced: null, plain: 'words' }));
    expect((await prefetchLyrics('song'))?.plain).toBe('words');
    ask.mockResolvedValueOnce(LOGIN_OVER()).mockResolvedValueOnce(Response.json({}));
    await expect(turnWidgetOff()).resolves.toBeUndefined();
  });
});
