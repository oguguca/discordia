import { z } from 'zod';
import { channelView } from './channels';
import { publicUser } from './users';

export const INVITE_CODE_LENGTH = 8;
/** Sem O, 0, I e 1, que se confundem ao ditar ou copiar à mão. */
export const INVITE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const serverName = z
  .string()
  .trim()
  .min(1, 'O nome do servidor é obrigatório')
  .max(50, 'O nome do servidor pode ter no máximo 50 caracteres');

export const createServerInput = z.object({ name: serverName });
export const updateServerInput = z.object({ name: serverName });

export const serverSummary = z.object({
  id: z.string(),
  name: z.string(),
  ownerId: z.string(),
  iconUrl: z.string().nullable(),
});

export const serverDetail = serverSummary.extend({ channels: z.array(channelView) });

export const memberRole = z.enum(['OWNER', 'MEMBER']);

export const memberView = z.object({
  user: publicUser,
  role: memberRole,
  joinedAt: z.string(),
  online: z.boolean(),
  roleIds: z.array(z.string()),
});

export const createInviteInput = z.object({
  expiresInDays: z.number().int().min(1).max(30).nullable().default(7),
  maxUses: z.number().int().min(1).max(100).nullable().default(null),
});

export const inviteView = z.object({
  code: z.string(),
  serverId: z.string(),
  expiresAt: z.string().nullable(),
  maxUses: z.number().nullable(),
  uses: z.number(),
});

export type CreateServerInput = z.infer<typeof createServerInput>;
export type UpdateServerInput = z.infer<typeof updateServerInput>;
export type ServerSummary = z.infer<typeof serverSummary>;
export type ServerDetail = z.infer<typeof serverDetail>;
export type MemberRole = z.infer<typeof memberRole>;
export type MemberView = z.infer<typeof memberView>;
export type CreateInviteInput = z.input<typeof createInviteInput>;
export type InviteView = z.infer<typeof inviteView>;
