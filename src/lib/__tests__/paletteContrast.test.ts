// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { generatePalette } from '../palette';
import { getContrastRatio, mixColors } from '../contrast';

describe('Music World Palette Generator - WCAG Contrast Guarantees', () => {
  const testCoverColors = [
    { name: 'Yellow', hex: '#FFEB3B' },
    { name: 'Pale Pink', hex: '#FFD1DC' },
    { name: 'Grey', hex: '#808080' },
    { name: 'Near-black', hex: '#121212' },
    { name: 'Electric Blue', hex: '#00D2FF' },
    { name: 'Crimson Red (Default)', hex: '#C2185B' },
    { name: 'Bright Green', hex: '#1DB954' },
    { name: 'Pastel Peach', hex: '#FFE0B2' },
  ];

  testCoverColors.forEach(({ name, hex }) => {
    describe(`Palette for ${name} (${hex})`, () => {
      const palette = generatePalette(hex);

      it('guarantees --color-dark on --color-light is at least 4.5:1', () => {
        const ratio = getContrastRatio(palette.dark, palette.light);
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });

      it('guarantees --color-dark on --color-bg is at least 4.5:1', () => {
        const ratio = getContrastRatio(palette.dark, palette.bg);
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });

      it('guarantees --on-vibrant on --color-vibrant is at least 4.5:1', () => {
        const ratio = getContrastRatio(palette.onVibrant, palette.vibrant);
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });

      it('guarantees --color-text-muted on --color-light is at least 4.5:1', () => {
        const ratio = getContrastRatio(palette.textMuted, palette.light);
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });

      it('guarantees --color-text-muted on --color-bg is at least 4.5:1', () => {
        const ratio = getContrastRatio(palette.textMuted, palette.bg);
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });

      // The film grain (body::after, multiply at 0.06) lies over every page. Its darkest specks make the
      // background 6% darker, so text must still reach 4.5:1 there (PR-26 measures the rendered pixels).
      const grained = (color: string) => mixColors('#000000', color, 0.06);

      it('guarantees --color-text-muted is at least 4.5:1 on --color-bg and --color-light under the grain', () => {
        expect(getContrastRatio(palette.textMuted, grained(palette.bg))).toBeGreaterThanOrEqual(4.5);
        expect(getContrastRatio(palette.textMuted, grained(palette.light))).toBeGreaterThanOrEqual(4.5);
      });

      it('guarantees --color-dark is at least 4.5:1 on --color-bg and --color-light under the grain', () => {
        expect(getContrastRatio(palette.dark, grained(palette.bg))).toBeGreaterThanOrEqual(4.5);
        expect(getContrastRatio(palette.dark, grained(palette.light))).toBeGreaterThanOrEqual(4.5);
      });

      it('guarantees --color-dark on --color-surface is at least 4.5:1', () => {
        // --color-surface: color-mix(in srgb, var(--color-bg) 50%, #ffffff)
        const surfaceColor = mixColors(palette.bg, '#ffffff', 0.5);
        const ratio = getContrastRatio(palette.dark, surfaceColor);
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });
    });
  });
});
