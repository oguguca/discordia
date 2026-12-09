import type { AuthUser, UpdateProfileInput } from '@discordia/shared';
import type { Env } from '../../env';
import type { User } from '../../generated/prisma/client';
import { HttpError } from '../../http/errors';
import type { PrismaClient } from '../../lib/prisma';
import { createUploads } from '../../lib/uploads';
import type { Realtime } from '../../realtime';
import { toAuthUser } from '../auth/auth.service';
import { toPublicUser } from './publicUser';

export function createUsersService(prisma: PrismaClient, env: Env, realtime: Realtime) {
  const uploads = createUploads(env.UPLOADS_DIR);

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

  async function findUser(userId: string): Promise<User> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new HttpError(401, 'UNAUTHORIZED', 'Não autenticado');
    return user;
  }

  /** Salva o arquivo novo, grava no banco e só então apaga o antigo. */
  async function replaceImage(
    userId: string,
    folder: 'avatars' | 'banners',
    column: 'avatarPath' | 'bannerPath',
    bytes: Uint8Array | undefined,
  ): Promise<AuthUser> {
    const current = await findUser(userId);
    const path = await uploads.save(folder, userId, bytes);
    let user: User;
    try {
      user = await prisma.user.update({ where: { id: userId }, data: { [column]: path } });
    } catch (e) {
      await uploads.remove(path);
      throw e;
    }
    await uploads.remove(current[column]);
    await broadcastUpdate(user);
    return toAuthUser(user, env);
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
      return replaceImage(userId, 'avatars', 'avatarPath', bytes);
    },

    async setBanner(userId: string, bytes: Uint8Array | undefined): Promise<AuthUser> {
      return replaceImage(userId, 'banners', 'bannerPath', bytes);
    },

    async removeBanner(userId: string): Promise<AuthUser> {
      const current = await findUser(userId);
      const user = await prisma.user.update({ where: { id: userId }, data: { bannerPath: null } });
      await uploads.remove(current.bannerPath);
      await broadcastUpdate(user);
      return toAuthUser(user, env);
    },
  };
}

export type UsersService = ReturnType<typeof createUsersService>;
