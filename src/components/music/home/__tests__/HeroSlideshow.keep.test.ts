import { describe, expect, it } from 'vitest';
import { slideshowSlides } from '@/config/slideshow';
import { STILL_MS, FADE_MS, PRELOAD_LEAD_MS } from '../HeroSlideshow';

describe('PR-keep HeroSlideshow invariants', () => {
  it('keeps the slideshow image list and timing constants unchanged', () => {
    expect(STILL_MS).toBe(60000);
    expect(FADE_MS).toBe(800);
    expect(PRELOAD_LEAD_MS).toBe(15000);
    expect(slideshowSlides).toHaveLength(34);
    expect(slideshowSlides[0]?.src).toMatch(/^\/slideshow\//);
  });
});
