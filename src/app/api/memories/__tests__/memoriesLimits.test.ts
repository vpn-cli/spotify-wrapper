// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const state = vi.hoisted(() => ({ total: 0, saved: [] as unknown[] }));
vi.mock('@/db', () => ({
  db: {
    select: () => ({ from: () => ({ where: async () => [{ total: state.total }] }) }),
    insert: () => ({
      values: (rows: unknown) => {
        state.saved.push(...[rows].flat());
        return { onConflictDoNothing: async () => {}, onConflictDoUpdate: () => ({ returning: async () => [rows] }) };
      },
    }),
  },
  memories: {},
}));
vi.mock('@/lib/server/spotifyAuthUser', () => ({
  getAuthenticatedSpotifyUserId: vi.fn(async () => ({ ok: true, userId: 'me' })),
}));

import { PATCH, POST } from '../route';
import { POST as importMemories } from '../import/route';
import { MAX_MEMORIES } from '../rules';

const originalLive = process.env.SPOTIFY_LIVE;
beforeEach(() => {
  process.env.SPOTIFY_LIVE = '1';
  Object.assign(state, { total: 0, saved: [] });
});
afterEach(() => {
  if (originalLive === undefined) delete process.env.SPOTIFY_LIVE;
  else process.env.SPOTIFY_LIVE = originalLive;
});

const memory = (id = '63OQupATfueTdZMWTxW03A') => ({ spotifyUri: `spotify:track:${id}`, entityType: 'track', note: 'Lake' });
const send = (route: (req: NextRequest) => Promise<Response>, body: unknown) =>
  route(new NextRequest('http://127.0.0.1:3000/api/memories', { method: 'POST', body: JSON.stringify(body) }));

describe('the limits of the memories', () => {
  it('a person can save a memory, up to the last place', async () => {
    state.total = MAX_MEMORIES - 1;
    expect((await send(POST, memory())).status).toBe(200);
    expect(state.saved).toHaveLength(1);
  });

  it('nobody can fill the database', async () => {
    state.total = MAX_MEMORIES;
    expect((await send(POST, memory())).status).toBe(409);
    state.total = MAX_MEMORIES - 1;
    expect((await send(importMemories, [memory('a'), memory('b')])).status).toBe(409);
    expect(state.saved).toEqual([]);
  });

  it('an id has the length of an id', async () => {
    const long = memory('a'.repeat(100_000));
    expect((await send(POST, long)).status).toBe(400);
    expect(await (await send(importMemories, [long])).json()).toEqual({ success: true, count: 0 });
    expect(state.saved).toEqual([]);
  });

  it.each([null, 7, 'text'])('a body that is %j gets an answer, not an error of the server', async (body) => {
    expect((await send(POST, body)).status).toBe(400);
    expect((await send(PATCH, body)).status).toBe(400);
  });
});
