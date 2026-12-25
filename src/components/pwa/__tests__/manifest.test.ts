import { describe, expect, it } from 'vitest';
import { readAddress } from '@/components/music/hooks/navigationMemory';
import manifest from '@/app/manifest';

describe('the app manifest', () => {
  it('has the name of the product and keeps its id, so an installed app stays the same app', () => {
    expect(manifest()).toMatchObject({ name: 'punkrose', short_name: 'punkrose', id: '/', start_url: '/' });
  });

  it('has only shortcuts that open their screen by address', () => {
    const roots = ['home', 'playlists', 'mix', 'vibes', 'library', 'memories', 'frequencies', 'recent'] as const;
    for (const { name, url } of manifest().shortcuts ?? []) {
      const address = new URL(url, 'https://punkrose.test');
      if (address.searchParams.get('view') === 'widget') continue;
      expect(readAddress(address.href, roots as never).root, name).toBe(name.toLowerCase());
    }
  });
});
