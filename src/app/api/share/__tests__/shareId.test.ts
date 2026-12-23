import { describe, expect, it } from 'vitest';
import { isShareId, isTrackId, shareIdFor } from '../shareId';

describe('the ids of shared songs', () => {
  it('one song has one short id, and another song has another', () => {
    const id = shareIdFor('63OQupATfueTdZMWTxW03A');
    // Links that people already sent use this value, so it must not change.
    expect(id).toBe('kBTKEjN1mp');
    expect(isShareId(id)).toBe(true);
    const many = Array.from({ length: 5000 }, (_, i) => shareIdFor(`track${i}`));
    expect(new Set(many).size).toBe(5000);
    expect(many.every(isShareId)).toBe(true);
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
