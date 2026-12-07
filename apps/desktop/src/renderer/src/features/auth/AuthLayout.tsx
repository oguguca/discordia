import type { ReactNode } from 'react';
import loginPhoto from '../../assets/login-photo.jpg';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid h-full grid-cols-[minmax(380px,5fr)_7fr]">
      <aside className="relative overflow-hidden bg-night-850 px-12 py-14">
        {/* A foto nunca sobe além do bloco do título e se dissolve no fundo escuro. A parede
            branca é escurecida e as bordas recebem a cor do painel, para a foto não brilhar
            mais que o formulário. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 aspect-square max-h-[calc(100%-13rem)] w-full [mask-image:linear-gradient(to_bottom,transparent,black_40%)]"
        >
          <img
            src={loginPhoto}
            alt=""
            draggable={false}
            className="size-full object-cover object-top brightness-[0.8] contrast-[1.05] saturate-[0.9]"
          />
          <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--color-night-850),transparent_30%,transparent_70%,var(--color-night-850))]" />
        </div>
        <div className="relative">
          <h1 className="font-display text-[4.25rem] leading-[0.9] font-bold tracking-[-0.045em] text-chalk-100">
            Discordia
          </h1>
        </div>
      </aside>
      <main className="flex items-center justify-center overflow-y-auto px-10 py-12">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
