/** Quantas sessões encerradas lembrar para ignorar `participant_joined` atrasado. */
const ENDED_SESSIONS_LIMIT = 1000;

/**
 * Quem está em cada canal de voz, em memória. Guarda o sid (sessão do LiveKit) atual de cada
 * pessoa: os webhooks podem chegar fora de ordem quando a mesma conta reconecta.
 * Os métodos que mudam o estado devolvem true quando a lista de pessoas do canal mudou.
 */
export function createVoiceState() {
  /** canal → (usuário → sid atual), na ordem de entrada. */
  const channels = new Map<string, Map<string, string>>();
  /** Sids já encerrados, do mais antigo para o mais novo. */
  const ended = new Set<string>();

  function markEnded(sid: string) {
    ended.delete(sid);
    ended.add(sid);
    if (ended.size > ENDED_SESSIONS_LIMIT) {
      const oldest = ended.values().next().value;
      if (oldest !== undefined) ended.delete(oldest);
    }
  }

  function userIds(channelId: string): string[] {
    return [...(channels.get(channelId)?.keys() ?? [])];
  }

  function sameList(a: string[], b: string[]): boolean {
    return a.length === b.length && a.every((id, i) => id === b[i]);
  }

  return {
    /** Um sid novo da mesma pessoa troca o sid (reconexão). Sessão já encerrada é ignorada. */
    join(channelId: string, userId: string, sid: string): boolean {
      if (ended.has(sid)) return false;
      let users = channels.get(channelId);
      if (!users) {
        users = new Map();
        channels.set(channelId, users);
      }
      const isNew = !users.has(userId);
      users.set(userId, sid);
      return isNew;
    },

    /** Só remove se o sid é o atual: o de uma sessão substituída não tira ninguém. */
    leave(channelId: string, userId: string, sid: string): boolean {
      markEnded(sid);
      const users = channels.get(channelId);
      if (users?.get(userId) !== sid) return false;
      users.delete(userId);
      if (users.size === 0) channels.delete(channelId);
      return true;
    },

    /** A sala acabou: todas as sessões dela terminaram. */
    clear(channelId: string): boolean {
      const users = channels.get(channelId);
      if (!users) return false;
      for (const sid of users.values()) markEnded(sid);
      channels.delete(channelId);
      return true;
    },

    /** Troca a lista pela do LiveKit. Quem continua mantém a posição; quem chegou vai ao fim. */
    replace(channelId: string, participants: { identity: string; sid: string }[]): boolean {
      const before = userIds(channelId);
      const current = new Map<string, string>();
      for (const p of participants) {
        if (!ended.has(p.sid)) current.set(p.identity, p.sid);
      }
      const next = new Map<string, string>();
      for (const userId of before) {
        const sid = current.get(userId);
        if (sid !== undefined) next.set(userId, sid);
      }
      for (const [userId, sid] of current) next.set(userId, sid);

      if (next.size === 0) channels.delete(channelId);
      else channels.set(channelId, next);
      return !sameList(before, [...next.keys()]);
    },

    /** Na ordem de entrada. */
    userIds,

    /** Canais com alguém dentro. */
    channelIds(): string[] {
      return [...channels.keys()];
    },
  };
}

export type VoiceState = ReturnType<typeof createVoiceState>;
