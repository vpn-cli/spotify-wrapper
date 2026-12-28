// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/server/spotifyAuthUser', () => ({ getAuthenticatedSpotifyUserId: vi.fn() }));
vi.mock('@/mocks/spotify/config', () => ({ isSpotifyMockMode: () => false }));

import { getAuthenticatedSpotifyUserId } from '@/lib/server/spotifyAuthUser';
import { GET } from '../route';

const login = vi.mocked(getAuthenticatedSpotifyUserId);
const FRIEND = { name: 'Mika', id: 'friend', place: 'Japan', zone: 'Asia/Tokyo', friendOf: 'owner' };
const as = (userId: string) => login.mockResolvedValue({ ok: true, userId });
const ask = async (headers: Record<string, string> = { 'sec-fetch-site': 'same-origin' }, query = '') => {
  const answer = await GET(new Request(`https://music.example/api/new-year${query}`, { headers }));
  return { status: answer.status, body: await answer.json() };
};

beforeEach(() => {
  login.mockReset();
  as('friend');
  vi.stubEnv('NEW_YEAR_FRIEND', JSON.stringify(FRIEND));
});
afterEach(() => vi.unstubAllEnvs());

describe('whom the app greets at New Year', () => {
  it('gives the name to the login of the friend', async () => {
    expect(await ask()).toEqual({ status: 200, body: { friend: { name: 'Mika' } } });
  });

  it('gives nobody else the name, also not on the clock of the friend or with the id of the friend in the address', async () => {
    for (const userId of ['somebody', 'FRIEND', 'friend2', '']) {
      as(userId);
      expect(await ask(undefined, '?zone=Asia/Tokyo&id=friend')).toEqual({ status: 200, body: { friend: null } });
    }
  });

  it('gives the card to the one person who has the friend', async () => {
    as('owner');
    expect((await ask()).body).toEqual({ friend: { name: 'Mika', place: 'Japan', zone: 'Asia/Tokyo' } });
  });

  it('tells a stranger and another website nothing', async () => {
    login.mockResolvedValue({ ok: false, reason: 'unauthenticated' });
    const stranger = await ask();
    expect(stranger.status).toBe(401);
    const otherSite = await ask({ 'sec-fetch-site': 'cross-site' });
    expect(otherSite.status).toBe(403);
    expect(JSON.stringify([stranger, otherSite])).not.toContain('Mika');
  });

  it('says "later" when Spotify does not answer, so that the app asks again', async () => {
    login.mockResolvedValue({ ok: false, reason: 'upstream' });
    expect((await ask()).status).toBe(503);
  });

  it('works without a friend, and with a setting that can not be read, and does not ask Spotify then', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const without = (more: object) => JSON.stringify({ ...FRIEND, ...more });
    for (const setting of ['', '{"name":"Mika"', without({ id: '' }), without({ friendOf: undefined }), without({ zone: undefined }), without({ zone: 'Nowhere/Land' }), '"Mika"', 'null']) {
      vi.stubEnv('NEW_YEAR_FRIEND', setting);
      expect(await ask()).toEqual({ status: 200, body: { friend: null } });
    }
    expect(login).not.toHaveBeenCalled();
    expect(JSON.stringify(warn.mock.calls)).not.toContain('Mika');
    warn.mockRestore();
  });
});
