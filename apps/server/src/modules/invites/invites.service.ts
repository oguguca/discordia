import type { createInviteInput, InviteView, ServerDetail } from '@discordia/shared';
import type { z } from 'zod';
import type { Env } from '../../env';
import { type Invite, Prisma } from '../../generated/prisma/client';
import { HttpError } from '../../http/errors';
import type { PrismaClient } from '../../lib/prisma';
import type { Realtime } from '../../realtime';
import { requireMember } from '../servers/access';
import { generateInviteCode } from '../servers/inviteCode';
import { findServerDetail, MEMBER_INCLUDE, toMemberView } from '../servers/servers.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 3;

/** Já com os padrões aplicados pelo zod. */
export type CreateInviteOptions = z.output<typeof createInviteInput>;

function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
}

function toInviteView(invite: Invite): InviteView {
  return {
    code: invite.code,
    serverId: invite.serverId,
    expiresAt: invite.expiresAt?.toISOString() ?? null,
    maxUses: invite.maxUses,
    uses: invite.uses,
  };
}

export function createInvitesService(prisma: PrismaClient, env: Env, realtime: Realtime) {
  return {
    async create(
      userId: string,
      serverId: string,
      options: CreateInviteOptions,
    ): Promise<InviteView> {
      await requireMember(prisma, serverId, userId);
      const expiresAt =
        options.expiresInDays === null
          ? null
          : new Date(Date.now() + options.expiresInDays * DAY_MS);
      for (let attempt = 1; ; attempt++) {
        try {
          const invite = await prisma.invite.create({
            data: {
              code: generateInviteCode(),
              serverId,
              createdById: userId,
              expiresAt,
              maxUses: options.maxUses,
            },
          });
          return toInviteView(invite);
        } catch (e) {
          if (attempt < MAX_CODE_ATTEMPTS && isUniqueViolation(e)) continue;
          throw e;
        }
      }
    },

    async join(userId: string, rawCode: string): Promise<ServerDetail> {
      const code = rawCode.toUpperCase();
      const invite = await prisma.invite.findUnique({ where: { code } });
      if (!invite) throw new HttpError(404, 'NOT_FOUND', 'Convite inválido');
      const { serverId } = invite;

      // Já é membro (clique duplo, link reenviado): entra sem gastar um uso.
      const existing = await prisma.member.findUnique({
        where: { serverId_userId: { serverId, userId } },
      });
      if (existing) return findServerDetail(prisma, env, serverId);

      let member;
      try {
        member = await prisma.$transaction(async (tx) => {
          const now = new Date();
          // Consome o uso só se ainda houver vaga e o convite não tiver vencido. O UPDATE trava
          // a linha: dois joins disputando o último uso não passam os dois.
          const claimed = await tx.invite.updateMany({
            where: {
              code,
              AND: [
                { OR: [{ maxUses: null }, { uses: { lt: prisma.invite.fields.maxUses } }] },
                { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
              ],
            },
            data: { uses: { increment: 1 } },
          });
          if (claimed.count === 0) {
            const expired = invite.expiresAt !== null && invite.expiresAt <= now;
            throw new HttpError(
              404,
              'NOT_FOUND',
              expired ? 'Este convite expirou' : 'Este convite atingiu o limite de usos',
            );
          }
          return tx.member.create({ data: { serverId, userId }, include: MEMBER_INCLUDE });
        });
      } catch (e) {
        // Outra requisição do mesmo usuário entrou primeiro; a transação desfez o uso.
        if (isUniqueViolation(e)) return findServerDetail(prisma, env, serverId);
        throw e;
      }

      realtime.emitToServer(serverId, 'member:joined', {
        serverId,
        member: toMemberView(member, env, realtime),
      });
      realtime.joinServer(userId, serverId);
      return findServerDetail(prisma, env, serverId);
    },
  };
}

export type InvitesService = ReturnType<typeof createInvitesService>;
