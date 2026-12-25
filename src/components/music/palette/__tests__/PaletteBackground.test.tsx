import { act, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PaletteBackground } from '../PaletteBackground';

const song = (id: string) => ({ id, album: { images: [{ url: `https://covers/${id}` }] } });

afterEach(() => vi.unstubAllGlobals());

it('late colors of the old song do not replace the colors of the song that plays', async () => {
  const answers: Record<string, () => void> = {};
  vi.stubGlobal('fetch', vi.fn((url: string) => new Promise((resolve) => {
    const id = decodeURIComponent(url).split('/').pop()!;
    answers[id] = () => resolve({ json: async () => ({ vibrant: id === 'old' ? '#111111' : '#222222' }) });
  })));
  const { rerender } = render(<PaletteBackground currentTrack={song('old')} />);
  rerender(<PaletteBackground currentTrack={song('new')} />);
  await act(async () => answers.new());
  await act(async () => answers.old());
  expect(document.documentElement.style.getPropertyValue('--color-vibrant')).toBe('#222222');
});
