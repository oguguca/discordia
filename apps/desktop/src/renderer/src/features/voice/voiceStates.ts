import type { VoiceChannelState } from '@discordia/shared';

/**
 * Aplica um `voice:participants` (a lista inteira de um canal) no cache do servidor. Lista
 * vazia tira o canal; cache ainda não carregado fica como está.
 */
export function applyVoiceParticipants(
  list: VoiceChannelState[] | undefined,
  p: { channelId: string; userIds: string[] },
): VoiceChannelState[] | undefined {
  if (!list) return list;
  const index = list.findIndex((s) => s.channelId === p.channelId);
  if (p.userIds.length === 0) {
    return index === -1 ? list : list.filter((s) => s.channelId !== p.channelId);
  }
  const next: VoiceChannelState = { channelId: p.channelId, userIds: [...p.userIds] };
  return index === -1 ? [...list, next] : list.map((s, i) => (i === index ? next : s));
}

/** Quem está no canal de voz (vazio se ninguém ou se o cache não carregou). */
export function voiceUsersOf(list: VoiceChannelState[] | undefined, channelId: string): string[] {
  return list?.find((s) => s.channelId === channelId)?.userIds ?? [];
}
