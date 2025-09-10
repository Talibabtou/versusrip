import { NotificationSystem } from "@/components/notifications/NotificationSystem";
import { SolanaWalletProvider } from "@/components/providers/WalletProvider";
import { ReduxProvider } from "@/redux/provider";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SoltyBet - Modern Betting on Solana",
  description: "Bet on fighting matches with Solana blockchain technology",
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
