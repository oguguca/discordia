import type { PublicUser } from '@discordia/shared';
import type { Env } from '../../env';
import type { User } from '../../generated/prisma/client';

export function uploadUrl(env: Pick<Env, 'PUBLIC_URL'>, path: string | null): string | null {
  return path ? `${env.PUBLIC_URL}/uploads/${path}` : null;
}

export function toPublicUser(user: User, env: Pick<Env, 'PUBLIC_URL'>): PublicUser {
  return {
    id: user.id,
    displayName: user.displayName,
    avatarUrl: uploadUrl(env, user.avatarPath),
    bannerUrl: uploadUrl(env, user.bannerPath),
  };
}
