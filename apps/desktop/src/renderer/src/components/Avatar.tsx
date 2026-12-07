import type { PublicUser } from '@discordia/shared';
import { useState } from 'react';

/** Cor fixa por pessoa, para quem ainda não tem foto. */
const COLORS = ['bg-rose-400', 'bg-sky-400', 'bg-mint-400', 'bg-marigold-400'] as const;

function colorFor(userId: string): string {
  let hash = 0;
  for (const ch of userId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length] ?? COLORS[0];
}

function initialOf(name: string): string {
  return ([...name.trim()][0] ?? '?').toLocaleUpperCase('pt-BR');
}

interface AvatarProps {
  user: Pick<PublicUser, 'id' | 'displayName' | 'avatarUrl'>;
  /** Lado em pixels. */
  size?: number;
  /** Mostra o ponto de presença (cheio quando online, vazado quando offline). */
  online?: boolean;
}

/** Foto ou inicial da pessoa. Decorativo: o nome sempre aparece ao lado. */
export function Avatar({ user, size = 32, online }: AvatarProps) {
  // foto que falhou ao carregar (apagada no servidor, por exemplo): volta para a inicial
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showPhoto = user.avatarUrl !== null && user.avatarUrl !== failedUrl;
  const dot = Math.max(10, Math.round(size * 0.34));

  return (
    <span
      aria-hidden
      className="relative inline-block shrink-0"
      style={{ width: size, height: size }}
    >
      {showPhoto ? (
        <img
          src={user.avatarUrl ?? undefined}
          alt=""
          draggable={false}
          onError={() => setFailedUrl(user.avatarUrl)}
          className="size-full rounded-full bg-night-700 object-cover"
        />
      ) : (
        <span
          className={`grid size-full place-items-center rounded-full font-semibold text-night-950 ${colorFor(user.id)}`}
          style={{ fontSize: Math.round(size * 0.42) }}
        >
          {initialOf(user.displayName)}
        </span>
      )}
      {online !== undefined && (
        <span
          className="absolute -right-0.5 -bottom-0.5 grid place-items-center rounded-full bg-night-850 p-[3px]"
          style={{ width: dot + 6, height: dot + 6 }}
        >
          <span
            className={`size-full rounded-full ${online ? 'bg-mint-400' : 'border-2 border-chalk-500'}`}
          />
        </span>
      )}
    </span>
  );
}
