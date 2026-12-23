import type { Memory } from '@/store/useMemoriesStore';

export type MemorySort = 'newest' | 'oldest' | 'name';

export const MEMORY_SORTS: { value: MemorySort; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'name', label: 'A to Z' },
];

/** Small letters without accents, so "beyonce" finds "Beyoncé". */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** What a memory is about, for search and sort: the song, artist or playlist, once Spotify has sent it. */
export type MemoryNames = (memory: Memory) => { name?: string; artists?: { name: string }[] } | undefined;

/** The memories that hold every typed word, in the note, the name, the artist, the date or the category. */
export function findMemories(memories: Memory[], query: string, sort: MemorySort, names: MemoryNames): Memory[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const found = words.length === 0 ? [...memories] : memories.filter((memory) => {
    const about = names(memory);
    const text = plain(
      [memory.note, memory.category, memory.dateLabel, about?.name, ...(about?.artists ?? []).map((a) => a.name)]
        .filter(Boolean)
        .join(' ')
    );
    return words.every((word) => text.includes(word));
  });

  if (sort === 'name') {
    // A memory without a name yet goes last.
    return found.sort((a, b) => {
      const [x, y] = [names(a)?.name, names(b)?.name];
      if (!x || !y) return x ? -1 : y ? 1 : 0;
      return x.localeCompare(y);
    });
  }
  const direction = sort === 'newest' ? -1 : 1;
  return found.sort((a, b) => direction * a.createdAt.localeCompare(b.createdAt));
}

/** How many years ago today the memory was saved, or 0 when it was another day of the year. */
export function yearsAgoToday(memory: Memory, today: Date): number {
  const saved = new Date(memory.createdAt);
  if (saved.getMonth() !== today.getMonth() || saved.getDate() !== today.getDate()) return 0;
  return Math.max(0, today.getFullYear() - saved.getFullYear());
}
