import { Prisma } from '../generated/prisma/client';

/** Erro conhecido do Prisma com um dos códigos dados (ex.: P2025, registro não encontrado). */
export function isPrismaError(e: unknown, ...codes: string[]): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && codes.includes(e.code);
}
