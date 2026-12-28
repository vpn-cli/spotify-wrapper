// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isShareId, isTrackId, shareIdFor } from '../shareId';

describe('the ids of shared songs', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('one song has one short id, and another song has another', () => {
    const id = shareIdFor('63OQupATfueTdZMWTxW03A');
    expect(shareIdFor('63OQupATfueTdZMWTxW03A')).toBe(id);
    expect(isShareId(id)).toBe(true);
    const many = Array.from({ length: 5000 }, (_, i) => shareIdFor(`track${i}`));
    expect(new Set(many).size).toBe(5000);
    expect(many.every(isShareId)).toBe(true);
  });

  it('nobody can work out the link of a song without the key of the server', () => {
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'one');
    const one = shareIdFor('63OQupATfueTdZMWTxW03A');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'two');
    expect(shareIdFor('63OQupATfueTdZMWTxW03A')).not.toBe(one);
  });

  it.each(['', 'abc', 'kBTKEjN1mp0', 'kBTKEjN1m-', 'kBTKEjN1m\n', 'kBTKEjN1mé', '../../etc/', '<script>aa'])(
    'refuses %j as a link id',
    (value) => expect(isShareId(value)).toBe(false),
  );

  it.each([undefined, null, 5, {}, ['63OQupATfueTdZMWTxW03A'], '63OQupATfueTdZMWTxW03', '63OQupATfueTdZMWTxW03A?', 'track_mock_1'])(
    'refuses %j as a track id',
    (value) => expect(isTrackId(value)).toBe(false),
  );
});
