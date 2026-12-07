import { Router } from 'express';
import { currentUserId } from '../../http/requireAuth';
import type { InvitesService } from './invites.service';

/** Montado em `/invites`, atrás de requireAuth. */
export function invitesRoutes(invites: InvitesService): Router {
  const router = Router();

  router.post('/:code/join', async (req, res) => {
    res.json(await invites.join(currentUserId(req), req.params.code));
  });

  return router;
}
