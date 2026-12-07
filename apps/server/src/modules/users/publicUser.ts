import type { PublicUser } from '@discordia/shared';
import type { Env } from '../../env';
import type { User } from '../../generated/prisma/client';

export function toPublicUser(user: User, env: Pick<Env, 'PUBLIC_URL'>): PublicUser {
  return {
    id: user.id,
    displayName: user.displayName,
    avatarUrl: user.avatarPath ? `${env.PUBLIC_URL}/uploads/${user.avatarPath}` : null,
  };
}
