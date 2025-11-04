'use client';

import { GameLayout } from '@/components/layout/GameLayout';
import { Header } from '@/components/layout/Header';
import { useMatchResolution } from '@/hooks/useMatchResolution'; // 🆕 AJOUT : Écouter les résolutions de match + notifications
import { useUserBets } from '@/hooks/useUserBets';
import { useUserStatsFetch } from '@/hooks/useUserStatsFetch'; // ✅ NOUVEAU : Hook dédié au fetch
import { useSSE } from '@/redux/hooks';

export default function Home() {
  useSSE(); // Gère la connexion SSE
  useUserStatsFetch(); // ✅ NOUVEAU : Déclenche le fetch initial des stats utilisateur (UN SEUL ENDROIT)
  useUserBets(); // 🔄 Gère la persistance des bets de l'user
  useMatchResolution(); // 🆕 AJOUT : Écouter les résolutions de match + déclencher notifications

  return (
    <div className="min-h-screen h-full bg-black text-white flex flex-col desktop-landscape-no-scroll">
      <Header />
      <GameLayout />
    </div>
  );
}
