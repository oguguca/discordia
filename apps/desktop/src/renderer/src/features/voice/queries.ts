import type { VoiceChannelState } from '@discordia/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryClient';

/** Quem está em cada canal de voz do servidor; o `voice:participants` mantém em dia. */
export function useVoiceStates(serverId: string) {
  return useQuery({
    queryKey: qk.voice(serverId),
    queryFn: () => api.request<VoiceChannelState[]>(`/servers/${serverId}/voice`),
  });
}
