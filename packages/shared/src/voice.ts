import { z } from 'zod';

/** Prefixo das salas LiveKit: uma sala por canal de voz. */
export const VOICE_ROOM_PREFIX = 'channel:';

export function voiceRoomName(channelId: string): string {
  return `${VOICE_ROOM_PREFIX}${channelId}`;
}

/** null se a sala não começa com o prefixo ou o id está vazio. */
export function channelIdFromRoom(room: string): string | null {
  if (!room.startsWith(VOICE_ROOM_PREFIX)) return null;
  const id = room.slice(VOICE_ROOM_PREFIX.length);
  return id === '' ? null : id;
}

export const voiceTokenResponse = z.object({ token: z.string(), url: z.string() });
export const voiceConfig = z.object({ url: z.string() });
export const voiceChannelState = z.object({
  channelId: z.string(),
  userIds: z.array(z.string()),
});

export type VoiceTokenResponse = z.infer<typeof voiceTokenResponse>;
export type VoiceConfig = z.infer<typeof voiceConfig>;
export type VoiceChannelState = z.infer<typeof voiceChannelState>;

/** Atalho global padrão para silenciar o microfone. */
export const DEFAULT_MUTE_SHORTCUT = 'CommandOrControl+Shift+M';
/** Atributo do participante LiveKit que indica áudio ensurdecido. */
export const DEAFENED_ATTRIBUTE = 'deafened';
/** Intervalo de ressincronização dos participantes de voz. */
export const VOICE_RESYNC_MS = 60_000;
