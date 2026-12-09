import { ROLE_LIMIT } from '@discordia/shared';
import { Plus } from 'lucide-react';
import { type DragEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { errorMessage } from '../../lib/apiClient';
import { useMembers } from '../servers/queries';
import { RoleEditor } from './RoleEditor';
import { type Direction, RoleRow } from './RoleRow';
import { useCreateRole, useReorderRoles, useRoles } from './queries';
import { moveRole } from './reorder';

/** Tipo próprio: com text/plain, soltar a linha num campo de texto colava o id do cargo. */
const ROLE_DRAG_TYPE = 'application/x-discordia-role';

/** Aba "Cargos" das configurações do servidor: a lista à esquerda, o cargo escolhido à direita. */
export function RolesTab({ serverId }: { serverId: string }) {
  const roles = useRoles(serverId);
  const members = useMembers(serverId);
  const create = useCreateRole();
  const reorder = useReorderRoles();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const listRef = useRef<HTMLUListElement>(null);
  const createRef = useRef<HTMLButtonElement>(null);
  // depois de "Subir"/"Descer" a linha muda de lugar: o foco volta para o mesmo botão
  const focusAfterMove = useRef<{ roleId: string; direction: Direction } | null>(null);
  const limitId = useId();

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of members.data ?? []) {
      for (const id of m.roleIds) map.set(id, (map.get(id) ?? 0) + 1);
    }
    return map;
  }, [members.data]);

  useEffect(() => {
    const pending = focusAfterMove.current;
    const list = listRef.current;
    if (!pending || !list) return;
    focusAfterMove.current = null;
    const button = (direction: Direction) =>
      list.querySelector<HTMLButtonElement>(
        `[data-role="${CSS.escape(pending.roleId)}"] [data-move="${direction}"]`,
      );
    const same = button(pending.direction);
    // chegou na ponta: o botão ficou desabilitado, então vai para o outro
    const target =
      same && !same.disabled ? same : button(pending.direction === 'up' ? 'down' : 'up');
    target?.focus();
  }, [roles.data]);

  if (roles.isPending) return <p className="text-sm text-chalk-500">Carregando cargos…</p>;
  if (roles.isError) {
    return <p className="text-sm text-chalk-500">Não foi possível carregar os cargos.</p>;
  }

  const list = roles.data;
  const selected = list.find((r) => r.id === selectedId) ?? list[0] ?? null;
  const atLimit = list.length >= ROLE_LIMIT;

  function onCreate() {
    create.mutate(
      { serverId, name: 'novo cargo', color: null },
      {
        onSuccess: (role) => {
          setSelectedId(role.id);
          setCreatedId(role.id);
        },
      },
    );
  }

  function move(from: number, to: number, focus?: Direction) {
    const role = list[from];
    if (!role || from === to || to < 0 || to >= list.length) return;
    const roleIds = moveRole(
      list.map((r) => r.id),
      from,
      to,
    );
    if (focus) focusAfterMove.current = { roleId: role.id, direction: focus };
    reorder.mutate({ serverId, roleIds });
    setAnnouncement(`${role.name} agora está na posição ${to + 1} de ${roleIds.length}.`);
  }

  function endDrag() {
    setDragIndex(null);
    setOverIndex(null);
  }

  function onDrop(e: DragEvent<HTMLLIElement>, to: number) {
    if (!e.dataTransfer.types.includes(ROLE_DRAG_TYPE)) return;
    e.preventDefault();
    if (dragIndex !== null) move(dragIndex, to);
    endDrag();
  }

  return (
    <div className="grid gap-6 sm:grid-cols-[17rem_minmax(0,1fr)]">
      <div className="min-w-0">
        <button
          ref={createRef}
          type="button"
          onClick={onCreate}
          disabled={atLimit || create.isPending}
          aria-describedby={atLimit ? limitId : undefined}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-night-700 px-4 py-2 text-sm font-medium text-chalk-100 transition-colors hover:bg-night-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Plus size={16} aria-hidden />
          {create.isPending ? 'Criando…' : 'Criar cargo'}
        </button>
        {atLimit && (
          <p id={limitId} className="mt-2 text-sm text-chalk-500">
            Este servidor já tem {ROLE_LIMIT} cargos, o máximo. Apague um para criar outro.
          </p>
        )}
        {create.isError && (
          <p role="alert" className="mt-2 text-sm text-coral-400">
            {errorMessage(create.error, 'Não foi possível criar o cargo.')}
          </p>
        )}

        {list.length === 0 ? (
          <p className="mt-4 text-sm text-chalk-300">
            Nenhum cargo ainda. Cargos dão cor ao nome e aparecem no perfil, mas não mudam o que
            cada um pode fazer.
          </p>
        ) : (
          <>
            <p className="mt-4 text-xs text-chalk-500">
              Do mais alto para o mais baixo. Arraste ou use as setas para mudar a ordem.
            </p>
            <ul
              ref={listRef}
              aria-label="Cargos, do mais alto para o mais baixo"
              className="mt-2 max-h-[24rem] space-y-0.5 overflow-y-auto pr-1"
            >
              {list.map((role, index) => (
                <RoleRow
                  key={role.id}
                  role={role}
                  count={counts.get(role.id) ?? 0}
                  selected={role.id === selected?.id}
                  first={index === 0}
                  last={index === list.length - 1}
                  dropTarget={overIndex === index && dragIndex !== index}
                  onSelect={() => {
                    setSelectedId(role.id);
                    setCreatedId(null);
                  }}
                  onMove={(direction) =>
                    move(index, direction === 'up' ? index - 1 : index + 1, direction)
                  }
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData(ROLE_DRAG_TYPE, role.id);
                    setDragIndex(index);
                  }}
                  onDragOver={(e) => {
                    if (dragIndex === null || !e.dataTransfer.types.includes(ROLE_DRAG_TYPE))
                      return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    setOverIndex(index);
                  }}
                  onDrop={(e) => onDrop(e, index)}
                  onDragEnd={endDrag}
                />
              ))}
            </ul>
          </>
        )}
        {reorder.isError && (
          <p role="alert" className="mt-2 text-sm text-coral-400">
            {errorMessage(reorder.error, 'Não foi possível mudar a ordem dos cargos.')}
          </p>
        )}
        <p role="status" className="sr-only">
          {announcement}
        </p>
      </div>

      <div className="min-w-0">
        {selected && (
          <RoleEditor
            key={selected.id}
            serverId={serverId}
            role={selected}
            memberCount={counts.get(selected.id) ?? 0}
            members={members.data}
            membersFailed={members.isError}
            justCreated={selected.id === createdId}
            onDeleted={() => requestAnimationFrame(() => createRef.current?.focus())}
          />
        )}
      </div>
    </div>
  );
}
