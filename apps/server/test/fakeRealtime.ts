import type { Realtime } from '../src/realtime';

/** Realtime em memória para os testes HTTP: registra o que seria emitido. */
export function createFakeRealtime() {
  const emitted: { serverId: string; event: string; payload: unknown }[] = [];
  const joined: [userId: string, serverId: string][] = [];
  const closed: string[] = [];
  const online = new Set<string>();

  const realtime: Realtime & {
    emitted: typeof emitted;
    joined: typeof joined;
    closed: typeof closed;
    online: typeof online;
  } = {
    emitted,
    joined,
    closed,
    online,
    emitToServer(serverId, event, ...args) {
      emitted.push({ serverId, event, payload: args[0] });
    },
    joinServer(userId, serverId) {
      joined.push([userId, serverId]);
    },
    closeServer(serverId) {
      closed.push(serverId);
    },
    isOnline(userId) {
      return online.has(userId);
    },
  };
  return realtime;
}

/** Esvazia os registros entre um teste e outro. */
export function resetFakeRealtime(realtime: ReturnType<typeof createFakeRealtime>) {
  realtime.emitted.length = 0;
  realtime.joined.length = 0;
  realtime.closed.length = 0;
  realtime.online.clear();
}
