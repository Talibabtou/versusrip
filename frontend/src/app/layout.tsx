import './globals.css';

import type { Metadata } from 'next';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { NotificationSystem } from '@/components/notifications/NotificationSystem';
import { SolanaWalletProvider } from '@/components/providers/WalletProvider';
import { ReduxProvider } from '@/redux/provider';

export const metadata: Metadata = {
  title: 'Versus',
  description: 'PvP bet on AI fighters on Solana',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/logo1.png', type: 'image/png' },
    ],
    apple: '/logo1.png',
    shortcut: '/favicon.ico',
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
      <body className="antialiased bg-black text-white">
        <ErrorBoundary componentName="Root">
          <SolanaWalletProvider>
            <ReduxProvider>
              {children}
              <ErrorBoundary componentName="NotificationSystem">
                <NotificationSystem />
              </ErrorBoundary>
            </ReduxProvider>
          </SolanaWalletProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
