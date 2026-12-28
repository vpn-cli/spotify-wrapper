// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/server/spotifyAuthUser', () => ({ getAuthenticatedSpotifyUserId: vi.fn() }));
vi.mock('@/mocks/spotify/config', () => ({ isSpotifyMockMode: () => false }));

import { getAuthenticatedSpotifyUserId } from '@/lib/server/spotifyAuthUser';
import { GET } from '../route';

const login = vi.mocked(getAuthenticatedSpotifyUserId);
const ask = async (zone: string, headers: Record<string, string> = { 'sec-fetch-site': 'same-origin' }) => {
  const answer = await GET(new Request(`https://music.example/api/new-year?zone=${encodeURIComponent(zone)}`, { headers }));
  return { status: answer.status, body: await answer.json() };
};

beforeEach(() => {
  login.mockReset().mockResolvedValue({ ok: true, userId: 'somebody' });
  vi.stubEnv('NEW_YEAR_FRIEND', JSON.stringify({ name: 'Mika', place: 'Japan', zone: 'Asia/Tokyo', friendOf: 'owner' }));
});
afterEach(() => vi.unstubAllEnvs());

describe('whom the app greets at New Year', () => {
  it('gives the name to a phone on the clock of the friend, also under the old name of the zone', async () => {
    expect(await ask('Asia/Tokyo')).toEqual({ status: 200, body: { friend: { name: 'Mika' } } });
    expect((await ask('Japan')).body).toEqual({ friend: { name: 'Mika' } });
  });

  it('gives nobody else a name: another country, the same hour in another country, or a zone that does not exist', async () => {
    for (const zone of ['Asia/Kolkata', 'Asia/Seoul', 'Nowhere/Land', '']) expect(await ask(zone)).toEqual({ status: 200, body: { friend: null } });
  });

  it('gives the card to the one person who has the friend', async () => {
    login.mockResolvedValue({ ok: true, userId: 'owner' });
    expect((await ask('Asia/Kolkata')).body).toEqual({ friend: { name: 'Mika', place: 'Japan', zone: 'Asia/Tokyo' } });
  });

  it('tells a stranger and another website nothing', async () => {
    login.mockResolvedValue({ ok: false, reason: 'unauthenticated' });
    const stranger = await ask('Asia/Tokyo');
    expect(stranger.status).toBe(401);
    const otherSite = await ask('Asia/Tokyo', { 'sec-fetch-site': 'cross-site' });
    expect(otherSite.status).toBe(403);
    expect(JSON.stringify([stranger, otherSite])).not.toContain('Mika');
  });

  it('says "later" when Spotify does not answer, so that the app asks again', async () => {
    login.mockResolvedValue({ ok: false, reason: 'upstream' });
    expect((await ask('Asia/Tokyo')).status).toBe(503);
  });

  it('works without a friend, and with a setting that can not be read, and does not ask Spotify then', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const setting of ['', '{"name":"Mika"', '{"name":"Mika","place":"Japan","zone":"Nowhere/Land"}', '"Mika"', 'null']) {
      vi.stubEnv('NEW_YEAR_FRIEND', setting);
      expect(await ask('Asia/Tokyo')).toEqual({ status: 200, body: { friend: null } });
    }
    expect(login).not.toHaveBeenCalled();
    expect(JSON.stringify(warn.mock.calls)).not.toContain('Mika');
    warn.mockRestore();
  });
});
