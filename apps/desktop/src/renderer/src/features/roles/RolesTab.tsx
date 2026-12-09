import { useMemo } from 'react';
import { useMembers } from '../servers/queries';
import { useRoles } from './queries';

/** Aba "Cargos" das configurações do servidor. */
export function RolesTab({ serverId }: { serverId: string }) {
  const roles = useRoles(serverId);
  const members = useMembers(serverId);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of members.data ?? []) {
      for (const id of m.roleIds) map.set(id, (map.get(id) ?? 0) + 1);
    }
    return map;
  }, [members.data]);

  if (roles.isPending) return <p className="text-sm text-chalk-500">Carregando cargos…</p>;
  if (roles.isError) {
    return <p className="text-sm text-chalk-500">Não foi possível carregar os cargos.</p>;
  }

  if (roles.data.length === 0) {
    return (
      <p className="text-sm text-chalk-300">
        Nenhum cargo ainda. Cargos dão cor ao nome e aparecem no perfil, mas não mudam o que cada um
        pode fazer.
      </p>
    );
  }

  return (
    <ul aria-label="Cargos, do mais alto para o mais baixo" className="space-y-1">
      {roles.data.map((role) => (
        <li key={role.id} className="flex items-center gap-2 rounded-md px-2 py-1.5">
          <ColorDot color={role.color} />
          <span className="min-w-0 flex-1 truncate">{role.name}</span>
          <PeopleCount count={counts.get(role.id) ?? 0} />
        </li>
      ))}
    </ul>
  );
}

/** Bolinha da cor do cargo; sem cor, só o contorno. */
export function ColorDot({ color }: { color: string | null }) {
  return (
    <span
      aria-hidden
      className="size-3 shrink-0 rounded-full border border-night-400"
      style={color ? { backgroundColor: color, borderColor: color } : undefined}
    />
  );
}

function PeopleCount({ count }: { count: number }) {
  return (
    <span className="shrink-0 text-xs text-chalk-500 tabular-nums">
      {count}
      <span className="sr-only">{count === 1 ? ' pessoa' : ' pessoas'}</span>
    </span>
  );
}
