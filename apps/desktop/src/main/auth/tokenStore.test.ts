import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createTokenStore, type Encryptor } from './tokenStore';

/** Encryptor de teste: inverte os bytes, para o arquivo não ficar em texto puro. */
function fakeEncryptor(available = true): Encryptor {
  return {
    isAvailable: () => available,
    encrypt: (s) => Buffer.from(s, 'utf8').reverse(),
    decrypt: (b) => Buffer.from(b).reverse().toString('utf8'),
  };
}

const file = () => join(mkdtempSync(join(tmpdir(), 'discordia-session-')), 'session.bin');
const future = () => new Date(Date.now() + 60_000).toISOString();

describe('createTokenStore', () => {
  it('round-trips through the encryptor', () => {
    const path = file();
    const store = createTokenStore(path, fakeEncryptor());
    const saved = { refreshToken: 'abc', expiresAt: future() };
    store.save(saved);
    expect(createTokenStore(path, fakeEncryptor()).load()).toEqual(saved);
  });

  it('does not persist when encryption is unavailable', () => {
    const path = file();
    createTokenStore(path, fakeEncryptor(false)).save({ refreshToken: 'abc', expiresAt: future() });
    expect(existsSync(path)).toBe(false);
  });

  it('returns null for expired data and removes the file', () => {
    const path = file();
    const store = createTokenStore(path, fakeEncryptor());
    store.save({ refreshToken: 'abc', expiresAt: new Date(Date.now() - 1000).toISOString() });
    expect(store.load()).toBeNull();
    expect(existsSync(path)).toBe(false);
  });

  it('returns null for corrupted data', () => {
    const path = file();
    writeFileSync(path, 'lixo');
    expect(createTokenStore(path, fakeEncryptor()).load()).toBeNull();
  });

  it('clear removes the saved session', () => {
    const path = file();
    const store = createTokenStore(path, fakeEncryptor());
    store.save({ refreshToken: 'abc', expiresAt: future() });
    store.clear();
    expect(store.load()).toBeNull();
  });
});
