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

  type ImageColumn = 'avatarPath' | 'bannerPath';

  /** Grava `next` na coluna (o arquivo que sai é apagado); devolve o usuário atualizado. */
  async function swapImage(userId: string, column: ImageColumn, next: string | null) {
    const value = (v: string | null) =>
      column === 'avatarPath' ? { avatarPath: v } : { bannerPath: v };
    const swapped = await uploads.swap(
      next,
      async () => (await prisma.user.findUnique({ where: { id: userId } }))?.[column],
      async (expected, path) => {
        const { count } = await prisma.user.updateMany({
          where: { id: userId, ...value(expected) },
          data: value(path),
        });
        return count === 1;
      },
    );
    if (!swapped) throw new HttpError(401, 'UNAUTHORIZED', 'Não autenticado');
    const user = await findUser(userId);
    await broadcastUpdate(user);
    return toAuthUser(user, env);
  }

  async function replaceImage(
    userId: string,
    folder: 'avatars' | 'banners',
    column: ImageColumn,
    bytes: Uint8Array | undefined,
  ): Promise<AuthUser> {
    await findUser(userId);
    const path = await uploads.save(folder, userId, bytes);
    return swapImage(userId, column, path);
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
      return swapImage(userId, 'bannerPath', null);
    },
  };
}

export type UsersService = ReturnType<typeof createUsersService>;
