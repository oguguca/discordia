import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';

/** Pasta do pacote do servidor (os testes podem rodar a partir da raiz do monorepo). */
export const SERVER_DIR = fileURLToPath(new URL('..', import.meta.url));

config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });

/** Os testes rodam no schema `test` do branch dev, pela conexão direta. */
export const TEST_SCHEMA = 'test';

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
