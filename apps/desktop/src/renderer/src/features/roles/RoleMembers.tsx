import type { MemberView, RoleView } from '@discordia/shared';
import { useId } from 'react';
import { Avatar } from '../../components/Avatar';
import { errorMessage } from '../../lib/apiClient';
import { useAssignRole, useUnassignRole } from './queries';

interface Props {
  serverId: string;
  role: RoleView;
  members: MemberView[] | undefined;
  /** A lista de membros não carregou. */
  failed?: boolean;
}

/** Seção "Membros" do cargo: um checkbox por pessoa, que dá ou tira o cargo na hora. */
export function RoleMembers({ serverId, role, members, failed = false }: Props) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="mt-8 border-t border-night-600 pt-6">
      <h3 id={headingId} className="font-semibold">
        Membros
      </h3>
      <p className="mt-1 text-sm text-chalk-300">Marque quem tem este cargo.</p>
      {members === undefined && failed ? (
        <p role="alert" className="mt-3 text-sm text-coral-400">
          Não foi possível carregar os membros.
        </p>
      ) : members === undefined ? (
        <p className="mt-3 text-sm text-chalk-500">Carregando membros…</p>
      ) : (
        <ul className="mt-3 max-h-60 space-y-0.5 overflow-y-auto pr-1">
          {members.map((m) => (
            <MemberToggle key={m.user.id} serverId={serverId} role={role} member={m} />
          ))}
        </ul>
      )}
    </section>
  );
}

function MemberToggle({
  serverId,
  role,
  member,
}: {
  serverId: string;
  role: RoleView;
  member: MemberView;
}) {
  const assign = useAssignRole();
  const unassign = useUnassignRole();
  const errorId = useId();
  const has = member.roleIds.includes(role.id);
  // enquanto a API responde, já mostra o que foi pedido
  const checked = assign.isPending ? true : unassign.isPending ? false : has;
  const busy = assign.isPending || unassign.isPending;
  const failed = assign.error ?? unassign.error;

  function onChange(next: boolean) {
    if (busy) return; // um pedido por vez; o checkbox não é desabilitado para não perder o foco
    assign.reset();
    unassign.reset();
    const input = { serverId, userId: member.user.id, roleId: role.id };
    if (next) assign.mutate(input);
    else unassign.mutate(input);
  }

  return (
    <li>
      <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-night-700/60">
        <input
          type="checkbox"
          checked={checked}
          aria-busy={busy || undefined}
          onChange={(e) => onChange(e.currentTarget.checked)}
          aria-describedby={failed ? errorId : undefined}
          className="size-4 shrink-0 accent-marigold-400"
        />
        <Avatar user={member.user} size={24} />
        <span className="min-w-0 truncate text-sm">{member.user.displayName}</span>
      </label>
      {failed && (
        <p id={errorId} role="alert" className="px-2 pb-1 text-sm text-coral-400">
          {errorMessage(
            failed,
            has
              ? `Não foi possível tirar o cargo de ${member.user.displayName}.`
              : `Não foi possível dar o cargo a ${member.user.displayName}.`,
          )}
        </p>
      )}
    </li>
  );
}
