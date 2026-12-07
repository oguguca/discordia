import type { ChannelView, CreateChannelInput, UpdateChannelInput } from '@discordia/shared';
import type { Channel } from '../../generated/prisma/client';
import { HttpError } from '../../http/errors';
import type { PrismaClient } from '../../lib/prisma';
import type { Realtime } from '../../realtime';
import { requireOwner } from '../servers/access';
import { toChannelView } from '../servers/servers.service';
import type { VoiceService } from '../voice/voice.service';

/** Canal de um servidor do qual o usuário é membro; senão 404 (não revela que existe). */
export async function requireChannelMember(
  prisma: PrismaClient,
  channelId: string,
  userId: string,
): Promise<Channel> {
  const channel = await prisma.channel.findFirst({
    where: { id: channelId, server: { members: { some: { userId } } } },
  });
  if (!channel) throw new HttpError(404, 'NOT_FOUND', 'Canal não encontrado');
  return channel;
}

export function createChannelsService(
  prisma: PrismaClient,
  realtime: Realtime,
  voice: Pick<VoiceService, 'closeChannel'>,
) {
  /** Membro que não é dono recebe 403; quem não é membro já parou no 404. */
  async function requireOwnedChannel(userId: string, channelId: string): Promise<Channel> {
    const channel = await requireChannelMember(prisma, channelId, userId);
    await requireOwner(prisma, channel.serverId, userId);
    return channel;
  }

  return {
    async create(
      userId: string,
      serverId: string,
      input: CreateChannelInput,
    ): Promise<ChannelView> {
      await requireOwner(prisma, serverId, userId);
      const { _max } = await prisma.channel.aggregate({
        where: { serverId, type: input.type },
        _max: { position: true },
      });
      const channel = await prisma.channel.create({
        data: {
          serverId,
          name: input.name,
          type: input.type,
          position: (_max.position ?? -1) + 1,
        },
      });
      const view = toChannelView(channel);
      realtime.emitToServer(serverId, 'channel:created', { channel: view });
      return view;
    },

    async rename(
      userId: string,
      channelId: string,
      input: UpdateChannelInput,
    ): Promise<ChannelView> {
      await requireOwnedChannel(userId, channelId);
      const channel = await prisma.channel.update({
        where: { id: channelId },
        data: { name: input.name },
      });
      const view = toChannelView(channel);
      realtime.emitToServer(channel.serverId, 'channel:updated', { channel: view });
      return view;
    },

    async remove(userId: string, channelId: string): Promise<void> {
      const { serverId, type } = await requireOwnedChannel(userId, channelId);
      await prisma.channel.delete({ where: { id: channelId } });
      realtime.emitToServer(serverId, 'channel:deleted', { serverId, channelId });
      // Depois do delete: os webhooks da sala encerrada já encontram o canal apagado.
      if (type === 'VOICE') await voice.closeChannel(channelId, serverId);
    },
  };
}

export type ChannelsService = ReturnType<typeof createChannelsService>;
