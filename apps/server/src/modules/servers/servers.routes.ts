import {
  SERVER_ICON_MAX_BYTES,
  createInviteInput,
  createServerInput,
  updateServerInput,
} from '@discordia/shared';
import { Router } from 'express';
import { readImage } from '../../http/readImage';
import { currentUserId } from '../../http/requireAuth';
import { parse } from '../../http/validate';
import type { InvitesService } from '../invites/invites.service';
import type { VoiceService } from '../voice/voice.service';
import type { ServersService } from './servers.service';

/** Montado em `/servers`, atrás de requireAuth. */
export function serversRoutes(
  servers: ServersService,
  invites: InvitesService,
  voice: VoiceService,
): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    res.json(await servers.list(currentUserId(req)));
  });

  router.post('/', async (req, res) => {
    const input = parse(createServerInput, req.body);
    res.status(201).json(await servers.create(currentUserId(req), input));
  });

  router.get('/:serverId', async (req, res) => {
    res.json(await servers.get(currentUserId(req), req.params.serverId));
  });

  router.patch('/:serverId', async (req, res) => {
    const input = parse(updateServerInput, req.body);
    res.json(await servers.rename(currentUserId(req), req.params.serverId, input));
  });

  router.delete('/:serverId', async (req, res) => {
    await servers.remove(currentUserId(req), req.params.serverId);
    res.status(204).end();
  });

  router.put('/:serverId/icon', readImage(SERVER_ICON_MAX_BYTES), async (req, res) => {
    const body: unknown = req.body;
    const bytes = Buffer.isBuffer(body) ? body : undefined;
    res.json(await servers.setIcon(currentUserId(req), req.params.serverId, bytes));
  });

  router.delete('/:serverId/icon', async (req, res) => {
    res.json(await servers.removeIcon(currentUserId(req), req.params.serverId));
  });

  router.get('/:serverId/members', async (req, res) => {
    res.json(await servers.members(currentUserId(req), req.params.serverId));
  });

  router.get('/:serverId/voice', async (req, res) => {
    res.json(await voice.listForServer(req.params.serverId, currentUserId(req)));
  });

  router.post('/:serverId/invites', async (req, res) => {
    // Corpo opcional: sem corpo, valem os padrões (7 dias, usos ilimitados).
    const options = parse(createInviteInput, req.body ?? {});
    res.status(201).json(await invites.create(currentUserId(req), req.params.serverId, options));
  });

  return router;
}
