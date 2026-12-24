import React from 'react';
import { render } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { LyricLines } from '../LyricLines';
import type { LyricLine } from '@/lib/lyrics';

// 20 lines, 3 s apart: no interlude dots, so every row is a line.
const LINES: LyricLine[] = Array.from({ length: 20 }, (_, i) => ({
  timeMs: i * 3000,
  text: `line ${i} words`,
  words: [
    { text: 'line', startMs: i * 3000, endMs: i * 3000 + 500 },
    { text: `${i}`, startMs: i * 3000 + 500, endMs: i * 3000 + 1000 },
    { text: 'words', startMs: i * 3000 + 1000, endMs: i * 3000 + 1500 },
  ],
}));

function renderLines(props: { activeLyricIndex: number; isManualBrowsing?: boolean; isReducedMotion?: boolean }) {
  const { container } = render(
    <LyricLines
      lines={LINES}
      activeLyricIndex={props.activeLyricIndex}
      isManualBrowsing={props.isManualBrowsing ?? false}
      isReducedMotion={props.isReducedMotion ?? false}
      lyricsLinesRef={{ current: [] }}
      onLineClick={() => {}}
    />
  );
  return Array.from(container.firstElementChild!.children) as HTMLElement[];
}

// PR-4 with depth (Vipin, 24 Dec 2026): centred lines, and a blur and a fade that grow with the distance
// from the current line. LyricLines.depth.test.tsx has the steps; here: every line, in every state.
describe.each([
  { state: 'line 2 active', activeLyricIndex: 2, isManualBrowsing: false },
  { state: 'browsing by hand', activeLyricIndex: 2, isManualBrowsing: true },
  { state: 'before the first line', activeLyricIndex: -1, isManualBrowsing: false },
])('LyricLines PR-4, $state', ({ activeLyricIndex, isManualBrowsing }) => {
  it('moves nothing that shifts the layout, and only the lines near the current one', () => {
    const rows = renderLines({ activeLyricIndex, isManualBrowsing });
    expect(rows).toHaveLength(LINES.length);
    rows.forEach((row, i) => {
      const isNearby = Math.abs(i - Math.max(activeLyricIndex, 0)) <= 12;
      expect(row.style.transitionProperty).toBe(isNearby ? 'translate, scale, opacity, filter' : 'none');
    });
  });

  it('keeps the current line sharp, and every line sharp while browsing', () => {
    const rows = renderLines({ activeLyricIndex, isManualBrowsing });
    rows.forEach((row, i) => {
      const isSharp = isManualBrowsing || i === Math.max(activeLyricIndex, 0);
      expect(row.style.getPropertyValue('--line-filter') === 'none').toBe(isSharp);
      const opacity = Number(row.style.getPropertyValue('--line-opacity'));
      if (isSharp) expect(opacity).toBe(1);
      else expect(opacity).toBeGreaterThan(0.3);
    });
  });

  it('draws sung lines and lines to come in their own color, centred, tight and bold', () => {
    const rows = renderLines({ activeLyricIndex, isManualBrowsing });
    rows.forEach((row, i) => {
      const isActive = i === activeLyricIndex;
      expect(row.classList.contains('lyric-line-active')).toBe(isActive);
      expect(row.classList.contains('lyric-line-upcoming')).toBe(!isActive && (isManualBrowsing || i > activeLyricIndex));
      expect(row.classList.contains('lyric-line-sung')).toBe(!isActive && !isManualBrowsing && i < activeLyricIndex);
      for (const cls of ['text-center', 'leading-tight', 'font-bold', 'origin-center']) {
        expect(row.classList.contains(cls)).toBe(true);
      }
      expect(row.classList.contains('text-left')).toBe(false);
    });
  });
});

describe('LyricLines PR-4, reduced motion', () => {
  it('moves every line at once and draws every line at one size', () => {
    const rows = renderLines({ activeLyricIndex: 2, isReducedMotion: true });
    for (const row of rows) {
      for (const duration of row.style.transitionDuration.split(',')) {
        expect(duration.trim()).toBe('0ms');
      }
      expect(row.style.scale).toBe('1');
    }
  });
});
