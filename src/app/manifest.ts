import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest & { display_override?: string[] } {
  return {
    name: 'Music World',
    short_name: 'Music World',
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
    shortcuts: [
      {
        name: 'Widget',
        url: '/?view=widget',
        icons: [
          {
            src: '/icons/app/icon-192.png',
            sizes: '192x192',
          },
        ],
      },
      {
        name: 'Full player',
        url: '/',
        icons: [
          {
            src: '/icons/app/icon-192.png',
            sizes: '192x192',
          },
        ],
      },
    ],
  };
}
