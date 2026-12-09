import type { MemberView } from '@discordia/shared';
import { Crown } from 'lucide-react';
import { useId } from 'react';
import { Avatar } from '../../components/Avatar';
import { ProfileTrigger } from '../profile/MiniProfile';
import { useNameColors } from '../roles/useNameColors';
import { useMembers } from './queries';

/** Coluna da direita: quem está online e quem não está, cada grupo com a sua contagem. */
export function MemberList({ serverId }: { serverId: string }) {
  const members = useMembers(serverId);
  const colors = useNameColors(serverId);
  const online = members.data?.filter((m) => m.online) ?? [];
  const offline = members.data?.filter((m) => !m.online) ?? [];

  return (
    <aside
      aria-label="Membros"
      className="w-60 shrink-0 space-y-6 overflow-y-auto bg-night-850 px-3 py-5"
    >
      {members.isPending && <p className="px-2 text-sm text-chalk-500">Carregando membros…</p>}
      {members.isError && (
        <p className="px-2 text-sm text-chalk-500">Não foi possível carregar os membros.</p>
      )}
      {members.data && (
        <>
          <MemberGroup
            serverId={serverId}
            title={`Online — ${online.length}`}
            members={online}
            colors={colors}
          />
          <MemberGroup
            serverId={serverId}
            title={`Offline — ${offline.length}`}
            members={offline}
            colors={colors}
          />
        </>
      )}
    </aside>
  );
}

interface GroupProps {
  serverId: string;
  title: string;
  members: MemberView[];
  /** userId para a cor do cargo mais alto. */
  colors: Map<string, string>;
}

function MemberGroup({ serverId, title, members, colors }: GroupProps) {
  const id = useId();
  if (members.length === 0) return null;
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="px-2 text-[13px] font-semibold text-chalk-500">
        {title}
      </h2>
      <ul className="mt-1.5">
        {members.map((m) => (
          <li key={m.user.id}>
            <ProfileTrigger
              serverId={serverId}
              userId={m.user.id}
              className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 hover:bg-night-700/60"
            >
              <Avatar user={m.user} size={32} online={m.online} />
              <MemberName
                name={m.user.displayName}
                online={m.online}
                color={colors.get(m.user.id)}
              />
              {m.role === 'OWNER' && (
                <span title="Dono do servidor" className="shrink-0 text-chalk-300">
                  <Crown size={14} aria-hidden />
                  <span className="sr-only">(dono)</span>
                </span>
              )}
            </ProfileTrigger>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Nome na cor do cargo. Offline sem cor fica no cinza apagado; com cor não se reduz a opacidade
 * (derrubaria o contraste abaixo de 4,5:1), e o ponto offline do avatar já diz o estado.
 */
function MemberName({ name, online, color }: { name: string; online: boolean; color?: string }) {
  const tone = color ? '' : online ? 'text-chalk-100' : 'text-chalk-500';
  return (
    <span className={`min-w-0 truncate text-[15px] ${tone}`} style={color ? { color } : undefined}>
      {name}
    </span>
  );
}
