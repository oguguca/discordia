import type { ChannelType, ChannelView } from '@discordia/shared';
import { Hash, MoreHorizontal, Plus, Settings, UserPlus, Volume2 } from 'lucide-react';
import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { NavLink } from 'react-router';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { IconButton } from '../../components/IconButton';
import { useSession } from '../auth/sessionStore';
import { InviteDialog } from '../servers/InviteDialog';
import { useDeleteChannel, useServer } from '../servers/queries';
import { ServerSettingsDialog } from '../servers/ServerSettingsDialog';
import { VoiceParticipants } from '../voice/VoiceParticipants';
import { useVoiceSession, voiceSession } from '../voice/voiceSession';
import { ChannelDialog, type ChannelDialogMode } from './ChannelDialog';

interface MenuState {
  channel: ChannelView;
  x: number;
  y: number;
  /** Quem abriu o menu: recebe o foco de volta ao fechar. */
  trigger: HTMLElement;
}

/** Coluna do servidor aberto: nome, convite, configurações e canais. */
export function ChannelList({ serverId }: { serverId: string }) {
  const server = useServer(serverId);
  const { user } = useSession();
  const voice = useVoiceSession();
  const deleteChannel = useDeleteChannel();
  const [serverDialog, setServerDialog] = useState<'invite' | 'settings' | null>(null);
  const [channelDialog, setChannelDialog] = useState<ChannelDialogMode | null>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [deleting, setDeleting] = useState<ChannelView | null>(null);

  if (!server.data) {
    return (
      <div className="flex-1 p-4 text-sm text-chalk-500">
        {server.isError ? (
          <>
            Não foi possível carregar o servidor.{' '}
            <button
              type="button"
              onClick={() => void server.refetch()}
              className="font-medium text-chalk-100 underline underline-offset-2"
            >
              Tentar de novo
            </button>
          </>
        ) : (
          'Carregando…'
        )}
      </div>
    );
  }

  const detail = server.data;
  const isOwner = detail.ownerId === user?.id;
  const openMenu = (channel: ChannelView, x: number, y: number, trigger: HTMLElement) =>
    setMenu({ channel, x, y, trigger });

  /** Fecha o menu devolvendo o foco a quem o abriu (o diálogo seguinte volta para lá). */
  function leaveMenu(next: () => void) {
    menu?.trigger.focus();
    setMenu(null);
    next();
  }

  const sections: { type: ChannelType; title: string; createLabel: string }[] = [
    { type: 'TEXT', title: 'Canais de texto', createLabel: 'Criar canal de texto' },
    { type: 'VOICE', title: 'Canais de voz', createLabel: 'Criar canal de voz' },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="border-b border-night-950/60 px-3 pt-4 pb-3">
        <div className="flex items-center gap-1 pl-1">
          <h2
            title={detail.name}
            className="min-w-0 flex-1 truncate font-display text-lg font-semibold tracking-tight"
          >
            {detail.name}
          </h2>
          {isOwner && (
            <IconButton
              label="Configurações do servidor"
              onClick={() => setServerDialog('settings')}
            >
              <Settings size={18} aria-hidden />
            </IconButton>
          )}
        </div>
        <button
          type="button"
          onClick={() => setServerDialog('invite')}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-night-700 px-3 py-2 text-sm font-medium text-chalk-100 transition-colors hover:bg-night-600"
        >
          <UserPlus size={16} aria-hidden />
          Convidar pessoas
        </button>
      </header>

      <nav aria-label="Canais" className="flex-1 space-y-5 overflow-y-auto px-2 py-4">
        {sections.map((section) => (
          <ChannelSection
            key={section.type}
            title={section.title}
            action={
              isOwner && (
                <IconButton
                  label={section.createLabel}
                  className="size-6"
                  onClick={() => setChannelDialog({ kind: 'create', serverId, type: section.type })}
                >
                  <Plus size={16} aria-hidden />
                </IconButton>
              )
            }
          >
            {detail.channels
              .filter((c) => c.type === section.type)
              .map((c) => (
                <ChannelRow
                  key={c.id}
                  channel={c}
                  menuOpen={menu?.channel.id === c.id}
                  onMenu={isOwner ? openMenu : undefined}
                  inVoice={voice.channel?.id === c.id}
                >
                  {c.type === 'VOICE' && <VoiceParticipants channel={c} />}
                </ChannelRow>
              ))}
          </ChannelSection>
        ))}
      </nav>

      {menu && (
        <ChannelMenu
          x={menu.x}
          y={menu.y}
          channelName={menu.channel.name}
          onDismiss={(focusTrigger) => {
            if (focusTrigger) menu.trigger.focus();
            setMenu(null);
          }}
          onRename={() =>
            leaveMenu(() => setChannelDialog({ kind: 'rename', channel: menu.channel }))
          }
          onDelete={() => leaveMenu(() => setDeleting(menu.channel))}
        />
      )}

      <InviteDialog
        serverId={detail.id}
        serverName={detail.name}
        open={serverDialog === 'invite'}
        onClose={() => setServerDialog(null)}
      />
      {isOwner && (
        <ServerSettingsDialog
          server={detail}
          open={serverDialog === 'settings'}
          onClose={() => setServerDialog(null)}
        />
      )}
      <ChannelDialog mode={channelDialog} onClose={() => setChannelDialog(null)} />
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={deleting ? `Apagar ${deleting.type === 'TEXT' ? '#' : ''}${deleting.name}?` : ''}
        confirmLabel="Apagar canal"
        onConfirm={() =>
          deleting
            ? deleteChannel.mutateAsync({ serverId, channelId: deleting.id })
            : Promise.resolve()
        }
      >
        {deleting?.type === 'VOICE'
          ? 'O canal de voz some para todo mundo. Não dá para desfazer.'
          : 'O canal e todas as mensagens dele somem para todo mundo. Não dá para desfazer.'}
      </ConfirmDialog>
    </div>
  );
}

