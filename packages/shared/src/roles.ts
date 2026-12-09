import { z } from 'zod';

export const ROLE_LIMIT = 50;

export const roleName = z
  .string()
  .trim()
  .min(1, 'O nome do cargo é obrigatório')
  .max(32, 'O nome do cargo pode ter no máximo 32 caracteres');

export const roleColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida (use #RRGGBB)')
  .transform((c) => c.toLowerCase())
  .nullable();

export const createRoleInput = z.object({ name: roleName, color: roleColor.default(null) });

export const updateRoleInput = z
  .object({ name: roleName, color: roleColor })
  .partial()
  .refine((v) => v.name !== undefined || v.color !== undefined, 'Nada para alterar');

export const reorderRolesInput = z.object({
  roleIds: z
    .array(z.string())
    .min(1)
    .max(ROLE_LIMIT)
    .refine((ids) => new Set(ids).size === ids.length, 'Cargo repetido na lista'),
});

export const roleView = z.object({
  id: z.string(),
  serverId: z.string(),
  name: z.string(),
  color: z.string().nullable(),
  position: z.number(),
});

export const memberRoles = z.object({ userId: z.string(), roleIds: z.array(z.string()) });

export type RoleView = z.infer<typeof roleView>;
export type MemberRoles = z.infer<typeof memberRoles>;
export type CreateRoleInput = z.infer<typeof createRoleInput>;
export type UpdateRoleInput = z.infer<typeof updateRoleInput>;
export type ReorderRolesInput = z.infer<typeof reorderRolesInput>;
