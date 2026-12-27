// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { detectLyrics, hasRangeTimestamps, isNonLyricLabel, parseLrc, parseRangeBlocks, stripTimestamps } from '../lyrics';
import { extractPlainFromLrc, isCloseMatch } from '../lyricsLookup';

/** Lyrics come from an open list, so a line can hold anything. One slow line keeps the server from everybody. */
const LIMIT_MS = 200;
const LINES = {
  'spaces': ' '.repeat(20_000),
  'spaces, then a word': `${' '.repeat(20_000)}x`,
  'a time and spaces': `0:01 - 0:02${' '.repeat(20_000)}x`,
  'a word, spaces and a word': `x${' '.repeat(60_000)}x`,
  'points, then a word': `x${'.'.repeat(60_000)}x`,
};
const STEPS: Record<string, (line: string) => unknown> = {
  hasRangeTimestamps, parseRangeBlocks, stripTimestamps, isNonLyricLabel, extractPlainFromLrc, detectLyrics,
  parseLrc: (line) => parseLrc(`[00:01.00]${line}`),
  isCloseMatch: (line) => isCloseMatch({ title: 'Song', artist: 'Artist' }, { trackName: line, artistName: `Artist${line}` }),
};

describe('a very long line of lyrics', () => {
  it.each(Object.keys(STEPS))('does not slow down %s', (step) => {
    for (const [name, line] of Object.entries(LINES)) {
      const start = performance.now();
      STEPS[step](line);
      expect(performance.now() - start, name).toBeLessThan(LIMIT_MS);
    }
  });

  it('gives the same answers for normal lines', () => {
    expect(stripTimestamps('  •  0:01 - 0:05   Hello   there')).toBe('Hello there');
    expect(parseRangeBlocks('0:01 - 0:05\nHello').lines.map((line) => line.text)).toEqual(['Hello']);
    expect(hasRangeTimestamps('Hello  there')).toBe(false);
    expect(isNonLyricLabel('[ Chorus ]')).toBe(true);
  });
});
