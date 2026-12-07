import { updateProfileInput } from '@discordia/shared';
import express, { Router } from 'express';
import { currentUserId } from '../../http/requireAuth';
import { parse } from '../../http/validate';
import type { UsersService } from './users.service';

/** O tipo real é conferido pelos bytes; o Content-Type só decide se o corpo é lido. */
const readAvatar = express.raw({
  type: ['image/png', 'image/jpeg', 'image/webp'],
  limit: '2mb',
});

/** Montado em `/users`, atrás de requireAuth. */
export function usersRoutes(users: UsersService): Router {
  const router = Router();

  router.patch('/me', async (req, res) => {
    const input = parse(updateProfileInput, req.body);
    res.json(await users.updateProfile(currentUserId(req), input));
  });

  router.put('/me/avatar', readAvatar, async (req, res) => {
    const body: unknown = req.body;
    const bytes = Buffer.isBuffer(body) ? body : undefined;
    res.json(await users.setAvatar(currentUserId(req), bytes));
  });

  return router;
}
