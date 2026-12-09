import { type MessageView, messageContent, type PublicUser } from '@discordia/shared';
import { Pencil, Trash2 } from 'lucide-react';
import { type KeyboardEvent, useRef, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { IconButton } from '../../components/IconButton';
import { errorMessage } from '../../lib/apiClient';
import { ProfileTrigger } from '../profile/MiniProfile';
import { formatClock, formatMessageTime } from './messageFormat';
import { useEditMessage } from './queries';

interface Props {
  serverId: string;
  message: MessageView;
  /** `undefined`: quem escreveu não está mais no servidor. */
  author: PublicUser | undefined;
  /** Cor do cargo mais alto de quem escreveu, se tiver. */
  nameColor?: string;
  /** Primeira de um grupo: mostra avatar, nome e hora. */
  groupStart: boolean;
  /** Mensagem de quem está usando o app: pode editar e apagar. */
  own: boolean;
  editing: boolean;
  onEditingChange(editing: boolean): void;
  onDelete(message: MessageView): void;
}

const REMOVED_NAME = 'Usuário removido';

export function MessageItem({
  serverId,
  message,
  author,
  nameColor,
  groupStart,
  own,
  editing,
  onEditingChange,
  onDelete,
}: Props) {
  const editButton = useRef<HTMLButtonElement>(null);
  const name = author?.displayName ?? REMOVED_NAME;

  /** Sai da edição devolvendo o foco ao botão "Editar". */
  function stopEditing() {
    editButton.current?.focus();
    onEditingChange(false);
  }

  return (
    <li
      className={`group relative flex gap-4 px-4 py-0.5 hover:bg-night-850/70 focus-within:bg-night-850/70 ${groupStart ? 'mt-4' : ''} ${editing ? 'bg-night-850/70' : ''}`}
    >
      {groupStart ? (
        // com autor, a foto fica dentro do botão do nome (um só gatilho) e é posicionada aqui
        <div className="mt-0.5 w-10 shrink-0">
          {!author && (
            <Avatar
              user={{ id: message.authorId, displayName: REMOVED_NAME, avatarUrl: null }}
              size={40}
            />
          )}
        </div>
      ) : (
        <time
          dateTime={message.createdAt}
          className="w-10 shrink-0 pt-0.5 text-right text-[11px] leading-6 text-chalk-500 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
        >
          {formatClock(message.createdAt)}
        </time>
      )}

      <div className="min-w-0 flex-1">
        {groupStart ? (
          <p className="flex items-baseline gap-2">
            {author ? (
              <ProfileTrigger
                serverId={serverId}
                userId={author.id}
                className="group/author min-w-0 rounded-sm font-semibold text-chalk-100"
              >
                {/* relativo ao <li>: o mesmo lugar da coluna da foto */}
                <span className="absolute top-1 left-4">
                  <Avatar user={author} size={40} />
                </span>
                <span
                  className="group-hover/author:underline"
                  style={nameColor ? { color: nameColor } : undefined}
                >
                  {name}
                </span>
              </ProfileTrigger>
            ) : (
              <span className="font-semibold text-chalk-500">{name}</span>
            )}
            <time dateTime={message.createdAt} className="text-xs text-chalk-500">
              {formatMessageTime(message.createdAt)}
            </time>
          </p>
        ) : (
          // no grupo o nome não se repete na tela, mas o leitor de tela precisa dele
          <span className="sr-only">{name}:</span>
        )}
        {editing ? (
          <EditForm message={message} onDone={stopEditing} />
        ) : (
          <p data-selectable className="leading-6 break-words whitespace-pre-wrap text-chalk-100">
            {message.content}
            {message.editedAt && (
              <span
                title={`Editada ${formatMessageTime(message.editedAt)}`}
                className="ml-1.5 text-xs text-chalk-500"
              >
                (editada)
              </span>
            )}
          </p>
        )}
      </div>

      {own && (
        <div className="absolute -top-3 right-4 flex rounded-md border border-night-600 bg-night-800 p-0.5 opacity-0 shadow-lg shadow-black/30 group-focus-within:opacity-100 group-hover:opacity-100">
          <IconButton
            ref={editButton}
            label="Editar mensagem"
            aria-pressed={editing}
            onClick={() => onEditingChange(!editing)}
          >
            <Pencil size={16} aria-hidden />
          </IconButton>
          <IconButton label="Apagar mensagem" onClick={() => onDelete(message)}>
            <Trash2 size={16} aria-hidden />
          </IconButton>
        </div>
      )}
    </li>
  );
}

/** Edição no lugar: Enter salva, Shift+Enter quebra a linha, Esc cancela. */
function EditForm({ message, onDone }: { message: MessageView; onDone(): void }) {
  const edit = useEditMessage();
  const [text, setText] = useState(message.content);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const parsed = messageContent.safeParse(text);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Mensagem inválida');
      return;
    }
    if (parsed.data === message.content) {
      onDone();
      return;
    }
    try {
      await edit.mutateAsync({ messageId: message.id, content: parsed.data });
      onDone();
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível salvar a edição.'));
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onDone();
    } else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!edit.isPending) void save();
    }
  }

  return (
    <div className="mt-1">
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setError(null);
        }}
        onKeyDown={onKeyDown}
        readOnly={edit.isPending}
        autoFocus
        onFocus={(e) => {
          // cursor no fim do texto, como em qualquer editor
          const end = e.currentTarget.value.length;
          e.currentTarget.setSelectionRange(end, end);
        }}
        aria-label="Editar mensagem"
        aria-invalid={error ? true : undefined}
        className="field-sizing-content max-h-[40vh] w-full resize-none rounded-md border border-night-400 bg-night-950 px-3 py-2 leading-6 text-chalk-100 focus:border-marigold-400 focus-visible:outline-none"
      />
      <p className="mt-1 text-xs text-chalk-500">Enter salva, Esc cancela.</p>
      {error && (
        <p role="alert" className="mt-1 text-sm text-coral-400">
          {error}
        </p>
      )}
    </div>
  );
}
