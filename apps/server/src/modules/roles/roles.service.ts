import { ROLE_LIMIT } from '@discordia/shared';
import type {
  CreateRoleInput,
  ReorderRolesInput,
  RoleView,
  UpdateRoleInput,
} from '@discordia/shared';
import type { Prisma, Role } from '../../generated/prisma/client';
import { HttpError } from '../../http/errors';
import type { PrismaClient } from '../../lib/prisma';
import type { Realtime } from '../../realtime';
import { requireMember, requireOwner } from '../servers/access';

/** Do mais alto para o mais baixo; mesma ordem do `MEMBER_INCLUDE`. */
export const ROLE_ORDER = [
  { position: 'desc' },
  { createdAt: 'asc' },
] satisfies Prisma.RoleOrderByWithRelationInput[];

export function toRoleView(role: Role): RoleView {
  return {
    id: role.id,
    serverId: role.serverId,
    name: role.name,
    color: role.color,
    position: role.position,
  };
}

/** Cargo do servidor; de outro servidor ou inexistente dá 404. */
export async function requireRole(
  prisma: Pick<PrismaClient, 'role'>,
  serverId: string,
  roleId: string,
): Promise<Role> {
  const role = await prisma.role.findFirst({ where: { id: roleId, serverId } });
  if (!role) throw new HttpError(404, 'NOT_FOUND', 'Cargo não encontrado');
  return role;
}

export function createRolesService(prisma: PrismaClient, realtime: Realtime) {
  async function listViews(db: Pick<PrismaClient, 'role'>, serverId: string): Promise<RoleView[]> {
    const roles = await db.role.findMany({ where: { serverId }, orderBy: ROLE_ORDER });
    return roles.map(toRoleView);
  }

  async function emitList(serverId: string): Promise<RoleView[]> {
    const roles = await listViews(prisma, serverId);
    realtime.emitToServer(serverId, 'roles:updated', { serverId, roles });
    return roles;
  }

  return {
    async list(userId: string, serverId: string): Promise<RoleView[]> {
      await requireMember(prisma, serverId, userId);
      return listViews(prisma, serverId);
    },

    async create(userId: string, serverId: string, input: CreateRoleInput): Promise<RoleView> {
      await requireOwner(prisma, serverId, userId);
      const role = await prisma.$transaction(async (tx) => {
        const { _max, _count } = await tx.role.aggregate({
          where: { serverId },
          _max: { position: true },
          _count: true,
        });
        if (_count >= ROLE_LIMIT) {
          throw new HttpError(
            400,
            'VALIDATION',
            `O servidor pode ter no máximo ${ROLE_LIMIT} cargos`,
          );
        }
        return tx.role.create({
          data: {
            serverId,
            name: input.name,
            color: input.color,
            position: (_max.position ?? -1) + 1,
          },
        });
      });
      await emitList(serverId);
      return toRoleView(role);
    },

    async update(
      userId: string,
      serverId: string,
      roleId: string,
      input: UpdateRoleInput,
    ): Promise<RoleView> {
      await requireOwner(prisma, serverId, userId);
      await requireRole(prisma, serverId, roleId);
      const role = await prisma.role.update({
        where: { id: roleId },
        data: { name: input.name, color: input.color },
      });
      await emitList(serverId);
      return toRoleView(role);
    },

    async remove(userId: string, serverId: string, roleId: string): Promise<void> {
      await requireOwner(prisma, serverId, userId);
      await requireRole(prisma, serverId, roleId);
      await prisma.role.delete({ where: { id: roleId } });
      await emitList(serverId);
    },

    async reorder(userId: string, serverId: string, input: ReorderRolesInput): Promise<RoleView[]> {
      await requireOwner(prisma, serverId, userId);
      const { roleIds } = input;
      await prisma.$transaction(async (tx) => {
        const current = await tx.role.findMany({ where: { serverId }, select: { id: true } });
        const known = new Set(current.map((r) => r.id));
        if (current.length !== roleIds.length || !roleIds.every((id) => known.has(id))) {
          throw new HttpError(409, 'CONFLICT', 'Os cargos mudaram. Tente de novo.');
        }
        for (const [index, id] of roleIds.entries()) {
          await tx.role.update({
            where: { id },
            data: { position: roleIds.length - 1 - index },
          });
        }
      });
      return emitList(serverId);
    },
  };
}

export type RolesService = ReturnType<typeof createRolesService>;
