import { AVATAR_MAX_BYTES, BANNER_MAX_BYTES, updateProfileInput } from '@discordia/shared';
import { Router } from 'express';
import { readImage } from '../../http/readImage';
import { currentUserId } from '../../http/requireAuth';
import { parse } from '../../http/validate';
import type { UsersService } from './users.service';

/** Montado em `/users`, atrás de requireAuth. */
export function usersRoutes(users: UsersService): Router {
  const router = Router();

  router.patch('/me', async (req, res) => {
    const input = parse(updateProfileInput, req.body);
    res.json(await users.updateProfile(currentUserId(req), input));
  });

  router.put('/me/avatar', readImage(AVATAR_MAX_BYTES), async (req, res) => {
    const body: unknown = req.body;
    const bytes = Buffer.isBuffer(body) ? body : undefined;
    res.json(await users.setAvatar(currentUserId(req), bytes));
  });

  router.put('/me/banner', readImage(BANNER_MAX_BYTES), async (req, res) => {
    const body: unknown = req.body;
    const bytes = Buffer.isBuffer(body) ? body : undefined;
    res.json(await users.setBanner(currentUserId(req), bytes));
  });

  router.delete('/me/banner', async (req, res) => {
    res.json(await users.removeBanner(currentUserId(req)));
  });

  return router;
}
