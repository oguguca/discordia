import type { ReactNode } from 'react';
import { VoiceRoomScene } from './VoiceRoomScene';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid h-full grid-cols-[minmax(380px,5fr)_7fr]">
      <aside className="relative flex flex-col justify-between overflow-hidden bg-night-850 px-12 py-14">
        <div>
          <h1 className="font-display text-[4.25rem] leading-[0.9] font-bold tracking-[-0.045em] text-chalk-100">
            Discordia
          </h1>
          <p className="mt-4 max-w-80 text-lg leading-snug text-chalk-300">
            Voz, câmera e tela compartilhada para a sua turma.
          </p>
        </div>
        <VoiceRoomScene />
      </aside>
      <main className="flex items-center justify-center overflow-y-auto px-10 py-12">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
