import type { ChannelView, MessageView, PublicUser } from '@discordia/shared';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { isGroupStart } from './messageFormat';
import { MessageItem } from './MessageItem';
import { useDeleteMessage, useMessages } from './queries';

interface Props {
  channel: ChannelView;
  authors: Map<string, PublicUser>;
  /** userId para a cor do nome (cargo mais alto com cor). */
  nameColors: Map<string, string>;
  currentUserId: string | undefined;
}

/**
 * Histórico do canal. O contêiner usa `flex-col-reverse`: a rolagem começa (e fica) no fim, e
 * as páginas antigas entram no topo sem mexer no que está na tela.
 */
export function MessageList({ channel, authors, nameColors, currentUserId }: Props) {
  const messages = useMessages(channel.id);
  const deleteMessage = useDeleteMessage();
  const scroller = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<MessageView | null>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = messages;

  // sentinela no topo: chegando perto dela, carrega a página anterior
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage || isFetchingNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void fetchNextPage();
      },
      { root: scroller.current, rootMargin: '400px 0px 0px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (messages.isPending) {
    return <Status>Carregando mensagens…</Status>;
  }
  if (messages.isError && !messages.data) {
    return (
      <Status>
        Não foi possível carregar as mensagens.{' '}
        <button
          type="button"
          onClick={() => void messages.refetch()}
          className="font-medium text-chalk-100 underline underline-offset-2"
        >
          Tentar de novo
        </button>
      </Status>
    );
  }

  // a API manda da mais nova para a mais antiga; na tela, a mais antiga vem primeiro
  const ordered = messages.data.pages.flatMap((p) => p.messages).reverse();

  return (
    <>
      <div ref={scroller} className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto">
        <div className="pb-4">
          <div ref={sentinel} aria-hidden />
          {hasNextPage ? (
            <p className="h-11 px-4 py-3 text-center text-sm text-chalk-500">
              {isFetchingNextPage && 'Carregando mensagens antigas…'}
            </p>
          ) : (
            <div className="px-4 pt-10 pb-2">
              <h2 className="font-display text-3xl font-semibold tracking-tight">
                Boas-vindas a #{channel.name}
              </h2>
              <p className="mt-1 text-chalk-300">Este é o começo do canal.</p>
            </div>
          )}
          <ol aria-label={`Mensagens em #${channel.name}`}>
            {ordered.map((m, i) => (
              <MessageItem
                key={m.id}
                serverId={channel.serverId}
                message={m}
                author={authors.get(m.authorId)}
                nameColor={nameColors.get(m.authorId)}
                groupStart={isGroupStart(ordered[i - 1], m)}
                own={m.authorId === currentUserId}
                editing={editingId === m.id}
                onEditingChange={(on) => setEditingId(on ? m.id : null)}
                onDelete={setDeleting}
              />
            ))}
          </ol>
        </div>
      </div>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Apagar mensagem?"
        confirmLabel="Apagar mensagem"
        onConfirm={() =>
          deleting
            ? deleteMessage.mutateAsync({ channelId: channel.id, messageId: deleting.id })
            : Promise.resolve()
        }
      >
        <blockquote className="line-clamp-3 border-l-2 border-night-500 pl-3 break-words whitespace-pre-wrap text-chalk-100">
          {deleting?.content}
        </blockquote>
        <p className="mt-3">A mensagem some para todo mundo. Não dá para desfazer.</p>
      </ConfirmDialog>
    </>
  );
}

function Status({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-8 text-sm text-chalk-500">
      <p>{children}</p>
    </div>
  );
}
