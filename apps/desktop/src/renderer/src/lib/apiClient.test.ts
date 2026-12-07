import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from './apiClient';

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

function setup(opts: { refresh?: () => Promise<string>; token?: string | null } = {}) {
  let token: string | null = opts.token === undefined ? 'old' : opts.token;
  const seen: { url: string; auth: string | null }[] = [];
  const fetchFn = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const auth = new Headers(init?.headers).get('Authorization');
    seen.push({ url: String(input), auth });
    return auth === 'Bearer new'
      ? json(200, { ok: true })
      : json(401, { error: { code: 'UNAUTHORIZED', message: 'Sessão expirada' } });
  });
  const refresh = vi.fn(
    opts.refresh ??
      (async () => {
        await new Promise((r) => setTimeout(r, 5));
        token = 'new';
        return 'new';
      }),
  );
  const onUnauthorized = vi.fn();
  const client = createApiClient({
    getBaseUrl: async () => 'http://api.test',
    getAccessToken: () => token,
    refresh,
    onUnauthorized,
    fetch: fetchFn as unknown as typeof fetch,
  });
  return { client, fetchFn, refresh, onUnauthorized, seen };
}

describe('createApiClient', () => {
  it('attaches bearer token', async () => {
    const { client, seen } = setup({ token: 'new' });
    await client.request('/auth/me');
    expect(seen[0]).toEqual({ url: 'http://api.test/auth/me', auth: 'Bearer new' });
  });

  it('retries once after refreshing on 401', async () => {
    const { client, refresh, seen } = setup();
    await expect(client.request('/auth/me')).resolves.toEqual({ ok: true });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(seen.map((s) => s.auth)).toEqual(['Bearer old', 'Bearer new']);
  });

  it('refreshes once for concurrent 401s', async () => {
    const { client, refresh } = setup();
    await Promise.all([client.request('/a'), client.request('/b'), client.request('/c')]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('refresh() shares the in-flight refresh with 401 retries', async () => {
    const { client, refresh } = setup();
    const [token, body] = await Promise.all([client.refresh(), client.request('/a')]);
    expect(token).toBe('new');
    expect(body).toEqual({ ok: true });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('calls onUnauthorized when refresh fails', async () => {
    const { client, onUnauthorized } = setup({
      refresh: async () => {
        throw new ApiError(401, 'UNAUTHORIZED', 'Sessão encerrada');
      },
    });
    await expect(client.request('/auth/me')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('keeps the session when refresh fails offline', async () => {
    const { client, onUnauthorized } = setup({
      refresh: async () => {
        throw new ApiError(0, 'NETWORK', 'Sem conexão');
      },
    });
    await expect(client.request('/auth/me')).rejects.toMatchObject({ code: 'NETWORK' });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('parses ApiErrorBody into ApiError', async () => {
    const fetchFn = async () => json(409, { error: { code: 'CONFLICT', message: 'Já existe' } });
    const client = createApiClient({
      getBaseUrl: async () => 'http://api.test',
      getAccessToken: () => 'x',
      refresh: async () => 'x',
      onUnauthorized: () => {},
      fetch: fetchFn as unknown as typeof fetch,
    });
    const err = await client.request('/x', { method: 'POST', body: '{}' }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 409, code: 'CONFLICT', message: 'Já existe' });
  });

  it('maps network failures to NETWORK', async () => {
    const client = createApiClient({
      getBaseUrl: async () => 'http://api.test',
      getAccessToken: () => 'x',
      refresh: async () => 'x',
      onUnauthorized: () => {},
      fetch: (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch,
    });
    await expect(client.request('/x')).rejects.toMatchObject({ code: 'NETWORK', status: 0 });
  });
});
