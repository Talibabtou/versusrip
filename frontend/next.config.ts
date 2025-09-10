import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Suppress non-critical console logs in development
  logging: {
    fetches: {
      fullUrl: false,
    },
  },
  
  // Proxy API calls to backend
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'http://localhost:3001/api/:path*',
      },
      // 🆕 AJOUT : Pour les referral codes
      {
        source: '/:refCode',
        destination: '/', // Redirige vers la page principale
      },
    ]
  },
}

export default nextConfig
