import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PlaylistCoverFan, fanCovers } from '../PlaylistCoverFan';

const song = (album: string) => ({ track: { album: { id: album, images: [{ url: `https://i.scdn.co/image/${album}`, width: 300, height: 300 }] } } });
const cover = (album: string) => `https://i.scdn.co/image/${album}`;

describe('the cover of a playlist page', () => {
  it("shows the playlist's own picture in front, then two other albums", () => {
    expect(fanCovers('https://image-cdn/own.jpg', [song('a'), song('a'), song('b'), song('c')], 320)).toEqual([
      'https://image-cdn/own.jpg', cover('a'), cover('b'),
    ]);
  });

  it("shows the first song instead of Spotify's own 2x2 picture", () => {
    expect(fanCovers('https://mosaic.scdn.co/300/abcd', [song('a'), song('b'), song('c'), song('d')], 320)).toEqual([cover('a'), cover('b'), cover('c')]);
  });

  it('keeps the 2x2 picture while no song has a cover, and shows a note without any picture', () => {
    expect(fanCovers('https://mosaic.scdn.co/300/abcd', [], 320)).toEqual(['https://mosaic.scdn.co/300/abcd']);
    expect(fanCovers(null, [{ track: null }, { track: { album: { images: [] } } }], 320)).toEqual([]);
    const { container } = render(<PlaylistCoverFan playlistId="p" name="Empty" covers={[]} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it('gives a screen reader one picture: the front one', () => {
    const { container } = render(<PlaylistCoverFan playlistId="p" name="Late bus home" covers={[cover('a'), cover('b'), cover('c')]} />);
    expect(screen.getAllByRole('img')).toHaveLength(1);
    expect(screen.getByRole('img', { name: 'Late bus home' }).getAttribute('src')).toBe(cover('a'));
    expect(container.querySelectorAll('.mw-fan-card')).toHaveLength(2);
  });
});
