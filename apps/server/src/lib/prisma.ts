import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import type { Env } from '../env';

export type { PrismaClient };

/**
 * O Neon entrega `sslmode=require`. Hoje o `pg` já trata isso como `verify-full`, mas a
 * próxima versão vai enfraquecer para a semântica do libpq (sem verificar o certificado).
 * Fixamos `verify-full` para manter a verificação completa.
 */
export function strictSslUrl(url: string): string {
  const u = new URL(url);
  if (u.searchParams.get('sslmode') !== 'require') return url;
  u.searchParams.set('sslmode', 'verify-full');
  return u.toString();
}

export function createPrisma(env: Pick<Env, 'DATABASE_URL' | 'DATABASE_SCHEMA'>): PrismaClient {
  const adapter = new PrismaPg(
    { connectionString: strictSslUrl(env.DATABASE_URL) },
    env.DATABASE_SCHEMA ? { schema: env.DATABASE_SCHEMA } : undefined,
  );
  return new PrismaClient({ adapter });
}
