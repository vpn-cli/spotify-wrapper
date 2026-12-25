import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import type { SharedSong } from '@/app/api/share/sharedSong';

const getSharedSong = vi.hoisted(() => vi.fn());
const renderCard = vi.hoisted(() => vi.fn());
vi.mock('@/app/api/share/store', () => ({ getSharedSong }));
vi.mock('@/components/share/renderCard', () => ({ renderCard }));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'punkrose.example' }) }));

import Image from '../opengraph-image';
import SongNotFound from '../not-found';
import Page, { generateMetadata, generateViewport } from '../page';

const params = Promise.resolve({ id: 'kBTKEjN1mp' });
const song: SharedSong = {
  trackId: '63OQupATfueTdZMWTxW03A',
  title: 'Karma <b>Police</b> - Live',
  artists: ['Radiohead', '"><img src=x>'],
  cover: 'https://i.scdn.co/image/ab67616d0000b273c8b444df094279e70d0ed856',
  color: '#2491ca',
};

describe('the page of a shared song', () => {
  beforeEach(() => {
    getSharedSong.mockReset().mockResolvedValue(song);
    renderCard.mockReset().mockResolvedValue({ body: new Uint8Array([1]), type: 'image/jpeg', isComplete: true });
  });

  it('shows the song, Listen on Spotify and Open punkrose, and writes names as plain text', async () => {
    const { container } = render(await Page({ params }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Karma <b>Police</b>Live');
    expect(screen.getByText('Radiohead, "><img src=x>')).toBeInTheDocument();
    expect(container.querySelector('b, img[src="x"]')).toBeNull();
    expect(screen.getByRole('link', { name: 'Listen on Spotify' })).toHaveAttribute(
      'href',
      'https://open.spotify.com/track/63OQupATfueTdZMWTxW03A',
    );
    expect(screen.getByRole('link', { name: 'Open punkrose' })).toHaveAttribute('href', '/');
    expect(container.querySelector(`img[src="${song.cover}"]`)).not.toBeNull();
  });

  it('has no empty picture when the song has no cover', async () => {
    getSharedSong.mockResolvedValue({ ...song, cover: null, color: null, artists: [] });
    const { container } = render(await Page({ params }));
    expect(container.querySelector('.ss-disc-face img')).toBeNull();
    expect(container.querySelector('.ss-artists')).toBeNull();
  });

  it('gives chat apps the title, the text and a large card', async () => {
    expect(await generateMetadata({ params })).toMatchObject({
      metadataBase: new URL('https://punkrose.example'),
      title: 'Karma <b>Police</b> - Live by Radiohead, "><img src=x> | punkrose',
      openGraph: { type: 'music.song', siteName: 'punkrose', url: '/s/kBTKEjN1mp' },
      twitter: { card: 'summary_large_image' },
    });
    expect(await generateViewport({ params })).toEqual({ themeColor: expect.stringMatching(/^#[0-9a-f]{6}$/i) });
  });

  it('says so when the link does not exist', async () => {
    getSharedSong.mockResolvedValue(null);
    await expect(Page({ params })).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
    expect(await generateMetadata({ params })).toEqual({ title: "This song link doesn't exist | punkrose" });
    render(<SongNotFound />);
    expect(screen.getByRole('heading', { name: "This song link doesn't exist" })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open punkrose' })).toHaveAttribute('href', '/');
  });

  it('keeps a whole card for a month, and a card with a missing part for five minutes', async () => {
    const whole = await Image({ params });
    expect(whole.headers.get('Content-Type')).toBe('image/jpeg');
    expect(whole.headers.get('Cache-Control')).toContain('s-maxage=2592000');
    getSharedSong.mockResolvedValue({ ...song, trackId: '6rqhFgbbKwnb9MLmUQDhG6' });
    renderCard.mockResolvedValue({ body: new Uint8Array([1]), type: 'image/jpeg', isComplete: false });
    expect((await Image({ params })).headers.get('Cache-Control')).toBe('public, max-age=60, s-maxage=300');
  });

  it('draws a card once when many chat apps ask, and again when a part was missing', async () => {
    getSharedSong.mockResolvedValue({ ...song, trackId: '1111111111111111111111' });
    await Promise.all([Image({ params }), Image({ params }), Image({ params })]);
    expect(renderCard).toHaveBeenCalledTimes(1);

    getSharedSong.mockResolvedValue({ ...song, trackId: '2222222222222222222222' });
    renderCard.mockResolvedValue({ body: new Uint8Array([1]), type: 'image/jpeg', isComplete: false });
    await Image({ params });
    await Image({ params });
    expect(renderCard).toHaveBeenCalledTimes(3);
  });

  it('draws no card for a link that does not exist, or while the store is down', async () => {
    getSharedSong.mockResolvedValue(null);
    expect((await Image({ params })).status).toBe(404);
    getSharedSong.mockRejectedValue(new Error('no store'));
    expect((await Image({ params })).status).toBe(503);
    expect(renderCard).not.toHaveBeenCalled();
  });
});
