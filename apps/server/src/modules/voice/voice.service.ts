import type { VoiceConfig, VoiceTokenResponse } from '@discordia/shared';
import type { Env } from '../../env';
import { HttpError } from '../../http/errors';
import type { PrismaClient } from '../../lib/prisma';
import type { Realtime } from '../../realtime';
import { requireChannelMember } from '../channels/channels.service';
import { createVoiceToken, type LiveKitRooms } from './livekit';

export interface VoiceServiceDeps {
  prisma: PrismaClient;
  env: Env;
  realtime: Realtime;
  livekit: LiveKitRooms;
}

export function createVoiceService({ prisma, env }: VoiceServiceDeps) {
  return {
    /** Público: o app precisa da URL antes do login (CSP da janela). */
    config(): VoiceConfig {
      return { url: env.LIVEKIT_URL };
    },

    /** Só membros, e só para canais de voz. */
    async token(userId: string, channelId: string): Promise<VoiceTokenResponse> {
      const channel = await requireChannelMember(prisma, channelId, userId);
      if (channel.type !== 'VOICE') {
        throw new HttpError(400, 'VALIDATION', 'Canal não é de voz');
      }
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) throw new HttpError(401, 'UNAUTHORIZED', 'Não autenticado');
      const token = await createVoiceToken(env, {
        userId,
        displayName: user.displayName,
        channelId,
      });
      return { token, url: env.LIVEKIT_URL };
    },
  };
}

export type VoiceService = ReturnType<typeof createVoiceService>;
