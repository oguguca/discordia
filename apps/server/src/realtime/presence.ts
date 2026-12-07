/** Conta as conexões abertas de cada usuário (um usuário pode ter várias janelas). */
export function createPresence() {
  const connections = new Map<string, number>();

  return {
    /** Devolve true se o usuário ficou online agora (primeira conexão). */
    connect(userId: string): boolean {
      const count = (connections.get(userId) ?? 0) + 1;
      connections.set(userId, count);
      return count === 1;
    },

    /** Devolve true se o usuário ficou offline agora (fechou a última conexão). */
    disconnect(userId: string): boolean {
      const count = connections.get(userId) ?? 0;
      if (count > 1) {
        connections.set(userId, count - 1);
        return false;
      }
      connections.delete(userId);
      return count === 1;
    },

    isOnline(userId: string): boolean {
      return connections.has(userId);
    },
  };
}
