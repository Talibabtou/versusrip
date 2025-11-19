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

  // Image optimization configuration
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    dangerouslyAllowSVG: true,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },

  // Webpack configuration to handle optional dependencies
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // Ignore optional Node.js-only dependencies in browser bundle
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
      };

      // Ignore pino-pretty (optional dependency, Node.js only)
      config.resolve.alias = {
        ...config.resolve.alias,
        'pino-pretty': false,
      };
    }

    // Ignore pino-pretty module resolution warnings
    config.ignoreWarnings = [
      ...(config.ignoreWarnings || []),
      {
        module: /node_modules\/pino/,
        message: /pino-pretty/,
      },
    ];

    return config;
  },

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
      {
        source: '/:refCode',
        destination: '/',
      },
    ];
  },

  outputFileTracingRoot: path.resolve(__dirname),
};

export default nextConfig;
