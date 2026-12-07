import type { PublicUser } from '@discordia/shared';
import { useCallback, useSyncExternalStore } from 'react';
import { typingText, typingTracker } from './typing';

interface Props {
  channelId: string;
  authors: Map<string, PublicUser> | undefined;
}

/** "Bia está digitando…" embaixo do campo de mensagem. */
export function TypingIndicator({ channelId, authors }: Props) {
  // avisa nas mudanças do tracker e, enquanto houver alguém, a cada segundo (para expirar)
  const subscribe = useCallback(
    (onChange: () => void) => {
      let timer: ReturnType<typeof setInterval> | undefined;
      const sync = () => {
        onChange();
        const anyone = typingTracker.active(channelId).length > 0;
        if (anyone && timer === undefined) {
          timer = setInterval(sync, 1000);
        } else if (!anyone && timer !== undefined) {
          clearInterval(timer);
          timer = undefined;
        }
      };
      const unsubscribe = typingTracker.subscribe(sync);
      if (typingTracker.active(channelId).length > 0) timer = setInterval(sync, 1000);
      return () => {
        unsubscribe();
        clearInterval(timer);
      };
    },
    [channelId],
  );
  // texto (string) como snapshot: só re-renderiza quando muda
  const ids = useSyncExternalStore(subscribe, () => typingTracker.active(channelId).join('\n'));
  const names = ids ? ids.split('\n').flatMap((id) => authors?.get(id)?.displayName ?? []) : [];
  const text = typingText(names);

  return (
    <p aria-live="polite" className="h-6 truncate px-4 text-[13px] leading-6 text-chalk-300">
      {text}
    </p>
  );
}
