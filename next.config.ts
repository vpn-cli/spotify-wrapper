import type { NextConfig } from "next";

/**
 * For every page and answer. The policy names only what cannot break the Spotify player, which loads its
 * own script and frame: who may frame this app, and no plugins, foreign base address or foreign form.
 */
const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  distDir: process.env.NEXT_DIST_DIR || '.next',
  ...(process.env.NEXT_DIST_DIR === '.next-e2e' ? { devIndicators: false as const } : {}),
  ...(process.env.NEXT_PERF_SOURCEMAPS === '1' ? { productionBrowserSourceMaps: true } : {}),
  env: {
    SPOTIFY_LIVE: process.env.SPOTIFY_LIVE || '',
  },
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  // No upgrade prompts in `next dev` and `next build`, and no upgrade block in AGENTS.md.
  experimental: { agentUpgrade: false },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'i.scdn.co',
      },
    ],
  },
  async headers() {
    return [
      { source: '/:path*', headers: SECURITY_HEADERS },
      // Answers for one person, some with their login token: no cache on the way may keep them.
      {
        source: '/api/:area(spotify|memories|share|widget)/:path*',
        headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
      },
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache',
          },
        ],
      },
      {
        source: '/fonts/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      // Snoopy must be there when he is needed, not after a question to the server. A new picture shows a day later.
      {
        source: '/stickers/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=2592000',
          },
        ],
      },
      {
        source: '/slideshow/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
