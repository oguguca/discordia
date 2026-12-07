import { type ChannelView, MESSAGE_MAX_LENGTH } from '@discordia/shared';
import { type ChangeEvent, type KeyboardEvent, useId, useRef, useState } from 'react';
import { errorMessage } from '../../lib/apiClient';
import { connectSocket } from '../../lib/socket';
import { useSendMessage } from './queries';
import { shouldEmitTyping } from './typing';

/** O contador aparece a partir daqui. */
const COUNTER_FROM = 1800;

/** Campo de mensagem: Enter envia, Shift+Enter quebra a linha. */
export function Composer({ channel }: { channel: ChannelView }) {
  const send = useSendMessage();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const lastTypingAt = useRef<number | null>(null);
  const counterId = useId();
  const errorId = useId();

  const length = text.trim().length;
  const tooLong = length > MESSAGE_MAX_LENGTH;
  const showCounter = length >= COUNTER_FROM;

  function onChange(e: ChangeEvent<HTMLTextAreaElement>) {
    setText(e.target.value);
    setError(null);
    const now = Date.now();
    if (e.target.value.trim() && shouldEmitTyping(lastTypingAt.current, now)) {
      lastTypingAt.current = now;
      // volatile: sem conexão, o aviso é descartado em vez de chegar atrasado
      connectSocket().volatile.emit('typing:start', { channelId: channel.id });
    }
  }

  async function submit() {
    const content = text.trim();
    if (!content || tooLong || send.isPending) return;
    try {
      await send.mutateAsync({ channelId: channel.id, content });
      setText('');
      // a mensagem já tirou o "digitando" dos outros: o próximo caractere avisa de novo
      lastTypingAt.current = null;
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível enviar a mensagem.'));
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    void submit();
  }

  const describedBy = [showCounter && counterId, error && errorId].filter(Boolean).join(' ');

  return (
    <div className="shrink-0 px-4 pt-1">
      <div
        className={`flex items-end gap-3 rounded-lg border bg-night-800 px-4 py-2.5 transition-colors focus-within:border-night-400 ${tooLong ? 'border-coral-400' : 'border-night-600'}`}
      >
        <textarea
          value={text}
          onChange={onChange}
          onKeyDown={onKeyDown}
          readOnly={send.isPending}
          // ao abrir um canal, já dá para digitar
          autoFocus
          rows={1}
          placeholder={`Conversar em #${channel.name}`}
          aria-label={`Mensagem para #${channel.name}`}
          aria-invalid={tooLong || undefined}
          aria-describedby={describedBy || undefined}
          className="field-sizing-content max-h-[40vh] min-h-6 flex-1 resize-none bg-transparent leading-6 text-chalk-100 placeholder:text-chalk-500 focus-visible:outline-none"
        />
        {showCounter && (
          <span
            id={counterId}
            className={`shrink-0 text-xs leading-6 tabular-nums ${tooLong ? 'font-semibold text-coral-400' : 'text-chalk-500'}`}
          >
            {length}/{MESSAGE_MAX_LENGTH}
          </span>
        )}
      </div>
      {tooLong && (
        <p role="alert" className="mt-1.5 text-sm text-coral-400">
          A mensagem pode ter no máximo {MESSAGE_MAX_LENGTH} caracteres. Encurte para enviar.
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-sm text-coral-400">
          {error}
        </p>
      )}
    </div>
  );
}
