import { createMessageInput, messagesQuery, updateMessageInput } from '@discordia/shared';
import { Router } from 'express';
import { currentUserId } from '../../http/requireAuth';
import { parse } from '../../http/validate';
import type { MessagesService } from './messages.service';

/** Montado na raiz, depois do requireAuth de `/channels` e `/messages`. */
export function messagesRoutes(messages: MessagesService): Router {
  const router = Router();

  router.get('/channels/:channelId/messages', async (req, res) => {
    const query = parse(messagesQuery, req.query);
    res.json(await messages.list(currentUserId(req), req.params.channelId, query));
  });

  router.post('/channels/:channelId/messages', async (req, res) => {
    const input = parse(createMessageInput, req.body);
    res.status(201).json(await messages.create(currentUserId(req), req.params.channelId, input));
  });

  router.patch('/messages/:messageId', async (req, res) => {
    const input = parse(updateMessageInput, req.body);
    res.json(await messages.update(currentUserId(req), req.params.messageId, input));
  });

  router.delete('/messages/:messageId', async (req, res) => {
    await messages.remove(currentUserId(req), req.params.messageId);
    res.status(204).end();
  });

  return router;
}
