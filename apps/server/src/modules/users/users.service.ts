import { randomBytes } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { AuthUser, UpdateProfileInput } from '@discordia/shared';
import type { Env } from '../../env';
import type { User } from '../../generated/prisma/client';
import { HttpError } from '../../http/errors';
import type { PrismaClient } from '../../lib/prisma';
import type { Realtime } from '../../realtime';
import { toAuthUser } from '../auth/auth.service';
import { detectImageType } from './imageType';
import { toPublicUser } from './publicUser';

export function createUsersService(prisma: PrismaClient, env: Env, realtime: Realtime) {
  const uploadsDir = resolve(env.UPLOADS_DIR);

  /** Avisa todos os servidores do usuário (nome e avatar aparecem nas listas de membros). */
  async function broadcastUpdate(user: User) {
    const memberships = await prisma.member.findMany({
      where: { userId: user.id },
      select: { serverId: true },
    });
    const payload = { user: toPublicUser(user, env) };
    for (const { serverId } of memberships) {
      realtime.emitToServer(serverId, 'user:updated', payload);
    }
  }

  return {
    async updateProfile(userId: string, input: UpdateProfileInput): Promise<AuthUser> {
      const user = await prisma.user.update({
        where: { id: userId },
        data: { displayName: input.displayName },
      });
      await broadcastUpdate(user);
      return toAuthUser(user, env);
    },

    async setAvatar(userId: string, bytes: Uint8Array | undefined): Promise<AuthUser> {
      const type = bytes ? detectImageType(bytes) : null;
      if (!bytes || !type) {
        throw new HttpError(400, 'VALIDATION', 'Use uma imagem PNG, JPEG ou WebP');
      }
      const current = await prisma.user.findUnique({ where: { id: userId } });
      if (!current) throw new HttpError(401, 'UNAUTHORIZED', 'Não autenticado');

      // Nome novo a cada troca: o arquivo pode ficar em cache sem risco de mostrar o antigo.
      const avatarPath = `avatars/${userId}-${randomBytes(4).toString('hex')}.${type}`;
      const file = join(uploadsDir, avatarPath);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, bytes);

      let user: User;
      try {
        user = await prisma.user.update({ where: { id: userId }, data: { avatarPath } });
      } catch (e) {
        await rm(file, { force: true });
        throw e;
      }
      if (current.avatarPath) {
        await rm(join(uploadsDir, current.avatarPath), { force: true });
      }
      await broadcastUpdate(user);
      return toAuthUser(user, env);
    },
  };
}

export type UsersService = ReturnType<typeof createUsersService>;
