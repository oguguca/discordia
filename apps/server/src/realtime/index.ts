import type { Server as HttpServer } from 'node:http';
import type { ClientToServerEvents, ServerToClientEvents } from '@discordia/shared';
import { Server } from 'socket.io';
import { z } from 'zod';
import type { Env } from '../env';
import type { PrismaClient } from '../lib/prisma';
import { verifyAccessToken } from '../modules/auth/tokens';
import { createPresence } from './presence';

export interface Realtime {
  emitToServer<E extends keyof ServerToClientEvents>(
    serverId: string,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void;
  /** Põe os sockets abertos do usuário na sala do servidor (criou ou entrou agora). */
  joinServer(userId: string, serverId: string): void;
  /** Tira todos da sala (servidor apagado). */
  closeServer(serverId: string): void;
  isOnline(userId: string): boolean;
}

interface SocketData {
  userId: string;
  /** Servidores do usuário no momento do handshake. */
  serverIds: string[];
}

const SERVER_ROOM_PREFIX = 'server:';
const serverRoom = (serverId: string) => `${SERVER_ROOM_PREFIX}${serverId}`;
const userRoom = (userId: string) => `user:${userId}`;

/** O payload vem do cliente: não confia no tipo declarado no contrato. */
const typingPayload = z.object({ channelId: z.string().min(1) });

export function attachRealtime(
  httpServer: HttpServer,
  { prisma, env }: { prisma: PrismaClient; env: Env },
): Realtime & { close(): Promise<void> } {
  const io = new Server<ClientToServerEvents, ServerToClientEvents, never, SocketData>(httpServer, {
    cors: { origin: env.CORS_ORIGINS },
  });
  const presence = createPresence();

  /** Repassa aos outros membros; canal de voz, alheio ou inexistente é ignorado em silêncio. */
  async function relayTyping(userId: string, payload: unknown) {
    const parsed = typingPayload.safeParse(payload);
    if (!parsed.success) return;
    const { channelId } = parsed.data;
    try {
      const channel = await prisma.channel.findFirst({
        where: { id: channelId, type: 'TEXT', server: { members: { some: { userId } } } },
        select: { serverId: true },
      });
      if (!channel) return;
      // Exclui todas as conexões de quem digita (outras janelas dele também).
      io.to(serverRoom(channel.serverId))
        .except(userRoom(userId))
        .emit('typing', { channelId, userId });
    } catch (err) {
      console.error(err);
    }
  }

  // A busca no banco fica no middleware: quando o cliente recebe o `connect`, o socket já
  // está em todas as salas.
  io.use(async (socket, next) => {
    const token: unknown = socket.handshake.auth.token;
    let userId: string;
    try {
      if (typeof token !== 'string') throw new Error('missing token');
      userId = verifyAccessToken(token, env.JWT_SECRET).userId;
    } catch {
      next(new Error('UNAUTHORIZED'));
      return;
    }
    try {
      const memberships = await prisma.member.findMany({
        where: { userId },
        select: { serverId: true },
      });
      socket.data.userId = userId;
      socket.data.serverIds = memberships.map((m) => m.serverId);
      next();
    } catch (err) {
      // A mensagem do erro chega ao cliente: não repassa detalhes do banco.
      console.error(err);
      next(new Error('INTERNAL'));
    }
  });

  io.on('connection', (socket) => {
    const { userId, serverIds } = socket.data;
    const rooms = serverIds.map(serverRoom);
    void socket.join([userRoom(userId), ...rooms]);
    if (presence.connect(userId) && rooms.length > 0) {
      io.to(rooms).emit('presence:update', { userId, online: true });
    }

    socket.on('typing:start', (payload: unknown) => {
      void relayTyping(userId, payload);
    });

    // Em `disconnecting` o socket ainda está nas salas, inclusive nas que entrou depois.
    socket.on('disconnecting', () => {
      const current = [...socket.rooms].filter((room) => room.startsWith(SERVER_ROOM_PREFIX));
      if (presence.disconnect(userId) && current.length > 0) {
        socket.to(current).emit('presence:update', { userId, online: false });
      }
    });
  });

  return {
    emitToServer(serverId, event, ...args) {
      io.to(serverRoom(serverId)).emit(event, ...args);
    },
    joinServer(userId, serverId) {
      io.in(userRoom(userId)).socketsJoin(serverRoom(serverId));
    },
    closeServer(serverId) {
      io.in(serverRoom(serverId)).socketsLeave(serverRoom(serverId));
    },
    isOnline(userId) {
      return presence.isOnline(userId);
    },
    /** Desconecta todos e fecha também o servidor HTTP. */
    async close() {
      await io.close();
    },
  };
}
