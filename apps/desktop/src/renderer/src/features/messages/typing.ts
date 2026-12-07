import { TYPING_THROTTLE_MS, TYPING_TTL_MS } from '@discordia/shared';

/** Quem está digitando em cada canal; cada aviso vale por `TYPING_TTL_MS`. */
export function createTypingTracker(now: () => number = Date.now) {
  /** canal → usuário → quando o aviso expira */
  const typists = new Map<string, Map<string, number>>();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());

  return {
    add(channelId: string, userId: string): void {
      let channel = typists.get(channelId);
      if (!channel) {
        channel = new Map();
        typists.set(channelId, channel);
      }
      channel.set(userId, now() + TYPING_TTL_MS);
      notify();
    },
    remove(channelId: string, userId: string): void {
      if (typists.get(channelId)?.delete(userId)) notify();
    },
    active(channelId: string): string[] {
      const channel = typists.get(channelId);
      if (!channel) return [];
      const time = now();
      for (const [userId, expiresAt] of channel) {
        if (expiresAt <= time) channel.delete(userId);
      }
      return [...channel.keys()];
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type TypingTracker = ReturnType<typeof createTypingTracker>;

/** Instância do app, alimentada pelos eventos `typing` e `message:created`. */
export const typingTracker = createTypingTracker();

export function typingText(names: string[]): string | null {
  if (names.length === 0) return null;
  if (names.length === 1) return `${names[0]} está digitando…`;
  if (names.length === 2) return `${names[0]} e ${names[1]} estão digitando…`;
  return 'Várias pessoas estão digitando…';
}

/** O cliente avisa que está digitando no máximo a cada `TYPING_THROTTLE_MS`. */
export function shouldEmitTyping(lastSentAt: number | null, now: number): boolean {
  return lastSentAt === null || now - lastSentAt >= TYPING_THROTTLE_MS;
}
