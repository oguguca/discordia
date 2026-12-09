import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AuthUser, ServerDetail } from '@discordia/shared';
import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../src/app';
import { loadEnv } from '../src/env';
import { createPrisma } from '../src/lib/prisma';
import { createVoiceService } from '../src/modules/voice/voice.service';
import { createFakeLiveKit } from './fakeLiveKit';
import { createFakeRealtime } from './fakeRealtime';
import { TEST_SCHEMA, testDatabaseUrl } from './testEnv';

export function createTestContext() {
  const env = loadEnv({
    ...process.env,
    NODE_ENV: 'test',
    DATABASE_URL: testDatabaseUrl(),
    DATABASE_SCHEMA: TEST_SCHEMA,
    UPLOADS_DIR: mkdtempSync(join(tmpdir(), 'discordia-uploads-')),
    // Os valores do `livekit-server --dev` (o LiveKit em si é o fake).
    LIVEKIT_URL: 'ws://localhost:7880',
    LIVEKIT_API_KEY: 'devkey',
    LIVEKIT_API_SECRET: 'secret',
  });
  const prisma = createPrisma(env);
  const realtime = createFakeRealtime();
  const livekit = createFakeLiveKit();
  const voice = createVoiceService({ prisma, env, realtime, livekit });
  const app = createApp({ prisma, env, realtime, voice });
  return { env, prisma, app, realtime, livekit, voice };
}

type TestPrisma = ReturnType<typeof createTestContext>['prisma'];

export async function resetDatabase(prisma: TestPrisma) {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE "${TEST_SCHEMA}"."RoleAssignment", "${TEST_SCHEMA}"."Role", "${TEST_SCHEMA}"."Message", "${TEST_SCHEMA}"."Channel", "${TEST_SCHEMA}"."Invite", "${TEST_SCHEMA}"."Member", "${TEST_SCHEMA}"."Server", "${TEST_SCHEMA}"."RefreshToken", "${TEST_SCHEMA}"."User" CASCADE`,
  );
}

/** Cadastra `${displayName.toLowerCase()}@email.com` com a senha 'segredo123'. */
export async function signUp(
  app: Express,
  displayName: string,
): Promise<{ user: AuthUser; token: string }> {
  const res = await request(app)
    .post('/auth/register')
    .send({
      email: `${displayName.toLowerCase()}@email.com`,
      password: 'segredo123',
      displayName,
    });
  if (res.status !== 201) {
    throw new Error(`signUp(${displayName}) falhou: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return { user: res.body.user, token: res.body.accessToken };
}

export function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

/** Cria um servidor pela API (o dono ganha os canais padrão). */
export async function createServerAs(app: Express, token: string, name = 'Amigos') {
  const res = await request(app).post('/servers').set(bearer(token)).send({ name });
  if (res.status !== 201) {
    throw new Error(`createServerAs falhou: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body as ServerDetail;
}

/** Põe o usuário no servidor como MEMBER direto no banco. */
export async function addMember(prisma: TestPrisma, serverId: string, userId: string) {
  await prisma.member.create({ data: { serverId, userId } });
}
