import 'dotenv/config';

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
