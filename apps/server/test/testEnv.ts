import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';

/** Pasta do pacote do servidor (os testes podem rodar a partir da raiz do monorepo). */
export const SERVER_DIR = fileURLToPath(new URL('..', import.meta.url));

config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });

/**
 * Os testes rodam num schema `test_<hash>` do branch dev, pela conexão direta.
 *
 * O hash vem da pasta do servidor, então cada worktree tem o próprio schema e uma
 * suíte não reseta o banco de outra que esteja rodando ao mesmo tempo.
 */
export const TEST_SCHEMA = testSchemaFor(SERVER_DIR);

/** Só schemas com este formato podem ser resetados pelo setup dos testes. */
export const TEST_SCHEMA_PATTERN = /^test_[0-9a-f]{8}$/;

export function testSchemaFor(serverDir: string): string {
  // Caixa baixa: no Windows a mesma pasta pode chegar com letras em caixas diferentes.
  const key = resolve(serverDir).toLowerCase();
  return `test_${createHash('sha256').update(key).digest('hex').slice(0, 8)}`;
}

export function testDatabaseUrl(): string {
  const direct = process.env.DIRECT_URL;
  if (!direct) {
    throw new Error('DIRECT_URL não configurada em apps/server/.env (veja .env.example)');
  }
  return direct;
}

export function withSchema(url: string, schema: string): string {
  const u = new URL(url);
  u.searchParams.set('schema', schema);
  return u.toString();
}
