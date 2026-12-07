import { createChannelInput, updateChannelInput } from '@discordia/shared';
import { Router } from 'express';
import { currentUserId } from '../../http/requireAuth';
import { parse } from '../../http/validate';
import type { ChannelsService } from './channels.service';

/** Montado na raiz, depois do requireAuth de `/servers` e `/channels`. */
export function channelsRoutes(channels: ChannelsService): Router {
  const router = Router();

  router.post('/servers/:serverId/channels', async (req, res) => {
    const input = parse(createChannelInput, req.body);
    res.status(201).json(await channels.create(currentUserId(req), req.params.serverId, input));
  });

  router.patch('/channels/:channelId', async (req, res) => {
    const input = parse(updateChannelInput, req.body);
    res.json(await channels.rename(currentUserId(req), req.params.channelId, input));
  });

  router.delete('/channels/:channelId', async (req, res) => {
    await channels.remove(currentUserId(req), req.params.channelId);
    res.status(204).end();
  });

  return router;
}
