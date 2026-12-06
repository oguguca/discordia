import { createApp } from '../src/app';
import { loadEnv } from '../src/env';
import { createPrisma } from '../src/lib/prisma';
import { TEST_SCHEMA, testDatabaseUrl } from './testEnv';

export function createTestContext() {
  const env = loadEnv({
    ...process.env,
    NODE_ENV: 'test',
    DATABASE_URL: testDatabaseUrl(),
    DATABASE_SCHEMA: TEST_SCHEMA,
  });
  const prisma = createPrisma(env);
  const app = createApp({ prisma, env });
  return { env, prisma, app };
}

type TestPrisma = ReturnType<typeof createTestContext>['prisma'];

export async function resetDatabase(prisma: TestPrisma) {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE "${TEST_SCHEMA}"."Message", "${TEST_SCHEMA}"."Channel", "${TEST_SCHEMA}"."Invite", "${TEST_SCHEMA}"."Member", "${TEST_SCHEMA}"."Server", "${TEST_SCHEMA}"."RefreshToken", "${TEST_SCHEMA}"."User" CASCADE`,
  );
}
