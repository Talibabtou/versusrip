import { ClientHooks } from '@/components/ClientHooks';
import { GameLayout } from '@/components/layout/GameLayout';
import { Header } from '@/components/layout/Header';

export default function Home() {
  return (
    <div className="min-h-screen h-full bg-black text-white flex flex-col desktop-landscape-no-scroll">
      <ClientHooks />
      <Header />
      <GameLayout />
    </div>
  );
}
