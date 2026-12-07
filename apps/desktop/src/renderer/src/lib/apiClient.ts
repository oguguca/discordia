import type { ApiErrorBody } from '@discordia/shared';
import type { AuthErrorCode, IpcResult } from '../../../common/ipc';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: AuthErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Mensagem para mostrar na tela: a da API (já em português) ou a alternativa dada. */
export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

/** Converte o resultado de uma chamada de IPC de autenticação em valor ou ApiError. */
export function unwrap<T>(result: IpcResult<T>): T {
  if (result.ok) return result.value;
  const status =
    result.error.code === 'NETWORK' ? 0 : result.error.code === 'UNAUTHORIZED' ? 401 : 400;
  throw new ApiError(status, result.error.code, result.error.message);
}

interface ApiClientDeps {
  getBaseUrl(): Promise<string>;
  getAccessToken(): string | null;
  /** Pede um novo access token ao processo main. */
  refresh(): Promise<string>;
  /** Sessão perdida de vez: volta para o login. */
  onUnauthorized(): void;
  fetch: typeof fetch;
}

export function createApiClient(deps: ApiClientDeps) {
  let inflightRefresh: Promise<string> | null = null;

  /** Várias requisições com 401 ao mesmo tempo disparam um único refresh. */
  function refreshOnce(): Promise<string> {
    inflightRefresh ??= deps.refresh().finally(() => {
      inflightRefresh = null;
    });
    return inflightRefresh;
  }

  async function send(path: string, init: RequestInit, token: string | null): Promise<Response> {
    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    try {
      return await deps.fetch(`${await deps.getBaseUrl()}${path}`, { ...init, headers });
    } catch {
      throw new ApiError(0, 'NETWORK', 'Não foi possível conectar ao servidor');
    }
  }

  async function toError(res: Response): Promise<ApiError> {
    try {
      const { error } = (await res.json()) as ApiErrorBody;
      return new ApiError(res.status, error.code, error.message);
    } catch {
      return new ApiError(res.status, 'INTERNAL', 'Erro no servidor');
    }
  }

  return {
    /** Novo access token pelo mesmo refresh compartilhado do caminho de 401 (ex.: o socket). */
    refresh: refreshOnce,
    async request<T>(path: string, init: RequestInit = {}): Promise<T> {
      let res = await send(path, init, deps.getAccessToken());
      if (res.status === 401) {
        let token: string;
        try {
          token = await refreshOnce();
        } catch (err) {
          if (err instanceof ApiError && err.code === 'NETWORK') throw err;
          deps.onUnauthorized();
          throw new ApiError(401, 'UNAUTHORIZED', 'Sua sessão expirou. Entre de novo.');
        }
        res = await send(path, init, token);
      }
      if (!res.ok) throw await toError(res);
      if (res.status === 204) return undefined as T;
      return (await res.json()) as T;
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
