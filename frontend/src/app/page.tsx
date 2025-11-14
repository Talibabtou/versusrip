'use client';

import { GameLayout } from '@/components/layout/GameLayout';
import { Header } from '@/components/layout/Header';
import { useMatchResolution } from '@/hooks/useMatchResolution';
import { useUserBets } from '@/hooks/useUserBets';
import { useUserStatsFetch } from '@/hooks/useUserStatsFetch';
import { useSSE } from '@/redux/hooks';

export default function Home() {
  useSSE();
  useUserStatsFetch();
  useUserBets();
  useMatchResolution();

  return (
    <div className="min-h-screen h-full bg-black text-white flex flex-col desktop-landscape-no-scroll">
      <Header />
      <GameLayout />
    </div>
  );
}
