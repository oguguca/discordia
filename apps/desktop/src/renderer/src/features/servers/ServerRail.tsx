import type { ServerSummary } from '@discordia/shared';
import { LogIn, Plus } from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router';
import { CreateServerDialog } from './CreateServerDialog';
import { JoinServerDialog } from './JoinServerDialog';

/** Até duas iniciais: "Turma do sábado" → "TS". */
function initials(name: string): string {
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

const tile =
  'grid size-12 place-items-center text-[15px] font-semibold transition-[border-radius,background-color,color] duration-150 motion-reduce:transition-none';

export function ServerRail({ servers }: { servers: ServerSummary[] }) {
  const [dialog, setDialog] = useState<'create' | 'join' | null>(null);
  const close = () => setDialog(null);

  return (
    <>
      <nav
        aria-label="Servidores"
        className="flex w-[72px] shrink-0 flex-col items-center gap-2 overflow-y-auto bg-night-950 py-3"
      >
        <ul className="flex flex-col items-center gap-2">
          {servers.map((s) => (
            <li key={s.id} className="relative">
              <NavLink
                to={`/servers/${s.id}`}
                aria-label={s.name}
                title={s.name}
                className={({ isActive }) =>
                  `peer ${tile} ${
                    isActive
                      ? 'rounded-2xl bg-night-600 text-chalk-100'
                      : 'rounded-full bg-night-800 text-chalk-300 hover:rounded-2xl hover:bg-night-700 hover:text-chalk-100'
                  }`
                }
              >
                {initials(s.name)}
              </NavLink>
              {/* marca do selecionado: uma barra ao lado, além do formato e da cor do botão */}
              <span
                aria-hidden
                className="absolute top-1/2 -left-3 h-0 w-1 -translate-y-1/2 rounded-r-full bg-chalk-100 transition-[height] duration-150 peer-hover:h-5 peer-aria-[current=page]:h-10 motion-reduce:transition-none"
              />
            </li>
          ))}
        </ul>
        {servers.length > 0 && <hr aria-hidden className="my-1 w-8 border-t-2 border-night-700" />}
        <button
          type="button"
          aria-label="Criar servidor"
          title="Criar servidor"
          onClick={() => setDialog('create')}
          className={`${tile} rounded-full bg-night-800 text-mint-400 hover:rounded-2xl hover:bg-night-700`}
        >
          <Plus size={22} aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Entrar em servidor"
          title="Entrar em servidor"
          onClick={() => setDialog('join')}
          className={`${tile} rounded-full bg-night-800 text-chalk-300 hover:rounded-2xl hover:bg-night-700 hover:text-chalk-100`}
        >
          <LogIn size={20} aria-hidden />
        </button>
      </nav>
      <CreateServerDialog open={dialog === 'create'} onClose={close} />
      <JoinServerDialog open={dialog === 'join'} onClose={close} />
    </>
  );
}
