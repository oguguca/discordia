import type { RequestHandler } from 'express';
import type { Env } from '../env';
import { verifyAccessToken } from '../modules/auth/tokens';
import { HttpError } from './errors';

export function requireAuth(env: Pick<Env, 'JWT_SECRET'>): RequestHandler {
  return (req, _res, next) => {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Não autenticado');
    }
    try {
      req.userId = verifyAccessToken(token, env.JWT_SECRET).userId;
    } catch {
      throw new HttpError(401, 'UNAUTHORIZED', 'Sessão expirada');
    }
    next();
  };
}

/** Para handlers montados atrás de requireAuth. */
export function currentUserId(req: { userId?: string }): string {
  if (!req.userId) throw new HttpError(401, 'UNAUTHORIZED', 'Não autenticado');
  return req.userId;
}
