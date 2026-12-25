import type { MetadataRoute } from 'next';

const shortcutIcon = (name: string) => ({ src: `/icons/nav/${name}.png`, sizes: '144x144', type: 'image/png' });

export default function manifest(): MetadataRoute.Manifest & { display_override?: string[] } {
  return {
    name: 'punkrose',
    short_name: 'punkrose',
    description: 'A cozy kawaii music player and memory scrapbook',
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    display_override: ['window-controls-overlay', 'standalone'],
    theme_color: '#FAEDF2',
    background_color: '#FAEDF2',
    icons: [
      {
        src: '/icons/app/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icons/app/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
      {
        src: '/icons/app/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    // A long press on the app icon shows these. Each address opens its screen by itself (hooks/navigationMemory.ts).
    shortcuts: [
      { name: 'Library', url: '/?screen=library', icons: [shortcutIcon('library')] },
      { name: 'Mix', url: '/?screen=mix', icons: [shortcutIcon('mix')] },
      { name: 'Memories', url: '/?screen=memories', icons: [shortcutIcon('memories')] },
      { name: 'Widget', url: '/?view=widget', icons: [{ src: '/icons/app/icon-192.png', sizes: '192x192', type: 'image/png' }] },
    ],
  };
}
