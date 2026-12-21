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

const MUTED = 'text-[var(--color-text-muted)]';

// PR-4 (MOTION_PLAN.md 8d task 4): no 25% opacity and no blur; every inactive line keeps 3:1 by
// color, at any distance from the active line, also while browsing and before the first line.
describe.each([
  { state: 'line 2 active', activeLyricIndex: 2, isManualBrowsing: false },
  { state: 'browsing by hand', activeLyricIndex: 2, isManualBrowsing: true },
  { state: 'before the first line', activeLyricIndex: -1, isManualBrowsing: false },
])('LyricLines PR-4, $state', ({ activeLyricIndex, isManualBrowsing }) => {
  it('dims no line with opacity or blur, and transitions only transform (rule 5)', () => {
    const rows = renderLines({ activeLyricIndex, isManualBrowsing });
    expect(rows).toHaveLength(LINES.length);
    for (const row of rows) {
      expect(row.style.opacity).toBe('');
      expect(row.style.filter).toBe('');
      expect(['transform', 'none']).toContain(row.style.transitionProperty);
    }
  });

  it('draws inactive lines in the muted text color, left-aligned, tight and bold', () => {
    const rows = renderLines({ activeLyricIndex, isManualBrowsing });
    rows.forEach((row, i) => {
      const isActive = i === activeLyricIndex;
      expect(row.classList.contains('lyric-line-active')).toBe(isActive);
      expect(row.classList.contains(MUTED)).toBe(!isActive);
      for (const cls of ['text-left', 'leading-tight', 'font-bold', 'origin-left']) {
        expect(row.classList.contains(cls)).toBe(true);
      }
      expect(row.classList.contains('text-center')).toBe(false);
    });
  });
});

describe('LyricLines PR-4, reduced motion', () => {
  it('moves every line at once and does not scale the active line', () => {
    const rows = renderLines({ activeLyricIndex: 2, isReducedMotion: true });
    for (const row of rows) {
      for (const duration of row.style.transitionDuration.split(',')) {
        expect(duration.trim()).toBe('0ms');
      }
    }
    expect(rows[2].style.transform).not.toContain('scale(');
  });
});
