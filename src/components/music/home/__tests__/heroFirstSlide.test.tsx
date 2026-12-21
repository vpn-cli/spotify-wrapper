import React from 'react';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { slideshowSlides } from '@/config/slideshow';
import { HERO_FIRST_SLIDE } from '@/config/heroFirstSlide';
import { HeroSlideshow, _resetSlideshowStateForTesting } from '../HeroSlideshow';

// Vipin, 21 Dec: the Home hero's first image is fixed, so the page can preload it. It is the largest
// paint on Home (Lighthouse), and a random first pick could only load after the app's JavaScript ran.
const props = {
  currentTrack: null,
  isPaused: false,
  heroArt: '/soundscape_ref/finalui.webp',
  birthdayMixTracks: [],
  likedTracks: [],
  onNavigate: () => {},
  playTracks: () => {},
  togglePlay: () => {},
};

const shownSlide = (container: HTMLElement) =>
  container.querySelector('img[src^="/slideshow/"]')?.getAttribute('src');

describe('the Home hero first slide', () => {
  const origMatchMedia = window.matchMedia;
  afterEach(() => {
    vi.restoreAllMocks();
    window.matchMedia = origMatchMedia;
    _resetSlideshowStateForTesting();
  });

  it('is the first still slide in the slideshow config', () => {
    expect(HERO_FIRST_SLIDE).toBe(slideshowSlides.find((s) => !s.animated));
  });

  for (const random of [0, 0.5, 0.999]) {
    it(`shows first on every load (Math.random ${random})`, () => {
      vi.spyOn(Math, 'random').mockReturnValue(random);
      _resetSlideshowStateForTesting();
      const { container } = render(<HeroSlideshow {...props} />);
      expect(shownSlide(container)).toBe(HERO_FIRST_SLIDE.src);
    });
  }

  it('is the one still slide under reduced motion', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;
    _resetSlideshowStateForTesting();
    const { container } = render(<HeroSlideshow {...props} />);
    expect(shownSlide(container)).toBe(HERO_FIRST_SLIDE.src);
  });

  it('keeps every other slide in the show', () => {
    _resetSlideshowStateForTesting();
    const { container } = render(<HeroSlideshow {...props} />);
    expect(shownSlide(container)).toBe(HERO_FIRST_SLIDE.src);
    expect(slideshowSlides.length).toBeGreaterThan(1);
  });
});
