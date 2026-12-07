import {
  channelIdFromRoom,
  voiceRoomName,
  type VoiceChannelState,
  type VoiceConfig,
  type VoiceTokenResponse,
} from '@discordia/shared';
import { WebhookReceiver } from 'livekit-server-sdk';
import type { Env } from '../../env';
import { HttpError } from '../../http/errors';
import type { PrismaClient } from '../../lib/prisma';
import type { Realtime } from '../../realtime';
import { requireChannelMember } from '../channels/channels.service';
import { requireMember } from '../servers/access';
import { CHANNEL_ORDER } from '../servers/servers.service';
import { createVoiceToken, type LiveKitRooms } from './livekit';
import { createVoiceState } from './voiceState';

export interface VoiceServiceDeps {
  prisma: PrismaClient;
  env: Env;
  realtime: Realtime;
  livekit: LiveKitRooms;
}

/** Os eventos de webhook que mudam quem está nos canais. */
const PARTICIPANT_EVENTS = new Set(['participant_joined', 'participant_left', 'room_finished']);

export function createVoiceService({ prisma, env, realtime, livekit }: VoiceServiceDeps) {
  const state = createVoiceState();
  const webhooks = new WebhookReceiver(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET);
  /**
   * Versão do estado de cada canal, que sobe a cada mudança (webhook, sala encerrada, sync).
   * O sync não mexe num canal que mudou enquanto ele buscava os dados: a foto dele está velha.
   */
  const versions = new Map<string, number>();

  function touch(channelId: string) {
    versions.set(channelId, (versions.get(channelId) ?? 0) + 1);
  }

  function emitParticipants(serverId: string, channelId: string) {
    realtime.emitToServer(serverId, 'voice:participants', {
      serverId,
      channelId,
      userIds: state.userIds(channelId),
    });
  }

  /** Canais de voz que existem, entre os ids dados (salas de outros canais são ignoradas). */
  async function findVoiceChannels(ids: string[]) {
    return prisma.channel.findMany({
      where: { id: { in: ids }, type: 'VOICE' },
      select: { id: true, serverId: true },
    });
  }

  return {
    /** Público: o app precisa da URL antes do login (CSP da janela). */
    config(): VoiceConfig {
      return { url: env.LIVEKIT_URL };
    },

    /** Só membros, e só para canais de voz. */
    async token(userId: string, channelId: string): Promise<VoiceTokenResponse> {
      const channel = await requireChannelMember(prisma, channelId, userId);
      if (channel.type !== 'VOICE') {
        throw new HttpError(400, 'VALIDATION', 'Canal não é de voz');
      }
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) throw new HttpError(401, 'UNAUTHORIZED', 'Não autenticado');
      const token = await createVoiceToken(env, {
        userId,
        displayName: user.displayName,
        channelId,
      });
      return { token, url: env.LIVEKIT_URL };
    },

    /** Webhook assinado do LiveKit. Sala que não é de um canal de voz é ignorada. */
    async handleWebhook(body: string, authorization: string | undefined): Promise<void> {
      const event = await webhooks.receive(body, authorization).catch(() => {
        throw new HttpError(401, 'UNAUTHORIZED', 'Webhook inválido');
      });
      if (!PARTICIPANT_EVENTS.has(event.event)) return;
      const channelId = channelIdFromRoom(event.room?.name ?? '');
      if (!channelId) return;
      const [channel] = await findVoiceChannels([channelId]);
      if (!channel) return;

      const participant = event.participant;
      touch(channelId);
      let changed = false;
      if (event.event === 'room_finished') {
        changed = state.clear(channelId);
      } else if (participant) {
        changed =
          event.event === 'participant_joined'
            ? state.join(channelId, participant.identity, participant.sid)
            : state.leave(channelId, participant.identity, participant.sid);
      }
      if (changed) emitParticipants(channel.serverId, channelId);
    },

    /** Só os canais com alguém, na ordem dos canais. */
    async listForServer(serverId: string, userId: string): Promise<VoiceChannelState[]> {
      await requireMember(prisma, serverId, userId);
      const channels = await prisma.channel.findMany({
        where: { serverId, type: 'VOICE' },
        orderBy: CHANNEL_ORDER,
        select: { id: true },
      });
      return channels
        .map(({ id }) => ({ channelId: id, userIds: state.userIds(id) }))
        .filter((s) => s.userIds.length > 0);
    },

    /**
     * Troca as listas pelas do LiveKit (webhook perdido, LiveKit reiniciado). Nunca lança: se o
     * LiveKit ou o banco falhar, registra no log e o estado fica como está.
     */
    async sync(): Promise<void> {
      // Foto do começo: um canal que mudar durante as buscas fica para o próximo sync.
      const known = state.channelIds();
      const startVersions = new Map(versions);
      const unchanged = (id: string) => versions.get(id) === startVersions.get(id);
      try {
        const roomChannelIds = (await livekit.listRooms())
          .map(channelIdFromRoom)
          .filter((id): id is string => id !== null);
        const channels = await findVoiceChannels([...roomChannelIds, ...known]);
        const live = channels.filter((c) => roomChannelIds.includes(c.id));
        // Busca tudo antes de mexer no estado: uma falha no meio não deixa nada pela metade.
        const lists = await Promise.all(
          live.map(async (c) => ({
            ...c,
            participants: await livekit.listParticipants(voiceRoomName(c.id)),
          })),
        );

        for (const { id, serverId, participants } of lists) {
          if (!unchanged(id)) continue;
          touch(id);
          if (state.replace(id, participants)) emitParticipants(serverId, id);
        }
        const liveIds = new Set(live.map((c) => c.id));
        const serverOf = new Map(channels.map((c) => [c.id, c.serverId]));
        for (const id of known) {
          if (liveIds.has(id) || !unchanged(id)) continue;
          touch(id);
          const serverId = serverOf.get(id);
          // Canal que não existe mais: só esquece (quem apagou já avisou o servidor).
          if (state.clear(id) && serverId) emitParticipants(serverId, id);
        }
      } catch (err) {
        console.error('Falha ao sincronizar a voz com o LiveKit:', err);
      }
    },

    /** Encerra a sala do canal (apagado) e esvazia a lista. Erro do LiveKit só vai para o log. */
    async closeChannel(channelId: string, serverId: string): Promise<void> {
      // Antes do await: um sync em andamento não devolve a lista da sala que está sendo encerrada.
      touch(channelId);
      try {
        await livekit.deleteRoom(voiceRoomName(channelId));
      } catch (err) {
        console.error(`Falha ao encerrar a sala de voz ${channelId} no LiveKit:`, err);
      }
      if (state.clear(channelId)) emitParticipants(serverId, channelId);
    },
  };
}

export type VoiceService = ReturnType<typeof createVoiceService>;
