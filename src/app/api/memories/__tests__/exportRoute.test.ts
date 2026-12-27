// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const rows = [
  {
    id: 'a', spotifyUserId: 'me', spotifyUri: 'spotify:track:abc', entityType: 'track', note: 'First dance',
    category: null, dateLabel: 'June', createdAt: '2026-06-01T10:00:00.000Z', updatedAt: '2026-06-02T10:00:00.000Z',
  },
];
const saved = vi.fn();

vi.mock('@/db', () => ({
  db: {
    select: () => ({ from: () => ({ where: () => Object.assign(Promise.resolve([{ total: rows.length }]), { orderBy: async () => rows }) }) }),
    insert: () => ({ values: (entries: unknown) => (saved(entries), { onConflictDoNothing: async () => {} }) }),
  },
  memories: {},
}));
vi.mock('@/lib/server/spotifyAuthUser', () => ({ getAuthenticatedSpotifyUserId: vi.fn() }));

import { GET } from '../export/route';
import { POST as importMemories } from '../import/route';
import { getAuthenticatedSpotifyUserId } from '@/lib/server/spotifyAuthUser';

const originalLive = process.env.SPOTIFY_LIVE;
beforeEach(() => {
  process.env.SPOTIFY_LIVE = '1';
  saved.mockReset();
});
afterEach(() => {
  if (originalLive === undefined) delete process.env.SPOTIFY_LIVE;
  else process.env.SPOTIFY_LIVE = originalLive;
});

describe('/api/memories/export', () => {
  it('gives a file that the import puts back as it was', async () => {
    vi.mocked(getAuthenticatedSpotifyUserId).mockResolvedValue({ ok: true, userId: 'me' });
    const file = await GET();
    expect(file.headers.get('content-disposition')).toMatch(/^attachment; filename="memories-\d{4}-\d\d-\d\d\.json"$/);
    const text = await file.text();
    expect(text).not.toContain('spotifyUserId');

    const res = await importMemories(new NextRequest('http://127.0.0.1:3000/api/memories/import', { method: 'POST', body: text }));
    expect(await res.json()).toEqual({ success: true, count: 1 });
    expect(saved.mock.calls[0][0][0]).toMatchObject({
      spotifyUri: 'spotify:track:abc', entityType: 'track', note: 'First dance', dateLabel: 'June', createdAt: new Date(rows[0].createdAt),
    });
  });

  it('gives nothing to somebody who is not logged in', async () => {
    vi.mocked(getAuthenticatedSpotifyUserId).mockResolvedValue({ ok: false, reason: 'unauthenticated' });
    expect((await GET()).status).toBe(401);
  });
});
