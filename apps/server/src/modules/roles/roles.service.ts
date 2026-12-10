import { ROLE_LIMIT } from '@discordia/shared';
import type {
  CreateRoleInput,
  MemberRoles,
  ReorderRolesInput,
  RoleView,
  UpdateRoleInput,
} from '@discordia/shared';
import { Prisma, type Role } from '../../generated/prisma/client';
import { HttpError } from '../../http/errors';
import type { PrismaClient } from '../../lib/prisma';
import { isPrismaError } from '../../lib/prismaErrors';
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
  if (!role) throw roleNotFound();
  return role;
}

function roleNotFound(): HttpError {
  return new HttpError(404, 'NOT_FOUND', 'Cargo não encontrado');
}

/** O cargo sumiu entre a checagem e a escrita (apagado por outro pedido): 404, não 500. */
async function orRoleNotFound<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (e) {
    if (isPrismaError(e, 'P2025')) throw roleNotFound();
    throw e;
  }
}

/**
 * Nome qualificado de uma tabela para SQL cru. O adapter só aplica `DATABASE_SCHEMA` às consultas
 * geradas pelo Prisma; no SQL cru o search_path continua o padrão.
 */
function table(schema: string | undefined, name: string): Prisma.Sql {
  if (!schema) return Prisma.raw(`"${name}"`);
  if (!/^[A-Za-z0-9_]+$/.test(schema)) throw new Error('DATABASE_SCHEMA inválido');
  return Prisma.raw(`"${schema}"."${name}"`);
}

export function createRolesService(prisma: PrismaClient, realtime: Realtime, schema?: string) {
  const serverTable = table(schema, 'Server');
  const roleTable = table(schema, 'Role');

  /**
   * Trava a linha do servidor até o fim da transação. No READ COMMITTED padrão do Postgres, sem
   * isso dois criar/reordenar simultâneos leriam o mesmo estado e ultrapassariam o limite ou
   * perderiam um cargo novo.
   */
  async function lockServer(tx: Pick<PrismaClient, '$queryRaw'>, serverId: string) {
    await tx.$queryRaw`SELECT "id" FROM ${serverTable} WHERE "id" = ${serverId} FOR UPDATE`;
  }

  async function listViews(db: Pick<PrismaClient, 'role'>, serverId: string): Promise<RoleView[]> {
    const roles = await db.role.findMany({ where: { serverId }, orderBy: ROLE_ORDER });
    return roles.map(toRoleView);
  }

  async function emitList(serverId: string): Promise<RoleView[]> {
    const roles = await listViews(prisma, serverId);
    realtime.emitToServer(serverId, 'roles:updated', { serverId, roles });
    return roles;
  }

  /** Dono → membro alvo → cargo, nessa ordem (muda qual 404 aparece). */
  async function requireTarget(ownerId: string, serverId: string, userId: string, roleId: string) {
    await requireOwner(prisma, serverId, ownerId);
    const member = await prisma.member.findUnique({
      where: { serverId_userId: { serverId, userId } },
      select: { userId: true },
    });
    if (!member) throw new HttpError(404, 'NOT_FOUND', 'Membro não encontrado');
    await requireRole(prisma, serverId, roleId);
  }

  async function emitMemberRoles(serverId: string, userId: string): Promise<MemberRoles> {
    const rows = await prisma.roleAssignment.findMany({
      where: { serverId, userId },
      select: { roleId: true },
      orderBy: ROLE_ORDER.map((order) => ({ role: order })),
    });
    const result: MemberRoles = { userId, roleIds: rows.map((r) => r.roleId) };
    realtime.emitToServer(serverId, 'member:roles', { serverId, ...result });
    return result;
  }

  return {
    async list(userId: string, serverId: string): Promise<RoleView[]> {
      await requireMember(prisma, serverId, userId);
      return listViews(prisma, serverId);
    },

    async create(userId: string, serverId: string, input: CreateRoleInput): Promise<RoleView> {
      await requireOwner(prisma, serverId, userId);
      const role = await prisma.$transaction(async (tx) => {
        await lockServer(tx, serverId);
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
      const role = await orRoleNotFound(
        prisma.role.update({
          where: { id: roleId },
          data: { name: input.name, color: input.color },
        }),
      );
      await emitList(serverId);
      return toRoleView(role);
    },

    async remove(userId: string, serverId: string, roleId: string): Promise<void> {
      await requireOwner(prisma, serverId, userId);
      await requireRole(prisma, serverId, roleId);
      await orRoleNotFound(prisma.role.delete({ where: { id: roleId } }));
      await emitList(serverId);
    },

    async assign(
      ownerId: string,
      serverId: string,
      userId: string,
      roleId: string,
    ): Promise<MemberRoles> {
      await requireTarget(ownerId, serverId, userId, roleId);
      try {
        await prisma.roleAssignment.createMany({
          data: [{ serverId, userId, roleId }],
          skipDuplicates: true,
        });
      } catch (e) {
        // Membro ou cargo apagado depois da checagem: a chave estrangeira falha. Checar de novo
        // devolve o 404 certo.
        if (isPrismaError(e, 'P2003')) await requireTarget(ownerId, serverId, userId, roleId);
        throw e;
      }
      return emitMemberRoles(serverId, userId);
    },

    async unassign(
      ownerId: string,
      serverId: string,
      userId: string,
      roleId: string,
    ): Promise<MemberRoles> {
      await requireTarget(ownerId, serverId, userId, roleId);
      await prisma.roleAssignment.deleteMany({ where: { serverId, userId, roleId } });
      return emitMemberRoles(serverId, userId);
    },

    async reorder(userId: string, serverId: string, input: ReorderRolesInput): Promise<RoleView[]> {
      await requireOwner(prisma, serverId, userId);
      const { roleIds } = input;
      await prisma.$transaction(async (tx) => {
        await lockServer(tx, serverId);
        const current = await tx.role.findMany({ where: { serverId }, select: { id: true } });
        const known = new Set(current.map((r) => r.id));
        if (current.length !== roleIds.length || !roleIds.every((id) => known.has(id))) {
          throw new HttpError(409, 'CONFLICT', 'Os cargos mudaram. Tente de novo.');
        }
        // Um único UPDATE (ids e posições parametrizados): 50 updates em série estouram o
        // timeout da transação em banco remoto.
        const positions = roleIds.map((_, index) => roleIds.length - 1 - index);
        await tx.$executeRaw`
          UPDATE ${roleTable} AS r SET "position" = v."position"
          FROM unnest(${roleIds}::text[], ${positions}::int[]) AS v("id", "position")
          WHERE r."id" = v."id" AND r."serverId" = ${serverId}`;
      });
      return emitList(serverId);
    },
  };
}

export type RolesService = ReturnType<typeof createRolesService>;
