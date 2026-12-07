import express, { Router } from 'express';
import type { Env } from '../../env';
import { currentUserId, requireAuth } from '../../http/requireAuth';
import type { VoiceService } from './voice.service';

/**
 * Montado em `/voice`, antes do `express.json` e do requireAuth geral: a configuração e o
 * webhook são públicos, e o resto exige login aqui mesmo.
 */
export function voiceRoutes(voice: VoiceService, env: Env): Router {
  const router = Router();

  router.get('/config', (_req, res) => {
    res.json(voice.config());
  });

  // A assinatura do LiveKit cobre o corpo exato, então ele chega cru (o LiveKit manda
  // `application/webhook+json`).
  router.post('/webhook', express.raw({ type: '*/*' }), async (req, res) => {
    const body = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    await voice.handleWebhook(body, req.headers.authorization);
    res.status(200).end();
  });

  // Daqui para baixo, tudo exige login.
  router.use(requireAuth(env));

  router.post('/:channelId/token', async (req, res) => {
    res.json(await voice.token(currentUserId(req), req.params.channelId));
  });

  return router;
}
