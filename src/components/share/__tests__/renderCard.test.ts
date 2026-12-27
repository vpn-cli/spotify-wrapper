import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SharedSong } from '@/app/api/share/sharedSong';

const loadCover = vi.hoisted(() => vi.fn());
const loadSharp = vi.hoisted(() => vi.fn());
vi.mock('@/app/api/share/cover', () => ({ loadCover }));
vi.mock('../cardText', async (original) => ({ ...(await original<object>()), loadSharp }));

import { renderCard } from '../renderCard';

const song: SharedSong = {
  trackId: '63OQupATfueTdZMWTxW03A', title: 'Holy Ghost', artists: ['The Neighbourhood'], cover: 'a cover', color: '#c0506a',
};
const GREEN = { r: 20, g: 160, b: 60 };

const pixel = async (card: Uint8Array, left: number, top: number) => {
  const [r, g, b] = await sharp(card).flatten().extract({ left, top, width: 1, height: 1 }).raw().toBuffer();
  return { r, g, b };
};
/** The darkest value in a part of the card: the words and Snoopy's ear are nearly black, the paper is light. */
const darkest = async (card: Uint8Array, left: number, top: number, width: number, height: number) =>
  Math.min(...(await sharp(card).flatten().extract({ left, top, width, height }).greyscale().raw().toBuffer()));
const title = (card: Uint8Array) => darkest(card, 636, 100, 300, 200);

describe('the preview picture of a song', () => {
  beforeEach(async () => {
    loadSharp.mockReset().mockResolvedValue(sharp);
    loadCover.mockReset().mockResolvedValue(
      await sharp({ create: { width: 300, height: 300, channels: 3, background: GREEN } }).png().toBuffer(),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('has the cover on the record, the words and Snoopy, and is small enough for every chat app', async () => {
    const card = await renderCard(song);
    expect(card).toMatchObject({ type: 'image/jpeg', isComplete: true });
    expect(await sharp(card.body).metadata()).toMatchObject({ format: 'jpeg', width: 1200, height: 630 });
    expect(card.body.byteLength).toBeLessThan(300_000);

    const onTheRecord = await pixel(card.body, 322, 520);
    expect(onTheRecord.g).toBeGreaterThan(onTheRecord.r + 60);
    expect(await title(card.body)).toBeLessThan(70);
    expect(await darkest(card.body, 1026, 434, 134, 170)).toBeLessThan(40);
    expect(await darkest(card.body, 960, 60, 60, 300)).toBeGreaterThan(200);
  });

  it('is not complete without its cover', async () => {
    loadCover.mockResolvedValue(null);
    const card = await renderCard(song);
    expect(card.isComplete).toBe(false);
    const onTheRecord = await pixel(card.body, 322, 520);
    expect(onTheRecord.r).toBeGreaterThan(onTheRecord.g + 60);
  });

  it('has the words, and does not live long, where sharp is missing', async () => {
    loadSharp.mockResolvedValue(null);
    const card = await renderCard(song);
    expect(card).toMatchObject({ type: 'image/png', isComplete: false });
    expect(await sharp(card.body).metadata()).toMatchObject({ format: 'png', width: 1200, height: 630 });
    expect(await title(card.body)).toBeLessThan(70);
  });

  it('writes the song without the emoji when their pictures do not come', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const card = await renderCard({ ...song, title: 'Holy Ghost 👻' });
    expect(await title(card.body)).toBeLessThan(70);
  });
});
