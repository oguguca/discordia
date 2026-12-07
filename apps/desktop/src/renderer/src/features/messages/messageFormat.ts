import type { MessageView } from '@discordia/shared';

/** Mensagens seguidas do mesmo autor dentro desta janela dividem o mesmo cabeçalho. */
export const GROUP_WINDOW_MS = 5 * 60 * 1000;

/** `msg` abre um grupo novo (com avatar, nome e hora) depois de `previous`, a anterior? */
export function isGroupStart(previous: MessageView | undefined, msg: MessageView): boolean {
  if (!previous || previous.authorId !== msg.authorId) return true;
  return Date.parse(msg.createdAt) - Date.parse(previous.createdAt) > GROUP_WINDOW_MS;
}

/** "14:32" */
export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** "hoje às 14:32", "ontem às 09:05" ou "03/12/2026 às 23:59". */
export function formatMessageTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const day = sameDay(date, now)
    ? 'hoje'
    : sameDay(date, yesterday)
      ? 'ontem'
      : date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  return `${day} às ${formatClock(iso)}`;
}
