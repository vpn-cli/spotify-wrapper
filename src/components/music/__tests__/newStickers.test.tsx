import { existsSync } from 'node:fs';
import path from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getMemoryDecor } from '../memoryDecor';
import { songChangeStickers } from '../songChangeStickers';
import { StickerIcon } from '../StickerIcon';
import {
  MEMORY_STICKERS,
  SEASON_TRACK_CHANGE,
  moments,
  SNOOPY_STICKER_MAP,
  stickerSrc,
  trackChange,
  winterTrackChange,
} from '../stickerConfig';

describe('the second sheet of stickers', () => {
  it('has a picture on disk for every name', () => {
    const names = [...trackChange, ...winterTrackChange, ...MEMORY_STICKERS, ...Object.values(moments), ...Object.values(SNOOPY_STICKER_MAP), ...Object.values(SEASON_TRACK_CHANGE).flat()];
    const missing = [...new Set(names)].filter((name) => !existsSync(path.join(process.cwd(), 'public', stickerSrc(name))));
    expect(missing).toEqual([]);
  });

  it('stands in its new places', () => {
    const src = (name: Parameters<typeof StickerIcon>[0]['name']) => render(<StickerIcon name={name} size={40} />).container.querySelector('img')?.getAttribute('src');
    expect(src('vibes')).toBe('/stickers/snoopy-v2/guitar.webp');
    expect(src('topTracks')).toBe('/stickers/snoopy-v2/headphones-pink-record.webp');
    expect(src('sleepTimer')).toBe('/stickers/snoopy-v2/nightcap.webp');
    expect(src('birthdayMix')).toBe('/stickers/snoopy-winter/birthday-cake.webp');
    expect(src('heart-box')).toBe('/stickers/snoopy-v2/heart-box.webp');
  });

  it('puts the winter Snoopys in the song change from December to February only', () => {
    const winter = (month: number) => songChangeStickers(new Date(2027, month, 15)).includes('snowman');
    expect([0, 1, 2, 5, 10, 11].map(winter)).toEqual([true, true, false, false, false, true]);
    expect(songChangeStickers(new Date(2027, 5, 15))).toHaveLength(16);
  });

  it('keeps the small set of the New Year to its first two days, though its look stays for all of January', () => {
    const at = (day: number) => songChangeStickers(new Date(2027, 0, day));
    expect(at(1)).toEqual(SEASON_TRACK_CHANGE.newyear);
    expect(at(2)).toEqual(SEASON_TRACK_CHANGE.newyear);
    // From the third day on: the winter Snoopys and the usual stickers, as in the rest of the winter.
    expect(at(3)).toEqual(at(15));
    expect(at(3)).toContain('snowman');
    expect(at(3).length).toBeGreaterThan(SEASON_TRACK_CHANGE.newyear.length);
  });

  it('comes to the memory cards', () => {
    const used = new Set(Array.from({ length: 400 }, (_, i) => getMemoryDecor(`card-${i}`).sticker));
    expect(MEMORY_STICKERS.filter((name) => !used.has(name))).toEqual([]);
  });
});
