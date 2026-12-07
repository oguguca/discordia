import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Env } from './env';
import { errorHandler, HttpError } from './http/errors';
import type { PrismaClient } from './lib/prisma';
import { authRoutes } from './modules/auth/auth.routes';
import { createAuthService } from './modules/auth/auth.service';
import type { Realtime } from './realtime';

export interface AppDeps {
  prisma: PrismaClient;
  env: Env;
  realtime: Realtime;
}

export function createApp({ prisma, env }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  if (env.TRUST_PROXY) app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/auth', authRoutes(createAuthService(prisma, env), env));

  app.use(() => {
    throw new HttpError(404, 'NOT_FOUND', 'Rota não encontrada');
  });
  app.use(errorHandler);

  return app;
}
