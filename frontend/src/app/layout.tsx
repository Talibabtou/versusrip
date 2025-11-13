import './globals.css';

import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';

import { NotificationSystem } from '@/components/notifications/NotificationSystem';
import { SolanaWalletProvider } from '@/components/providers/WalletProvider';
import { ReduxProvider } from '@/redux/provider';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Versus',
  description: 'PvP bet on AI fighters on Solana',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/logo1.png', type: 'image/png' },
    ],
    apple: '/logo1.png', // For iOS/macOS devices
    shortcut: '/favicon.ico',
  },
  other: {
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://player.twitch.tv; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://api.versus.rip https://api.mainnet-beta.solana.com https://api.devnet.solana.com https://*.quiknode.pro https://*.solana.com wss://*.quiknode.pro wss://*.solana.com wss://api.mainnet-beta.solana.com wss://api.devnet.solana.com; frame-src https://player.twitch.tv;",
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1.0,
  maximumScale: 1.0,
  userScalable: false,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-black text-white`}
      >
        <SolanaWalletProvider>
          <ReduxProvider>
            {children}
            <NotificationSystem />
          </ReduxProvider>
        </SolanaWalletProvider>
      </body>
    </html>
  );
}
