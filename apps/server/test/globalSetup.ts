import { execSync } from 'node:child_process';
import { SERVER_DIR, TEST_SCHEMA, testDatabaseUrl, withSchema } from './testEnv';

/**
 * Recria o schema `test` do zero e aplica todas as migrações.
 *
 * O usuário autorizou em 2026-12-06 que a suíte apague e recrie SOMENTE o schema `test`
 * do branch `dev` do Neon a cada execução (o Prisma exige esse consentimento quando o
 * reset é disparado por um agente de IA). Nunca aponte este setup para produção.
 */
const USER_CONSENT = 'Sim, autorizo';

export default function setup() {
  const url = withSchema(testDatabaseUrl(), TEST_SCHEMA);
  if (new URL(url).searchParams.get('schema') !== 'test') {
    throw new Error('Reset recusado: os testes só podem resetar o schema "test".');
  }
  execSync('npx prisma migrate reset --force', {
    cwd: SERVER_DIR,
    stdio: 'inherit',
    env: {
      ...process.env,
      DIRECT_URL: url,
      PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION: USER_CONSENT,
    },
  });
}
