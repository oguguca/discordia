import type { MemberView, RoleView } from '@discordia/shared';
import { Plus, X } from 'lucide-react';
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Avatar } from '../../components/Avatar';
import { errorMessage } from '../../lib/apiClient';
import { useSession } from '../auth/sessionStore';
import { useAssignRole, useRoles, useUnassignRole } from '../roles/queries';
import { useNameColors } from '../roles/useNameColors';
import { useMembers, useServer } from '../servers/queries';
import { splitRoles } from './memberRoles';

interface TriggerProps {
  serverId: string;
  userId: string;
  children: ReactNode;
  className?: string;
}

/**
 * Botão em volta da foto e do nome de alguém: abre o mini perfil ao lado. Quem não é (mais)
 * membro do servidor não vira botão.
 */
export function ProfileTrigger({ serverId, userId, children, className = '' }: TriggerProps) {
  const members = useMembers(serverId);
  const member = members.data?.find((m) => m.user.id === userId);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  // nome de âncora único por gatilho; o id do React traz caracteres que não valem num ident CSS
  const anchor = `--profile-${useId().replace(/[^\w-]/g, '')}`;

  // saiu do servidor com o perfil aberto: fecha, e não reabre sozinho se voltar
  if (!member && open) setOpen(false);
  if (!member) return <span className={className}>{children}</span>;

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        // com o perfil aberto, clicar de novo fecha
        onClick={() => setOpen((o) => !o)}
        className={`cursor-pointer text-left ${className}`}
        style={open ? { anchorName: anchor } : undefined}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <MiniProfile
            serverId={serverId}
            member={member}
            trigger={trigger}
            anchor={anchor}
            onClose={close}
          />,
          document.body,
        )}
    </>
  );
}

interface ProfileProps {
  serverId: string;
  member: MemberView;
  trigger: RefObject<HTMLButtonElement | null>;
  anchor: string;
  onClose(): void;
}

/**
 * Popover nativo (`popover="auto"`: Esc e clique fora fecham sozinhos), posicionado ao lado do
 * gatilho com anchor positioning. Só existe enquanto aberto.
 */
function MiniProfile({ serverId, member, trigger, anchor, onClose }: ProfileProps) {
  const popover = useRef<HTMLDivElement>(null);
  const color = useNameColors(serverId).get(member.user.id);
  const { user } = member;

  useLayoutEffect(() => {
    const el = popover.current;
    const source = trigger.current;
    if (!el || !source) return;

    /** Devolve o foco ao gatilho se ele estava no perfil (ou se perdeu no body). */
    function restoreFocus() {
      const active = document.activeElement;
      if (!active || active === document.body || el?.contains(active))
        source?.focus({ preventScroll: true });
    }
    function onToggle(e: Event) {
      if ((e as ToggleEvent).newState !== 'closed') return;
      restoreFocus();
      onClose();
    }

    el.addEventListener('toggle', onToggle);
    el.showPopover({ source });
    el.focus();
    return () => {
      el.removeEventListener('toggle', onToggle);
      if (el.contains(document.activeElement)) source.focus({ preventScroll: true });
      if (el.matches(':popover-open')) el.hidePopover();
    };
  }, [trigger, onClose]);

  return (
    <div
      ref={popover}
      popover="auto"
      role="dialog"
      aria-label={`Perfil de ${user.displayName}`}
      tabIndex={-1}
      className="inset-auto mx-2 my-0 max-h-[calc(100vh-16px)] w-[300px] overflow-y-auto rounded-lg border border-night-600 bg-night-850 p-0 text-chalk-100 shadow-xl shadow-black/40 outline-none"
      style={{
        positionAnchor: anchor,
        positionArea: 'right span-bottom',
        positionTryFallbacks: 'flip-inline, flip-block, flip-inline flip-block',
      }}
    >
      <Banner url={user.bannerUrl} />
      <div className="px-4 pb-4">
        <div className="-mt-10 inline-block rounded-full border-[5px] border-night-850">
          <Avatar user={user} size={72} online={member.online} />
        </div>
        <p
          className="mt-1 truncate font-display text-lg font-semibold"
          style={color ? { color } : undefined}
        >
          {user.displayName}
        </p>
        <p className="text-sm text-chalk-300">{member.online ? 'Online' : 'Offline'}</p>
        <RolesSection serverId={serverId} member={member} popover={popover} />
      </div>
    </div>
  );
}

