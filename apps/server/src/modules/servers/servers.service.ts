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
import { isPrismaError } from '../../lib/prismaErrors';
import { createUploads } from '../../lib/uploads';
import type { Realtime } from '../../realtime';
import { toPublicUser, uploadUrl } from '../users/publicUser';
import type { VoiceService } from '../voice/voice.service';
import { requireMember, requireOwner } from './access';

/** Texto antes de voz; dentro do tipo, pela posição e depois pela criação. */
export const CHANNEL_ORDER = [
  { type: 'asc' },
  { position: 'asc' },
  { createdAt: 'asc' },
] satisfies Prisma.ChannelOrderByWithRelationInput[];

/** Membro com o usuário e os cargos, do mais alto para o mais baixo. */
export const MEMBER_INCLUDE = {
  user: true,
  roles: {
    select: { roleId: true },
    orderBy: [{ role: { position: 'desc' } }, { role: { createdAt: 'asc' } }],
  },
} satisfies Prisma.MemberInclude;

export function toServerSummary(server: Server, env: Pick<Env, 'PUBLIC_URL'>): ServerSummary {
  return {
    id: server.id,
    name: server.name,
    ownerId: server.ownerId,
    iconUrl: uploadUrl(env, server.iconPath),
  };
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
  member: Member & { user: User; roles: { roleId: string }[] },
  env: Pick<Env, 'PUBLIC_URL'>,
  realtime: Pick<Realtime, 'isOnline'>,
): MemberView {
  return {
    user: toPublicUser(member.user, env),
    role: member.role,
    joinedAt: member.joinedAt.toISOString(),
    online: realtime.isOnline(member.userId),
    roleIds: member.roles.map((r) => r.roleId),
  };
}

function toServerDetail(
  server: Server & { channels: Channel[] },
  env: Pick<Env, 'PUBLIC_URL'>,
): ServerDetail {
  return { ...toServerSummary(server, env), channels: server.channels.map(toChannelView) };
}

/** Servidor com os canais, sem checar acesso (quem chama já checou). */
export async function findServerDetail(
  prisma: PrismaClient,
  env: Pick<Env, 'PUBLIC_URL'>,
  serverId: string,
): Promise<ServerDetail> {
  const server = await prisma.server.findUnique({
    where: { id: serverId },
    include: { channels: { orderBy: CHANNEL_ORDER } },
  });
  if (!server) throw new HttpError(404, 'NOT_FOUND', 'Servidor não encontrado');
  return toServerDetail(server, env);
}

export function createServersService(
  prisma: PrismaClient,
  env: Env,
  realtime: Realtime,
  voice: Pick<VoiceService, 'closeChannel'>,
) {
  const uploads = createUploads(env.UPLOADS_DIR);

  /** Grava `next` como ícone (o arquivo que sai é apagado) e avisa os membros. */
  async function swapIcon(serverId: string, next: string | null): Promise<ServerSummary> {
    const notFound = () => new HttpError(404, 'NOT_FOUND', 'Servidor não encontrado');
    const swapped = await uploads.swap(
      next,
      async () => (await prisma.server.findUnique({ where: { id: serverId } }))?.iconPath,
      async (expected, iconPath) => {
        const { count } = await prisma.server.updateMany({
          where: { id: serverId, iconPath: expected },
          data: { iconPath },
        });
        return count === 1;
      },
    );
    if (!swapped) throw notFound();
    const server = await prisma.server.findUnique({ where: { id: serverId } });
    if (!server) throw notFound();
    const summary = toServerSummary(server, env);
    realtime.emitToServer(serverId, 'server:updated', { server: summary });
    return summary;
  }

  return {
    async list(userId: string): Promise<ServerSummary[]> {
      const memberships = await prisma.member.findMany({
        where: { userId },
        orderBy: { joinedAt: 'asc' },
        include: { server: true },
      });
      return memberships.map((m) => toServerSummary(m.server, env));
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
      return toServerDetail(server, env);
    },

    async get(userId: string, serverId: string): Promise<ServerDetail> {
      await requireMember(prisma, serverId, userId);
      return findServerDetail(prisma, env, serverId);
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
      const summary = toServerSummary(server, env);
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
      // O delete devolve o ícone que estava gravado nele: um envio que chegue depois não acha o
      // servidor e apaga o próprio arquivo.
      const server = await prisma.server.delete({ where: { id: serverId } }).catch((e: unknown) => {
        // apagado por outro pedido depois da checagem de acesso
        if (isPrismaError(e, 'P2025')) {
          throw new HttpError(404, 'NOT_FOUND', 'Servidor não encontrado');
        }
        throw e;
      });
      realtime.emitToServer(serverId, 'server:deleted', { serverId });
      await Promise.all(voiceChannels.map(({ id }) => voice.closeChannel(id, serverId)));
      realtime.closeServer(serverId);
      await uploads.discard(server.iconPath);
    },

    async setIcon(
      userId: string,
      serverId: string,
      bytes: Uint8Array | undefined,
    ): Promise<ServerSummary> {
      await requireOwner(prisma, serverId, userId);
      const path = await uploads.save('icons', serverId, bytes);
      return swapIcon(serverId, path);
    },

    async removeIcon(userId: string, serverId: string): Promise<ServerSummary> {
      await requireOwner(prisma, serverId, userId);
      return swapIcon(serverId, null);
    },

    async members(userId: string, serverId: string): Promise<MemberView[]> {
      await requireMember(prisma, serverId, userId);
      const members = await prisma.member.findMany({
        where: { serverId },
        orderBy: { joinedAt: 'asc' },
        include: MEMBER_INCLUDE,
      });
      return members.map((m) => toMemberView(m, env, realtime));
    },
  };
}

export type ServersService = ReturnType<typeof createServersService>;
