import { resolve } from 'node:path';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Env } from './env';
import { errorHandler, HttpError } from './http/errors';
import { requireAuth } from './http/requireAuth';
import type { PrismaClient } from './lib/prisma';
import { authRoutes } from './modules/auth/auth.routes';
import { createAuthService } from './modules/auth/auth.service';
import { channelsRoutes } from './modules/channels/channels.routes';
import { createChannelsService } from './modules/channels/channels.service';
import { invitesRoutes } from './modules/invites/invites.routes';
import { createInvitesService } from './modules/invites/invites.service';
import { messagesRoutes } from './modules/messages/messages.routes';
import { createMessagesService } from './modules/messages/messages.service';
import { rolesRoutes } from './modules/roles/roles.routes';
import { createRolesService } from './modules/roles/roles.service';
import { serversRoutes } from './modules/servers/servers.routes';
import { createServersService } from './modules/servers/servers.service';
import { usersRoutes } from './modules/users/users.routes';
import { createUsersService } from './modules/users/users.service';
import { voiceRoutes } from './modules/voice/voice.routes';
import type { VoiceService } from './modules/voice/voice.service';
import type { Realtime } from './realtime';

export interface AppDeps {
  prisma: PrismaClient;
  env: Env;
  realtime: Realtime;
  voice: VoiceService;
}

export function createApp({ prisma, env, realtime, voice }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  if (env.TRUST_PROXY) app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS }));
  // Antes do express.json e do requireAuth geral (veja voiceRoutes).
  app.use('/voice', voiceRoutes(voice, env));
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Avatares. O app roda em outra origem, então libera o CORP (o helmet põe same-origin). O nome
  // do arquivo muda a cada troca, então o cache longo é seguro.
  app.use(
    '/uploads',
    express.static(resolve(env.UPLOADS_DIR), {
      maxAge: '1d',
      setHeaders: (res) => res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'),
    }),
  );

  app.use('/auth', authRoutes(createAuthService(prisma, env), env));

  // Daqui para baixo, tudo exige login.
  app.use(['/servers', '/invites', '/users', '/channels', '/messages'], requireAuth(env));
  const servers = createServersService(prisma, env, realtime, voice);
  const invites = createInvitesService(prisma, env, realtime);
  app.use('/servers', serversRoutes(servers, invites, voice));
  app.use('/invites', invitesRoutes(invites));
  app.use('/users', usersRoutes(createUsersService(prisma, env, realtime)));
  // Estes três declaram os caminhos completos (`/servers/:id/channels`, `/channels/...`,
  // `/messages/...`).
  app.use(channelsRoutes(createChannelsService(prisma, realtime, voice)));
  app.use(messagesRoutes(createMessagesService(prisma, realtime)));
  app.use(rolesRoutes(createRolesService(prisma, realtime, env.DATABASE_SCHEMA)));

  app.use(() => {
    throw new HttpError(404, 'NOT_FOUND', 'Rota não encontrada');
  });
  app.use(errorHandler);

  return app;
}
