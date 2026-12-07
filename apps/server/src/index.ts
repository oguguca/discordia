import { createServer } from 'node:http';
import { VOICE_RESYNC_MS } from '@discordia/shared';
import { createApp } from './app';
import { loadEnv } from './env';
import { createPrisma } from './lib/prisma';
import { createLiveKitRooms } from './modules/voice/livekit';
import { createVoiceService } from './modules/voice/voice.service';
import { attachRealtime } from './realtime';

const env = loadEnv();
const prisma = createPrisma(env);
// O handler HTTP é registrado antes do Socket.IO: ao se anexar, ele só repassa ao Express o que
// não é `/socket.io/`. Registrado depois, o Express responderia também ao polling do Socket.IO.
const server = createServer((req, res) => app(req, res));
const realtime = attachRealtime(server, { prisma, env });
const voice = createVoiceService({ prisma, env, realtime, livekit: createLiveKitRooms(env) });
const app = createApp({ prisma, env, realtime, voice });

server.listen(env.PORT, () => {
  console.log(`Discordia API ouvindo em http://localhost:${env.PORT}`);
});

// Quem está em cada canal de voz: sincroniza com o LiveKit ao iniciar e de tempos em tempos
// (webhook perdido, LiveKit reiniciado). O sync() nunca lança.
void voice.sync();
const voiceResync = setInterval(() => void voice.sync(), VOICE_RESYNC_MS);

async function shutdown() {
  clearInterval(voiceResync);
  await realtime.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
