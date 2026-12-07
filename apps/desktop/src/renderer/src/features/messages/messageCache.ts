import type { MessagePage, MessageView } from '@discordia/shared';
import type { InfiniteData } from '@tanstack/react-query';

/** Páginas do histórico de um canal: a primeira tem as mensagens mais novas. */
export type MessagePages = InfiniteData<MessagePage, string | undefined>;

/**
 * Nova mensagem no início da primeira página. Quem envia recebe a mesma mensagem duas vezes
 * (resposta do POST e evento do socket): a repetida é ignorada.
 */
export function addMessage(data: MessagePages, msg: MessageView): MessagePages {
  const [first, ...rest] = data.pages;
  if (!first) return data;
  if (data.pages.some((p) => p.messages.some((m) => m.id === msg.id))) return data;
  return { ...data, pages: [{ ...first, messages: [msg, ...first.messages] }, ...rest] };
}

export function replaceMessage(data: MessagePages, msg: MessageView): MessagePages {
  return {
    ...data,
    pages: data.pages.map((p) => ({
      ...p,
      messages: p.messages.map((m) => (m.id === msg.id ? msg : m)),
    })),
  };
}

export function removeMessage(data: MessagePages, messageId: string): MessagePages {
  return {
    ...data,
    pages: data.pages.map((p) => ({
      ...p,
      messages: p.messages.filter((m) => m.id !== messageId),
    })),
  };
}