function ChannelSection({
  title,
  action,
  children,
}: {
  title: string;
  action: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <div className="flex h-6 items-center justify-between pr-1 pl-2">
        <h3 id={id} className="text-[13px] font-semibold text-chalk-500">
          {title}
        </h3>
        {action}
      </div>
      <ul className="mt-1 space-y-0.5">{children}</ul>
    </section>
  );
}

const rowBase = 'flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left';

function ChannelRow({
  channel,
  menuOpen,
  onMenu,
  inVoice,
  children,
}: {
  channel: ChannelView;
  menuOpen: boolean;
  /** Só para o dono: abre o menu de renomear e apagar. */
  onMenu?: (channel: ChannelView, x: number, y: number, trigger: HTMLElement) => void;
  /** O canal de voz em que o usuário está agora. */
  inVoice: boolean;
  /** Abaixo da linha (quem está no canal de voz). */
  children?: ReactNode;
}) {
  const Icon = channel.type === 'TEXT' ? Hash : Volume2;
  const padForMenu = onMenu ? 'pr-8' : '';
  const onContextMenu = onMenu
    ? (e: MouseEvent<HTMLElement>) => {
        e.preventDefault();
        onMenu(channel, e.clientX, e.clientY, e.currentTarget);
      }
    : undefined;
  const label = (
    <>
      <Icon size={18} aria-hidden className="shrink-0 text-chalk-500" />
      <span className="truncate">{channel.name}</span>
    </>
  );

  return (
    <li>
      <div className="group relative">
        {channel.type === 'TEXT' ? (
          <NavLink
            to={`/servers/${channel.serverId}/channels/${channel.id}`}
            onContextMenu={onContextMenu}
            className={({ isActive }) =>
              `${rowBase} ${padForMenu} ${
                isActive
                  ? 'bg-night-700 font-medium text-chalk-100'
                  : 'text-chalk-300 hover:bg-night-800 hover:text-chalk-100'
              }`
            }
          >
            {label}
          </NavLink>
        ) : (
          // clicar entra no canal sem mudar de rota: a conversa aberta continua na tela
          <button
            type="button"
            aria-label={`Entrar no canal de voz ${channel.name}`}
            aria-current={inVoice ? 'true' : undefined}
            onClick={() => void voiceSession.join(channel)}
            onContextMenu={onContextMenu}
            className={`${rowBase} ${padForMenu} ${
              inVoice
                ? 'bg-night-700 font-medium text-chalk-100'
                : 'text-chalk-300 hover:bg-night-800 hover:text-chalk-100'
            }`}
          >
            {label}
          </button>
        )}
        {onMenu && (
          <button
            type="button"
            aria-label={`Opções do canal ${channel.name}`}
            title="Opções do canal"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              onMenu(channel, rect.left, rect.bottom + 4, e.currentTarget);
            }}
            className={`absolute top-1/2 right-1 grid size-6 -translate-y-1/2 place-items-center rounded text-chalk-300 group-hover:opacity-100 hover:text-chalk-100 focus-visible:opacity-100 ${menuOpen ? 'opacity-100' : 'opacity-0'}`}
          >
            <MoreHorizontal size={16} aria-hidden />
          </button>
        )}
      </div>
      {children}
    </li>
  );
}

const MARGIN = 8;

function ChannelMenu({
  x,
  y,
  channelName,
  onDismiss,
  onRename,
  onDelete,
}: {
  x: number;
  y: number;
  channelName: string;
  /** Fechou sem escolher nada; `focusTrigger` quando o foco ficaria perdido (ex.: Esc). */
  onDismiss(focusTrigger: boolean): void;
  onRename(): void;
  onDelete(): void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // popover nativo: fica por cima de tudo e fecha com Esc ou clique fora
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.showPopover();
    const rect = el.getBoundingClientRect();
    if (rect.bottom > window.innerHeight - MARGIN) {
      el.style.top = `${Math.max(MARGIN, window.innerHeight - rect.height - MARGIN)}px`;
    }
    if (rect.right > window.innerWidth - MARGIN) {
      el.style.left = `${Math.max(MARGIN, window.innerWidth - rect.width - MARGIN)}px`;
    }
    el.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, []);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    const current = items.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? items.length - 1
          : (current + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  }

  const item =
    'flex w-full items-center rounded px-2.5 py-1.5 text-left text-sm font-medium hover:bg-night-600 focus-visible:bg-night-600 focus-visible:-outline-offset-2';

  return (
    <div
      ref={ref}
      popover="auto"
      role="menu"
      aria-label={`Opções do canal ${channelName}`}
      onKeyDown={onKeyDown}
      onToggle={(e) => {
        if (e.newState !== 'closed') return;
        const lost = !document.activeElement || document.activeElement === document.body;
        onDismiss(lost);
      }}
      style={{ left: x, top: y }}
      className="inset-auto m-0 w-48 rounded-lg border border-night-600 bg-night-700 p-1.5 text-chalk-100 shadow-xl shadow-black/40"
    >
      <button type="button" role="menuitem" onClick={onRename} className={`${item} text-chalk-100`}>
        Renomear canal
      </button>
      <button type="button" role="menuitem" onClick={onDelete} className={`${item} text-coral-400`}>
        Apagar canal
      </button>
    </div>
  );
}
