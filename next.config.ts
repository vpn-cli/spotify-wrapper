import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    SPOTIFY_LIVE: process.env.SPOTIFY_LIVE || '',
  },
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'i.scdn.co',
      },
    ],
  },
};

export default nextConfig;
