import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
