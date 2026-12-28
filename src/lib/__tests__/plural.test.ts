// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { formatCount } from '../plural';

describe('PR-plural: formatCount', () => {
  it('formats 0, 1, 2, and 1,000 songs and tracks', () => {
    expect(formatCount(0, 'song')).toBe('0 songs');
    expect(formatCount(1, 'song')).toBe('1 song');
    expect(formatCount(2, 'song')).toBe('2 songs');
    expect(formatCount(1000, 'song')).toBe('1,000 songs');

    expect(formatCount(0, 'track')).toBe('0 tracks');
    expect(formatCount(1, 'track')).toBe('1 track');
    expect(formatCount(2, 'track')).toBe('2 tracks');
    expect(formatCount(1000, 'track')).toBe('1,000 tracks');
  });
});
