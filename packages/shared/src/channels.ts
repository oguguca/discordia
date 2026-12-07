import { z } from 'zod';

export const channelType = z.enum(['TEXT', 'VOICE']);

export const channelName = z
  .string()
  .trim()
  .min(1, 'O nome do canal é obrigatório')
  .max(32, 'O nome do canal pode ter no máximo 32 caracteres');

export const channelView = z.object({
  id: z.string(),
  serverId: z.string(),
  name: z.string(),
  type: channelType,
  position: z.number().int(),
});

export const createChannelInput = z.object({ name: channelName, type: channelType });
export const updateChannelInput = z.object({ name: channelName });

export type ChannelType = z.infer<typeof channelType>;
export type ChannelView = z.infer<typeof channelView>;
export type CreateChannelInput = z.infer<typeof createChannelInput>;
export type UpdateChannelInput = z.infer<typeof updateChannelInput>;
