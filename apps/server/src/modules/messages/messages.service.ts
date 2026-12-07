import type {
  CreateMessageInput,
  MessagePage,
  MessagesQuery,
  MessageView,
  UpdateMessageInput,
} from '@discordia/shared';
import type { Channel, Message, Prisma } from '../../generated/prisma/client';
import { HttpError } from '../../http/errors';
import type { PrismaClient } from '../../lib/prisma';
import type { Realtime } from '../../realtime';
import { requireChannelMember } from '../channels/channels.service';
import { canEditMessage } from '../servers/permissions';

export function toMessageView(message: Message): MessageView {
  return {
    id: message.id,
    channelId: message.channelId,
    authorId: message.authorId,
    content: message.content,
    createdAt: message.createdAt.toISOString(),
    editedAt: message.editedAt?.toISOString() ?? null,
  };
}

function requireTextChannel(channel: Channel): void {
  if (channel.type !== 'TEXT') {
    throw new HttpError(400, 'VALIDATION', 'Canal de voz não tem mensagens');
  }
}

export function createMessagesService(prisma: PrismaClient, realtime: Realtime) {
  async function requireTextChannelMember(userId: string, channelId: string): Promise<Channel> {
    const channel = await requireChannelMember(prisma, channelId, userId);
    requireTextChannel(channel);
    return channel;
  }

  /** Quem não é membro recebe 404; membro que não é o autor recebe 403. */
  async function requireAuthoredMessage(userId: string, messageId: string) {
    const message = await prisma.message.findFirst({
      where: { id: messageId, channel: { server: { members: { some: { userId } } } } },
      include: { channel: { select: { serverId: true } } },
    });
    if (!message) throw new HttpError(404, 'NOT_FOUND', 'Mensagem não encontrada');
    if (!canEditMessage(userId, message.authorId)) {
      throw new HttpError(403, 'FORBIDDEN', 'Só quem enviou a mensagem pode fazer isso');
    }
    return message;
  }

  return {
    /** Da mais nova para a mais antiga. `before` é o id da última mensagem já carregada. */
    async list(userId: string, channelId: string, query: MessagesQuery): Promise<MessagePage> {
      await requireTextChannelMember(userId, channelId);
      let olderThanCursor: Prisma.MessageWhereInput = {};
      if (query.before) {
        const cursor = await prisma.message.findUnique({ where: { id: query.before } });
        if (!cursor || cursor.channelId !== channelId) {
          throw new HttpError(400, 'VALIDATION', 'Cursor de paginação inválido');
        }
        // Desempata pelo id: mensagens com o mesmo createdAt não se repetem nem somem.
        olderThanCursor = {
          OR: [
            { createdAt: { lt: cursor.createdAt } },
            { createdAt: cursor.createdAt, id: { lt: cursor.id } },
          ],
        };
      }
      const rows = await prisma.message.findMany({
        where: { channelId, ...olderThanCursor },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
      });
      return {
        messages: rows.slice(0, query.limit).map(toMessageView),
        hasMore: rows.length > query.limit,
      };
    },

    async create(
      userId: string,
      channelId: string,
      input: CreateMessageInput,
    ): Promise<MessageView> {
      const channel = await requireTextChannelMember(userId, channelId);
      const message = await prisma.message.create({
        data: { channelId, authorId: userId, content: input.content },
      });
      const view = toMessageView(message);
      realtime.emitToServer(channel.serverId, 'message:created', { message: view });
      return view;
    },

    async update(
      userId: string,
      messageId: string,
      input: UpdateMessageInput,
    ): Promise<MessageView> {
      const { channel } = await requireAuthoredMessage(userId, messageId);
      const message = await prisma.message.update({
        where: { id: messageId },
        data: { content: input.content, editedAt: new Date() },
      });
      const view = toMessageView(message);
      realtime.emitToServer(channel.serverId, 'message:updated', { message: view });
      return view;
    },

    async remove(userId: string, messageId: string): Promise<void> {
      const { channel, channelId } = await requireAuthoredMessage(userId, messageId);
      await prisma.message.delete({ where: { id: messageId } });
      realtime.emitToServer(channel.serverId, 'message:deleted', { channelId, messageId });
    },
  };
}

export type MessagesService = ReturnType<typeof createMessagesService>;
