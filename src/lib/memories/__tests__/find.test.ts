// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Memory } from '@/store/useMemoriesStore';
import { findMemories, yearsAgoToday } from '../find';

const memory = (id: string, createdAt: string, note = ''): Memory => ({
  id, spotifyUri: `spotify:track:${id}`, entityType: 'track', note, createdAt, updatedAt: createdAt,
});
const list = [
  memory('b', '2025-03-01T12:00:00Z', 'Road trip to Goa'),
  memory('a', '2026-01-10T12:00:00Z', 'First concert'),
  memory('c', '2024-07-05T12:00:00Z', 'Rainy evening'),
];
const about: Record<string, { name: string; artists: { name: string }[] }> = {
  a: { name: 'Halo', artists: [{ name: 'Beyoncé' }] },
  b: { name: 'Yellow', artists: [{ name: 'Coldplay' }] },
};
const find = (query: string, sort: 'newest' | 'oldest' | 'name' = 'newest') =>
  findMemories(list, query, sort, (m) => about[m.id]).map((m) => m.id);

describe('findMemories', () => {
  it('finds words of the note, the song and the artist, in any order and without accents', () => {
    expect(find('goa')).toEqual(['b']);
    expect(find('coldplay road')).toEqual(['b']);
    expect(find('beyonce')).toEqual(['a']);
    expect(find('coldplay concert')).toEqual([]);
  });

  it('sorts by date and by name, and leaves the list itself alone', () => {
    expect(find('')).toEqual(['a', 'b', 'c']);
    expect(find('', 'oldest')).toEqual(['c', 'b', 'a']);
    // The third one has no name yet.
    expect(find('', 'name')).toEqual(['a', 'b', 'c']);
    expect(list.map((m) => m.id)).toEqual(['b', 'a', 'c']);
  });
});

describe('yearsAgoToday', () => {
  const today = new Date(2026, 11, 23, 9);
  const saved = (y: number, m: number, d: number) => memory('x', new Date(y, m, d, 21).toISOString());
  it('counts the years on the same day, and nothing on other days or today itself', () => {
    expect(yearsAgoToday(saved(2024, 11, 23), today)).toBe(2);
    expect(yearsAgoToday(saved(2025, 11, 22), today)).toBe(0);
    expect(yearsAgoToday(saved(2026, 11, 23), today)).toBe(0);
  });
});
