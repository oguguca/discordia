import type { AuthResponse } from '@discordia/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthError, createAuthClient } from './authClient';
import type { StoredRefresh, TokenStore } from './tokenStore';

const user = {
  id: 'u1',
  email: 'ana@email.com',
  displayName: 'Ana',
  avatarUrl: null,
  bannerUrl: null,
};

function authResponse(n: number, persistent: boolean): AuthResponse {
  return {
    user,
    accessToken: `access-${n}`,
    refreshToken: `refresh-${n}`,
    refreshExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    persistent,
  };
}

function memoryStore(initial: StoredRefresh | null = null) {
  let value = initial;
  const store: TokenStore & { value(): StoredRefresh | null } = {
    save: (t) => {
      value = t;
    },
    load: () => value,
    clear: () => {
      value = null;
    },
    value: () => value,
  };
  return store;
}

interface Call {
  path: string;
  body: Record<string, unknown>;
}

/** fetch falso: responde por caminho, registra as chamadas. */
function fakeApi(handlers: Record<string, (body: Record<string, unknown>) => Response>) {
  const calls: Call[] = [];
  const fetchFn = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    calls.push({ path: url.pathname, body });
    const handler = handlers[url.pathname];
    if (!handler) throw new TypeError('fetch failed');
    return handler(body);
  };
  return { fetch: fetchFn as typeof fetch, calls };
}

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const unauthorized = () =>
  json(401, { error: { code: 'UNAUTHORIZED', message: 'Sessão inválida ou expirada' } });

let counter = 0;
beforeEach(() => {
  counter = 0;
});

function client(api: ReturnType<typeof fakeApi>, store = memoryStore()) {
  return createAuthClient({ getApiUrl: () => 'http://api.test', store, fetch: api.fetch });
}

describe('createAuthClient', () => {
  it('persists only when persistent is true', async () => {
    const store = memoryStore();
    const api = fakeApi({
      '/auth/login': (b) => json(200, authResponse(++counter, !!b.rememberMe)),
    });
    const session = await client(api, store).login({
      email: 'ana@email.com',
      password: 'x',
      rememberMe: true,
    });
    expect(session).toEqual({ user, accessToken: 'access-1' });
    expect(store.value()?.refreshToken).toBe('refresh-1');
  });

  it('keeps non-persistent refresh in memory only', async () => {
    const store = memoryStore({
      refreshToken: 'old',
      expiresAt: new Date(Date.now() + 1000).toISOString(),
    });
    const api = fakeApi({
      '/auth/login': () => json(200, authResponse(++counter, false)),
      '/auth/refresh': (b) =>
        b.refreshToken === 'refresh-1' ? json(200, authResponse(++counter, false)) : unauthorized(),
    });
    const c = client(api, store);
    await c.login({ email: 'ana@email.com', password: 'x', rememberMe: false });
    expect(store.value()).toBeNull();
    expect(await c.refresh()).toBe('access-2');
  });

  it('restore uses stored refresh token', async () => {
    const store = memoryStore({
      refreshToken: 'saved',
      expiresAt: new Date(Date.now() + 1000).toISOString(),
    });
    const api = fakeApi({
      '/auth/refresh': (b) =>
        b.refreshToken === 'saved' ? json(200, authResponse(7, true)) : unauthorized(),
    });
    expect(await client(api, store).restore()).toEqual({ user, accessToken: 'access-7' });
    expect(store.value()?.refreshToken).toBe('refresh-7');
  });

  it('restore returns null when there is no saved session', async () => {
    const api = fakeApi({});
    expect(await client(api).restore()).toBeNull();
    expect(api.calls).toHaveLength(0);
  });

  it('refresh replaces the stored token', async () => {
    const store = memoryStore();
    const api = fakeApi({
      '/auth/login': () => json(200, authResponse(++counter, true)),
      '/auth/refresh': () => json(200, authResponse(++counter, true)),
    });
    const c = client(api, store);
    await c.login({ email: 'ana@email.com', password: 'x', rememberMe: true });
    await c.refresh();
    expect(store.value()?.refreshToken).toBe('refresh-2');
    expect(api.calls.at(-1)?.body.refreshToken).toBe('refresh-1');
  });

  it('concurrent refresh calls share one request', async () => {
    const api = fakeApi({
      '/auth/login': () => json(200, authResponse(++counter, true)),
      '/auth/refresh': () => json(200, authResponse(++counter, true)),
    });
    const c = client(api);
    await c.login({ email: 'ana@email.com', password: 'x', rememberMe: true });
    const [a, b] = await Promise.all([c.refresh(), c.refresh()]);
    expect(a).toBe(b);
    expect(api.calls.filter((x) => x.path === '/auth/refresh')).toHaveLength(1);
  });

  it('refresh failure clears the session', async () => {
    const store = memoryStore();
    const api = fakeApi({
      '/auth/login': () => json(200, authResponse(++counter, true)),
      '/auth/refresh': unauthorized,
    });
    const c = client(api, store);
    await c.login({ email: 'ana@email.com', password: 'x', rememberMe: true });
    await expect(c.refresh()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(store.value()).toBeNull();
    await expect(c.refresh()).rejects.toBeInstanceOf(AuthError);
  });

  it('logout calls the API and clears storage even if the API fails', async () => {
    const store = memoryStore();
    const api = fakeApi({ '/auth/login': () => json(200, authResponse(++counter, true)) });
    const c = client(api, store);
    await c.login({ email: 'ana@email.com', password: 'x', rememberMe: true });
    await c.logout();
    expect(api.calls.at(-1)).toEqual({ path: '/auth/logout', body: { refreshToken: 'refresh-1' } });
    expect(store.value()).toBeNull();
  });

  it('maps API errors and network failures to AuthError codes', async () => {
    const api = fakeApi({
      '/auth/login': () =>
        json(401, { error: { code: 'UNAUTHORIZED', message: 'E-mail ou senha incorretos' } }),
    });
    await expect(
      client(api).login({ email: 'ana@email.com', password: 'x', rememberMe: false }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED', message: 'E-mail ou senha incorretos' });
    await expect(
      client(api).register({ email: 'ana@email.com', password: 'segredo123', displayName: 'Ana' }),
    ).rejects.toMatchObject({ code: 'NETWORK' });
  });
});
