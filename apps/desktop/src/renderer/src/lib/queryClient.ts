import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } },
});

/** Chaves do cache. O socket atualiza estas queries a partir dos eventos. */
export const qk = {
  servers: ['servers'] as const,
  server: (id: string) => ['server', id] as const,
  members: (serverId: string) => ['members', serverId] as const,
  messages: (channelId: string) => ['messages', channelId] as const,
  voice: (serverId: string) => ['voice', serverId] as const,
  roles: (serverId: string) => ['roles', serverId] as const,
};
