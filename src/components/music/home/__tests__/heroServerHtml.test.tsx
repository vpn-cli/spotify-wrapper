import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HERO_FIRST_SLIDE } from '@/config/heroFirstSlide';
import { FALLBACK_COVER_URL } from '@/lib/spotify/images';
import { HeroSlideshow } from '../HeroSlideshow';

describe('the Home hero in the page that the server sends', () => {
  it('asks only for the first slide, not for the fallback cover (206 KB on every start)', () => {
    const html = renderToString(
      <HeroSlideshow
        currentTrack={null} isPaused heroArt={FALLBACK_COVER_URL} birthdayMixTracks={[]} likedTracks={[]}
        onNavigate={() => {}} playTracks={() => {}} togglePlay={() => {}}
      />
    );
    const pictures = [...html.matchAll(/src="([^"]+)"/g)].map((m) => m[1]);
    expect(pictures).toEqual([HERO_FIRST_SLIDE.src]);
  });
});
