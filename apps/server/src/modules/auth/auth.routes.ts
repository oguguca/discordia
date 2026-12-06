import { loginInput, refreshInput, registerInput } from '@discordia/shared';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Env } from '../../env';
import { currentUserId, requireAuth } from '../../http/requireAuth';
import { parse } from '../../http/validate';
import type { AuthService } from './auth.service';

export function authRoutes(auth: AuthService, env: Env): Router {
  const router = Router();

  const credentialsLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test',
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Muitas tentativas. Tente de novo em alguns minutos.',
        },
      });
    },
  });

  router.post('/register', credentialsLimiter, async (req, res) => {
    res.status(201).json(await auth.register(parse(registerInput, req.body)));
  });

  router.post('/login', credentialsLimiter, async (req, res) => {
    res.json(await auth.login(parse(loginInput, req.body)));
  });

  router.post('/refresh', async (req, res) => {
    res.json(await auth.refresh(parse(refreshInput, req.body).refreshToken));
  });

  router.post('/logout', async (req, res) => {
    await auth.logout(parse(refreshInput, req.body).refreshToken);
    res.status(204).end();
  });

  router.get('/me', requireAuth(env), async (req, res) => {
    res.json(await auth.me(currentUserId(req)));
  });

  return router;
}
