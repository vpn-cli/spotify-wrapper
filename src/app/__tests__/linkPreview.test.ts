import { existsSync } from 'node:fs';
import { expect, it, vi } from 'vitest';

vi.mock('../globals.css', () => ({}));
vi.mock('../fonts.css', () => ({}));

it('gives a shared link of the main page a card: words, a large picture and full addresses', async () => {
  vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'punkrose.example');
  vi.resetModules();
  const { metadata } = await import('../layout');
  expect(String(metadata.metadataBase)).toBe('https://punkrose.example/');
  expect(metadata.openGraph).toMatchObject({ siteName: 'punkrose', title: metadata.title, description: metadata.description, url: '/' });
  expect(metadata.twitter).toMatchObject({ card: 'summary_large_image' });
  expect(existsSync('src/app/opengraph-image.jpg') && existsSync('src/app/opengraph-image.alt.txt')).toBe(true);
  vi.unstubAllEnvs();
});
