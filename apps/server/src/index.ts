import { createServer } from 'node:http';
import { createApp } from './app';
import { loadEnv } from './env';
import { createPrisma } from './lib/prisma';

const env = loadEnv();
const prisma = createPrisma(env);
const app = createApp({ prisma, env });
const server = createServer(app);

server.listen(env.PORT, () => {
  console.log(`Discordia API ouvindo em http://localhost:${env.PORT}`);
});

async function shutdown() {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
