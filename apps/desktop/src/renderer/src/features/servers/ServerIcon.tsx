import type { ServerSummary } from '@discordia/shared';
import { useState } from 'react';

/** Até duas iniciais: "Turma do sábado" → "TS". */
export function initials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => !/^(d[aeo]s?|e)$/i.test(w));
  return (words.length > 0 ? words : [name])
    .slice(0, 2)
    .map((w) => [...w][0] ?? '')
    .join('')
    .toLocaleUpperCase('pt-BR');
}

interface Props {
  server: Pick<ServerSummary, 'name' | 'iconUrl'>;
  /** Lado em pixels. */
  size: number;
}

/** Imagem do servidor ou, sem ela, as iniciais. Decorativo: o nome aparece em quem usa. */
export function ServerIcon({ server, size }: Props) {
  // imagem que falhou ao carregar: volta para as iniciais
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = server.iconUrl !== null && server.iconUrl !== failedUrl;

  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center overflow-hidden rounded-[inherit] font-semibold"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.31) }}
    >
      {showImage ? (
        <img
          src={server.iconUrl ?? undefined}
          alt=""
          draggable={false}
          onError={() => setFailedUrl(server.iconUrl)}
          className="size-full object-cover"
        />
      ) : (
        initials(server.name)
      )}
    </span>
  );
}
