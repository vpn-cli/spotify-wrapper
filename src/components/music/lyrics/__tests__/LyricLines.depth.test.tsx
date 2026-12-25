import React from 'react';
import { readFileSync } from 'node:fs';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LyricLines } from '../LyricLines';
import { generatePalette } from '@/lib/palette';
import type { LyricLine } from '@/lib/lyrics';

const LINES: LyricLine[] = Array.from({ length: 20 }, (_, i) => ({
  timeMs: i * 3000,
  text: `line ${i}`,
  words: [{ text: 'line', startMs: i * 3000, endMs: i * 3000 + 500 }],
}));

function rowsFor(activeLyricIndex: number, extra: { isManualBrowsing?: boolean; isReducedMotion?: boolean } = {}) {
  const { container } = render(
    <LyricLines
      lines={LINES}
      activeLyricIndex={activeLyricIndex}
      isManualBrowsing={extra.isManualBrowsing ?? false}
      isReducedMotion={extra.isReducedMotion ?? false}
      lyricsLinesRef={{ current: [] }}
      onLineClick={() => {}}
    />
  );
  return Array.from(container.firstElementChild!.children) as HTMLElement[];
}

const blurOf = (row: HTMLElement) => parseFloat(row.style.getPropertyValue('--line-filter').match(/blur\((.+)px\)/)?.[1] ?? '0');
const opacityOf = (row: HTMLElement) => parseFloat(row.style.getPropertyValue('--line-opacity'));
const scaleOf = (row: HTMLElement) => parseFloat(row.style.scale);

// Vipin, 24 Dec 2026: "there is a depth and there is actually a blur on both extremities ... whatever the
// line is playing currently, it would be slightly zoomed in and transitions very smoothly."
describe('LyricLines depth', () => {
  it('draws the current line sharp and biggest, and every step away softer, fainter and smaller', () => {
    const rows = rowsFor(8);
    expect([scaleOf(rows[8]), blurOf(rows[8]), opacityOf(rows[8])]).toEqual([1, 0, 1]);
    for (const side of [-1, 1]) {
      for (let step = 1; step <= 5; step++) {
        const near = rows[8 + side * (step - 1)];
        const far = rows[8 + side * step];
        expect(blurOf(far)).toBeGreaterThan(blurOf(near));
        expect(scaleOf(far)).toBeLessThan(scaleOf(near));
        expect(opacityOf(far)).toBeLessThanOrEqual(opacityOf(near));
      }
    }
  });

  it('moves the size, the strength and the blur together with the list', () => {
    const row = rowsFor(8)[9];
    expect(row.style.transitionProperty).toBe('translate, scale, opacity, filter');
    // A transform would be shrunk by the scale, and every line would stand off its place.
    expect(row.style.translate).toBe('0 var(--lyrics-y, 0px)');
    expect(row.style.transform).toBe('');
    expect(new Set(row.style.transitionDuration.split(', '))).toEqual(new Set(['700ms']));
  });

  it('gives a line to come the color of the words not sung yet, so nothing flashes when it starts', () => {
    const rows = rowsFor(8);
    expect(rows[8].classList.contains('lyric-line-active')).toBe(true);
    expect(rows[9].classList.contains('lyric-line-upcoming')).toBe(true);
    expect(rows[7].classList.contains('lyric-line-sung')).toBe(true);
    const css = readFileSync('src/components/music/lyrics/lyrics.css', 'utf8');
    expect(css).toMatch(/--word-dim: var\(--lyric-dim\)/);
    expect(css).toMatch(/\.lyric-line-upcoming \{\s*color: var\(--lyric-dim\)/);
  });

  it('clears the blur and the fade while a person browses by hand', () => {
    for (const row of rowsFor(8, { isManualBrowsing: true })) {
      expect(blurOf(row)).toBe(0);
      expect(opacityOf(row)).toBe(1);
      expect(row.classList.contains('lyric-line-sung')).toBe(false);
    }
  });

  it('keeps the depth still under reduced motion', () => {
    for (const row of rowsFor(8, { isReducedMotion: true })) {
      expect(row.style.scale).toBe('1');
      expect(new Set(row.style.transitionDuration.split(', '))).toEqual(new Set(['0ms']));
    }
  });

  it('keeps the line to come readable (3:1 or more) on every album palette', () => {
    const css = readFileSync('src/components/music/lyrics/lyrics.css', 'utf8');
    const share = Number(css.match(/--lyric-dim: color-mix\(in srgb, var\(--color-text-muted\) (\d+)%/)![1]) / 100;
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const luminance = (c: number[]) => {
      const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const base of ['#C2185B', '#FFEB3B', '#607D8B', '#121212', '#F48FB1', '#1DB954', '#E53935', '#03A9F4']) {
      const palette = generatePalette(base);
      const bg = rgb(palette.bg);
      const text = rgb(palette.textMuted).map((v, i) => v * share + bg[i] * (1 - share));
      const [hi, lo] = [luminance(text), luminance(bg)].sort((a, b) => b - a);
      expect((hi + 0.05) / (lo + 0.05), base).toBeGreaterThanOrEqual(3);
    }
  });
});
