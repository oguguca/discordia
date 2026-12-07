import { Router } from 'express';
import type { Env } from '../../env';
import { currentUserId, requireAuth } from '../../http/requireAuth';
import type { VoiceService } from './voice.service';

/**
 * Montado em `/voice`, antes do `express.json` e do requireAuth geral: a configuração é
 * pública, e o resto exige login aqui mesmo.
 */
export function voiceRoutes(voice: VoiceService, env: Env): Router {
  const router = Router();

  router.get('/config', (_req, res) => {
    res.json(voice.config());
  });

  // Daqui para baixo, tudo exige login.
  router.use(requireAuth(env));

  router.post('/:channelId/token', async (req, res) => {
    res.json(await voice.token(currentUserId(req), req.params.channelId));
  });

  return router;
}
