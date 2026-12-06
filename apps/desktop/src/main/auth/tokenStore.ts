import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** Abstração do safeStorage do Electron (DPAPI no Windows), para poder testar. */
export interface Encryptor {
  isAvailable(): boolean;
  encrypt(plain: string): Buffer;
  decrypt(data: Buffer): string;
}

export interface StoredRefresh {
  refreshToken: string;
  /** ISO 8601 */
  expiresAt: string;
}

export interface TokenStore {
  save(token: StoredRefresh): void;
  load(): StoredRefresh | null;
  clear(): void;
}

/**
 * Guarda o refresh token ("lembrar de mim") criptografado em disco.
 * Sem criptografia disponível, não grava nada: o app segue só com a sessão em memória.
 */
export function createTokenStore(filePath: string, enc: Encryptor): TokenStore {
  function clear() {
    rmSync(filePath, { force: true });
  }

  return {
    save(token) {
      if (!enc.isAvailable()) {
        clear();
        return;
      }
      mkdirSync(dirname(filePath), { recursive: true });
      writeFileSync(filePath, enc.encrypt(JSON.stringify(token)));
    },

    load() {
      if (!existsSync(filePath) || !enc.isAvailable()) return null;
      try {
        const data: unknown = JSON.parse(enc.decrypt(readFileSync(filePath)));
        if (
          data &&
          typeof data === 'object' &&
          'refreshToken' in data &&
          'expiresAt' in data &&
          typeof data.refreshToken === 'string' &&
          typeof data.expiresAt === 'string' &&
          new Date(data.expiresAt).getTime() > Date.now()
        ) {
          return { refreshToken: data.refreshToken, expiresAt: data.expiresAt };
        }
      } catch {
        // corrompido ou criptografado por outro usuário do Windows
      }
      clear();
      return null;
    },

    clear,
  };
}
