import { z } from 'zod';

export const MESSAGE_MAX_LENGTH = 2000;
export const MESSAGES_PAGE_SIZE = 50;

export const messageContent = z
  .string()
  .trim()
  .min(1, 'A mensagem está vazia')
  .max(MESSAGE_MAX_LENGTH, `A mensagem pode ter no máximo ${MESSAGE_MAX_LENGTH} caracteres`);

export const createMessageInput = z.object({ content: messageContent });
export const updateMessageInput = z.object({ content: messageContent });

export const messageView = z.object({
  id: z.string(),
  channelId: z.string(),
  authorId: z.string(),
  content: z.string(),
  createdAt: z.string(),
  editedAt: z.string().nullable(),
});

/** `messages` vem da mais nova para a mais antiga. */
export const messagePage = z.object({
  messages: z.array(messageView),
  hasMore: z.boolean(),
});

export const messagesQuery = z.object({
  before: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(MESSAGES_PAGE_SIZE),
});

export type CreateMessageInput = z.infer<typeof createMessageInput>;
export type UpdateMessageInput = z.infer<typeof updateMessageInput>;
export type MessageView = z.infer<typeof messageView>;
export type MessagePage = z.infer<typeof messagePage>;
export type MessagesQuery = z.infer<typeof messagesQuery>;
