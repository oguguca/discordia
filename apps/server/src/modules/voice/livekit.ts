import { voiceRoomName } from '@discordia/shared';
import { AccessToken, RoomServiceClient, ServerError, TrackSource } from 'livekit-server-sdk';
import type { Env } from '../../env';

/** O que a API usa da API de salas do LiveKit (nos testes, um fake em memória). */
export interface LiveKitRooms {
  listRooms(): Promise<string[]>;
  listParticipants(room: string): Promise<{ identity: string; sid: string }[]>;
  deleteRoom(room: string): Promise<void>;
}

/** A API de salas do LiveKit é HTTP: ws→http e wss→https. */
function toHttpUrl(url: string): string {
  return url.replace(/^ws/, 'http');
}

/** RoomServiceClient com a URL de LIVEKIT_URL trocando ws→http (wss→https). */
export function createLiveKitRooms(env: Env): LiveKitRooms {
  const client = new RoomServiceClient(
    toHttpUrl(env.LIVEKIT_URL),
    env.LIVEKIT_API_KEY,
    env.LIVEKIT_API_SECRET,
  );
  return {
    async listRooms() {
      const rooms = await client.listRooms();
      return rooms.map((room) => room.name);
    },
    async listParticipants(room) {
      const participants = await client.listParticipants(room);
      return participants.map(({ identity, sid }) => ({ identity, sid }));
    },
    async deleteRoom(room) {
      try {
        await client.deleteRoom(room);
      } catch (err) {
        // Sala que não existe (canal sem ninguém) já está encerrada.
        if (err instanceof ServerError && err.status === 404) return;
        throw err;
      }
    },
  };
}

/** Microfone, câmera e tela (com o áudio dela). */
const PUBLISH_SOURCES = [
  TrackSource.MICROPHONE,
  TrackSource.CAMERA,
  TrackSource.SCREEN_SHARE,
  TrackSource.SCREEN_SHARE_AUDIO,
];

/**
 * Token para entrar na sala do canal: publica as fontes acima, assina as faixas dos outros e
 * pode mudar os próprios atributos (o `deafened`).
 */
export function createVoiceToken(
  env: Env,
  p: { userId: string; displayName: string; channelId: string },
): Promise<string> {
  const token = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, {
    identity: p.userId,
    name: p.displayName,
  });
  token.addGrant({
    roomJoin: true,
    room: voiceRoomName(p.channelId),
    canPublish: true,
    canSubscribe: true,
    canUpdateOwnMetadata: true,
    canPublishSources: PUBLISH_SOURCES,
  });
  return token.toJwt();
}
