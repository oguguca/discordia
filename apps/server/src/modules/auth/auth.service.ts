import { randomUUID } from 'node:crypto';
import type { AuthResponse, AuthUser, LoginInput, RegisterInput } from '@discordia/shared';
import bcrypt from 'bcrypt';
import type { Env } from '../../env';
import { Prisma, type User } from '../../generated/prisma/client';
import { HttpError } from '../../http/errors';
import type { PrismaClient } from '../../lib/prisma';
import { generateRefreshToken, hashToken, signAccessToken } from './tokens';

const BCRYPT_COST = 12;
const HOUR_MS = 60 * 60 * 1000;
export const PERSISTENT_REFRESH_TTL_MS = 30 * 24 * HOUR_MS;
export const SESSION_REFRESH_TTL_MS = 12 * HOUR_MS;

const INVALID_CREDENTIALS = 'E-mail ou senha incorretos';
const INVALID_SESSION = 'Sessão inválida ou expirada';

/** Hash fixo para comparar quando o e-mail não existe (tempo de resposta igual). */
const DUMMY_HASH = bcrypt.hashSync('discordia-dummy-password', BCRYPT_COST);

export function toAuthUser(user: User, env: Pick<Env, 'PUBLIC_URL'>): AuthUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarPath ? `${env.PUBLIC_URL}/uploads/${user.avatarPath}` : null,
  };
}

export function createAuthService(prisma: PrismaClient, env: Env) {
  async function issueSession(
    user: User,
    persistent: boolean,
    familyId: string = randomUUID(),
  ): Promise<{ response: AuthResponse; tokenId: string }> {
    const refreshToken = generateRefreshToken();
    const expiresAt = new Date(
      Date.now() + (persistent ? PERSISTENT_REFRESH_TTL_MS : SESSION_REFRESH_TTL_MS),
    );
    const row = await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        familyId,
        persistent,
        expiresAt,
      },
    });
    return {
      tokenId: row.id,
      response: {
        user: toAuthUser(user, env),
        accessToken: signAccessToken(user.id, env.JWT_SECRET),
        refreshToken,
        refreshExpiresAt: expiresAt.toISOString(),
        persistent,
      },
    };
  }

  async function revokeFamily(familyId: string) {
    await prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  return {
    async register(input: RegisterInput): Promise<AuthResponse> {
      const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
      try {
        const user = await prisma.user.create({
          data: { email: input.email, passwordHash, displayName: input.displayName },
        });
        return (await issueSession(user, false)).response;
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
          throw new HttpError(409, 'CONFLICT', 'Este e-mail já está cadastrado');
        }
        throw e;
      }
    },

    async login(input: Required<LoginInput>): Promise<AuthResponse> {
      const user = await prisma.user.findUnique({ where: { email: input.email } });
      const ok = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
      if (!user || !ok) {
        throw new HttpError(401, 'UNAUTHORIZED', INVALID_CREDENTIALS);
      }
      return (await issueSession(user, input.rememberMe)).response;
    },

    async refresh(refreshToken: string): Promise<AuthResponse> {
      const current = await prisma.refreshToken.findUnique({
        where: { tokenHash: hashToken(refreshToken) },
        include: { user: true },
      });
      if (!current) {
        throw new HttpError(401, 'UNAUTHORIZED', INVALID_SESSION);
      }
      if (current.revokedAt) {
        // Token já trocado sendo usado de novo: possível roubo. Derruba a família toda.
        await revokeFamily(current.familyId);
        throw new HttpError(401, 'UNAUTHORIZED', INVALID_SESSION);
      }
      if (current.expiresAt.getTime() <= Date.now()) {
        throw new HttpError(401, 'UNAUTHORIZED', INVALID_SESSION);
      }
      // Marca como trocado de forma atômica: só um refresh concorrente vence.
      const claimed = await prisma.refreshToken.updateMany({
        where: { id: current.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (claimed.count === 0) {
        await revokeFamily(current.familyId);
        throw new HttpError(401, 'UNAUTHORIZED', INVALID_SESSION);
      }
      const { response, tokenId } = await issueSession(
        current.user,
        current.persistent,
        current.familyId,
      );
      await prisma.refreshToken.update({
        where: { id: current.id },
        data: { replacedById: tokenId },
      });
      return response;
    },

    async logout(refreshToken: string): Promise<void> {
      const current = await prisma.refreshToken.findUnique({
        where: { tokenHash: hashToken(refreshToken) },
      });
      if (current) {
        await revokeFamily(current.familyId);
      }
    },

    async me(userId: string): Promise<AuthUser> {
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) throw new HttpError(401, 'UNAUTHORIZED', 'Não autenticado');
      return toAuthUser(user, env);
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
