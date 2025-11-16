import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

// Centralized CSP configuration
const getCSP = (isDev: boolean): string => {
  const baseCSP = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://player.twitch.tv",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https:",
    "connect-src 'self' https://api.versus.rip https://api.sns.id https://sns-api.bonfida.com https://api.mainnet-beta.solana.com https://api.devnet.solana.com https://*.quiknode.pro https://*.solana.com wss://*.quiknode.pro wss://*.solana.com wss://api.mainnet-beta.solana.com wss://api.devnet.solana.com",
    'frame-src https://player.twitch.tv',
  ];

  // Add development-specific sources
  if (isDev) {
    baseCSP[4] = `${baseCSP[4]} http://localhost:3001`;
    baseCSP[5] = `${baseCSP[5]} http://localhost:3001`;
  }

  return baseCSP.join('; ');
};

export function middleware(_request: NextRequest) {
  const response = NextResponse.next();
  const isDev = process.env.NODE_ENV === 'development';

  // Set security headers
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=()',
  );
  response.headers.set('Content-Security-Policy', getCSP(isDev));

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!api|_next/static|_next/image|favicon.ico).*)',
  ],
};
