import type { NextConfig } from 'next';
import path from 'path';

const nextConfig: NextConfig = {
  // Suppress non-critical console logs in development
  logging: {
    fetches: {
      fullUrl: false,
    },
  },

  // Enable strict mode for better React practices
  reactStrictMode: true,

  // Headers - only Content-Type for CSS files
  // Security headers (CSP, X-Frame-Options, etc.) are handled by middleware.ts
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
