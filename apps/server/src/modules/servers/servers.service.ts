import type {
  ChannelView,
  CreateServerInput,
  MemberView,
  ServerDetail,
  ServerSummary,
  UpdateServerInput,
} from '@discordia/shared';
import type { Env } from '../../env';
import type { Channel, Member, Prisma, Server, User } from '../../generated/prisma/client';
import { HttpError } from '../../http/errors';
import type { PrismaClient } from '../../lib/prisma';
import type { Realtime } from '../../realtime';
import { toPublicUser } from '../users/publicUser';
import type { VoiceService } from '../voice/voice.service';
import { requireMember, requireOwner } from './access';

/** Texto antes de voz; dentro do tipo, pela posição e depois pela criação. */
export const CHANNEL_ORDER = [
  { type: 'asc' },
  { position: 'asc' },
  { createdAt: 'asc' },
] satisfies Prisma.ChannelOrderByWithRelationInput[];

export function toServerSummary(server: Server): ServerSummary {
  return { id: server.id, name: server.name, ownerId: server.ownerId };
}

export function toChannelView(channel: Channel): ChannelView {
  return {
    id: channel.id,
    serverId: channel.serverId,
    name: channel.name,
    type: channel.type,
    position: channel.position,
  };
}

export function toMemberView(
  member: Member & { user: User },
  env: Pick<Env, 'PUBLIC_URL'>,
  realtime: Pick<Realtime, 'isOnline'>,
): MemberView {
  return {
    user: toPublicUser(member.user, env),
    role: member.role,
    joinedAt: member.joinedAt.toISOString(),
    online: realtime.isOnline(member.userId),
  };
}

function toServerDetail(server: Server & { channels: Channel[] }): ServerDetail {
  return { ...toServerSummary(server), channels: server.channels.map(toChannelView) };
}

/** Servidor com os canais, sem checar acesso (quem chama já checou). */
export async function findServerDetail(
  prisma: PrismaClient,
  serverId: string,
): Promise<ServerDetail> {
  const server = await prisma.server.findUnique({
    where: { id: serverId },
    include: { channels: { orderBy: CHANNEL_ORDER } },
  });
  if (!server) throw new HttpError(404, 'NOT_FOUND', 'Servidor não encontrado');
  return toServerDetail(server);
}

export function createServersService(
  prisma: PrismaClient,
  env: Env,
  realtime: Realtime,
  voice: Pick<VoiceService, 'closeChannel'>,
) {
  return {
    async list(userId: string): Promise<ServerSummary[]> {
      const memberships = await prisma.member.findMany({
        where: { userId },
        orderBy: { joinedAt: 'asc' },
        include: { server: true },
      });
      return memberships.map((m) => toServerSummary(m.server));
    },

    async create(userId: string, input: CreateServerInput): Promise<ServerDetail> {
      const server = await prisma.server.create({
        data: {
          name: input.name,
          ownerId: userId,
          members: { create: { userId, role: 'OWNER' } },
          channels: {
            create: [
              { name: 'geral', type: 'TEXT' },
              { name: 'Geral', type: 'VOICE' },
            ],
          },
        },
        include: { channels: { orderBy: CHANNEL_ORDER } },
      });
      realtime.joinServer(userId, server.id);
      return toServerDetail(server);
    },

    async get(userId: string, serverId: string): Promise<ServerDetail> {
      await requireMember(prisma, serverId, userId);
      return findServerDetail(prisma, serverId);
    },

    async rename(
      userId: string,
      serverId: string,
      input: UpdateServerInput,
    ): Promise<ServerSummary> {
      await requireOwner(prisma, serverId, userId);
      const server = await prisma.server.update({
        where: { id: serverId },
        data: { name: input.name },
      });
      const summary = toServerSummary(server);
      realtime.emitToServer(serverId, 'server:updated', { server: summary });
      return summary;
    },

    async remove(userId: string, serverId: string): Promise<void> {
      await requireOwner(prisma, serverId, userId);
      // Lidos antes: o delete leva os canais junto.
      const voiceChannels = await prisma.channel.findMany({
        where: { serverId, type: 'VOICE' },
        select: { id: true },
      });
      await prisma.server.delete({ where: { id: serverId } });
      realtime.emitToServer(serverId, 'server:deleted', { serverId });
      await Promise.all(voiceChannels.map(({ id }) => voice.closeChannel(id, serverId)));
      realtime.closeServer(serverId);
    },

    async members(userId: string, serverId: string): Promise<MemberView[]> {
      await requireMember(prisma, serverId, userId);
      const members = await prisma.member.findMany({
        where: { serverId },
        orderBy: { joinedAt: 'asc' },
        include: { user: true },
      });
      return members.map((m) => toMemberView(m, env, realtime));
    },
  };
}

export type ServersService = ReturnType<typeof createServersService>;
