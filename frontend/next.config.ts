import type { NextConfig } from 'next';
import path from 'path';

const nextConfig: NextConfig = {
  // Suppress non-critical console logs in development
  logging: {
    fetches: {
      fullUrl: false,
    },
  },

  // Fix MIME type issues
  experimental: {
    // No experimental features enabled
  },

  // Disable ESLint during builds
  eslint: {
    ignoreDuringBuilds: true,
  },

  // Disable TypeScript type checking during builds
  typescript: {
    ignoreBuildErrors: true,
  },

  // Disable strict mode for production builds
  reactStrictMode: false,

  // Headers de sécurité
  async headers() {
    return [
      {
        source: '/_next/static/css/(.*)',
        headers: [
          {
            key: 'Content-Type',
            value: 'text/css; charset=utf-8',
          },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          {
            key: 'Content-Security-Policy',
            value:
              process.env.NODE_ENV === 'development'
                ? "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://player.twitch.tv; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' http://localhost:3001 https://api.versus.rip https://api.mainnet-beta.solana.com https://api.devnet.solana.com https://*.quiknode.pro https://*.solana.com wss://*.quiknode.pro wss://*.solana.com wss://api.mainnet-beta.solana.com wss://api.devnet.solana.com; frame-src https://player.twitch.tv;"
                : "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://player.twitch.tv; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https://api.versus.rip https://api.mainnet-beta.solana.com https://api.devnet.solana.com https://*.quiknode.pro https://*.solana.com wss://*.quiknode.pro wss://*.solana.com wss://api.mainnet-beta.solana.com wss://api.devnet.solana.com; frame-src https://player.twitch.tv;",
          },
        ],
      },
    ];
  },

  // Proxy API calls to backend
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${
          process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'
        }/api/:path*`,
      },
      // 🆕 AJOUT : Pour les referral codes
      {
        source: '/:refCode',
        destination: '/', // Redirige vers la page principale
      },
    ];
  },

  outputFileTracingRoot: path.resolve(__dirname),
};

export default nextConfig;