function Banner({ url }: { url: string | null }) {
  // banner que falhou ao carregar volta para a cor lisa
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <div className="h-[100px] bg-night-600">
      {url && url !== failedUrl && (
        <img
          src={url}
          alt=""
          draggable={false}
          onError={() => setFailedUrl(url)}
          className="size-full object-cover"
        />
      )}
    </div>
  );
}

function RolesSection({
  serverId,
  member,
  popover,
}: {
  serverId: string;
  member: MemberView;
  popover: RefObject<HTMLDivElement | null>;
}) {
  const headingId = useId();
  const listId = useId();
  const roles = useRoles(serverId);
  const server = useServer(serverId);
  const { user: me } = useSession();
  const assign = useAssignRole();
  const unassign = useUnassignRole();
  const addButton = useRef<HTMLButtonElement>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isOwner = me !== null && server.data?.ownerId === me.id;
  const { has, lacks } = splitRoles(member.roleIds, roles.data ?? []);
  const name = member.user.displayName;
  const busy = assign.isPending || unassign.isPending;

  function add(role: RoleView) {
    if (busy) return; // um pedido por vez; os botões não são desabilitados para não perder o foco
    setError(null);
    assign.mutate(
      { serverId, userId: member.user.id, roleId: role.id },
      {
        onSuccess: () => {
          setAdding(false);
          addButton.current?.focus();
        },
        onError: (err) => setError(errorMessage(err, `Não foi possível dar o cargo a ${name}.`)),
      },
    );
  }

  function remove(role: RoleView) {
    if (busy) return;
    setError(null);
    unassign.mutate(
      { serverId, userId: member.user.id, roleId: role.id },
      {
        // o chip some: o foco volta ao perfil em vez de se perder
        onSuccess: () => popover.current?.focus(),
        onError: (err) => setError(errorMessage(err, `Não foi possível tirar o cargo de ${name}.`)),
      },
    );
  }

  return (
    <section aria-labelledby={headingId} className="mt-4 border-t border-night-600 pt-3">
      <h3 id={headingId} className="text-xs font-semibold tracking-wide text-chalk-500 uppercase">
        Cargos
      </h3>
      {has.length === 0 ? (
        <p className="mt-2 text-sm text-chalk-300">Sem cargos</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {has.map((role) => (
            <li
              key={role.id}
              className="flex max-w-full items-center gap-1.5 rounded-md bg-night-700 px-2 py-1 text-sm"
            >
              <RoleDot color={role.color} />
              <span className="min-w-0 truncate">{role.name}</span>
              {isOwner && (
                <button
                  type="button"
                  aria-label={`Tirar ${role.name}`}
                  title={`Tirar ${role.name}`}
                  onClick={() => remove(role)}
                  className="-mr-1 grid size-4 shrink-0 cursor-pointer place-items-center rounded-full text-chalk-300 hover:bg-night-500 hover:text-chalk-100"
                >
                  <X size={12} aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {isOwner && (roles.data?.length ?? 0) > 0 && (
        <div className="mt-3">
          <button
            ref={addButton}
            type="button"
            aria-expanded={adding}
            aria-controls={adding ? listId : undefined}
            onClick={() => setAdding((a) => !a)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-sm text-chalk-300 hover:bg-night-700 hover:text-chalk-100"
          >
            <Plus size={14} aria-hidden />
            Adicionar cargo
          </button>
          {adding &&
            (lacks.length === 0 ? (
              <p id={listId} className="mt-1 px-2 text-sm text-chalk-500">
                {name} já tem todos os cargos.
              </p>
            ) : (
              <ul
                id={listId}
                aria-label="Cargos para adicionar"
                className="mt-1 max-h-40 overflow-y-auto rounded-md border border-night-600 bg-night-900 p-1"
              >
                {lacks.map((role) => (
                  <li key={role.id}>
                    <button
                      type="button"
                      onClick={() => add(role)}
                      className="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-night-700"
                    >
                      <RoleDot color={role.color} />
                      <span className="min-w-0 truncate">{role.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2 text-sm text-coral-400">
          {error}
        </p>
      )}
    </section>
  );
}

/** Bolinha da cor do cargo; cargo sem cor fica cinza. */
function RoleDot({ color }: { color: string | null }) {
  return (
    <span
      aria-hidden
      className={`size-3 shrink-0 rounded-full ${color ? '' : 'bg-chalk-500'}`}
      style={color ? { backgroundColor: color } : undefined}
    />
  );
}
