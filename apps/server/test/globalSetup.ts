import { execSync } from 'node:child_process';
import {
  SERVER_DIR,
  TEST_SCHEMA,
  TEST_SCHEMA_PATTERN,
  testDatabaseUrl,
  withSchema,
} from './testEnv';

/**
 * Recria o schema de testes da worktree do zero e aplica todas as migrações.
 *
 * O usuário autorizou em 2026-12-06 que a suíte apague e recrie o schema `test` do
 * branch `dev` do Neon a cada execução, e em 2026-12-09 estendeu a autorização aos
 * schemas `test_<hash>` (um por worktree) do mesmo branch. O Prisma exige esse
 * consentimento quando o reset é disparado por um agente de IA. Nunca aponte este
 * setup para produção.
 */
const USER_CONSENT = 'Sim, autorizo';

export default function setup() {
  const url = withSchema(testDatabaseUrl(), TEST_SCHEMA);
  const schema = new URL(url).searchParams.get('schema') ?? '';
  if (!TEST_SCHEMA_PATTERN.test(schema)) {
    throw new Error('Reset recusado: os testes só podem resetar schemas "test_<hash>".');
  }
  console.log(`Schema de testes desta worktree: ${schema}`);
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
