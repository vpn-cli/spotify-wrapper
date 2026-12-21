import React from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HERO_FIRST_SLIDE } from '@/config/heroFirstSlide';

const preload = vi.fn();
vi.mock('react-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-dom')>()),
  preload: (...args: unknown[]) => preload(...args),
}));
vi.mock('@/components/music/MusicWorld', () => ({ default: () => null }));

import HomePage from '../page';

// The Home hero's first slide is the largest paint on Home. Preloading it puts a
// <link rel="preload"> in the page's first HTML, so it downloads while the app's JavaScript loads.
describe('the home page', () => {
  it('preloads the Home hero first slide at high priority', () => {
    render(<HomePage />);
    expect(preload).toHaveBeenCalledWith(HERO_FIRST_SLIDE.src, { as: 'image', fetchPriority: 'high' });
  });
});
