import type { Member } from '../../generated/prisma/client';
import { HttpError } from '../../http/errors';
import type { PrismaClient } from '../../lib/prisma';
import { canManageServer } from './permissions';

/** Quem não é membro recebe 404: não revela que o servidor existe. */
export async function requireMember(
  prisma: PrismaClient,
  serverId: string,
  userId: string,
): Promise<Member> {
  const member = await prisma.member.findUnique({
    where: { serverId_userId: { serverId, userId } },
  });
  if (!member) throw new HttpError(404, 'NOT_FOUND', 'Servidor não encontrado');
  return member;
}

export async function requireOwner(
  prisma: PrismaClient,
  serverId: string,
  userId: string,
): Promise<Member> {
  const member = await requireMember(prisma, serverId, userId);
  if (!canManageServer(member.role)) {
    throw new HttpError(403, 'FORBIDDEN', 'Só o dono do servidor pode fazer isso');
  }
  return member;
}
