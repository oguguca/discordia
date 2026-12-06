import type { ApiErrorBody, AuthResponse, LoginInput, RegisterInput } from '@discordia/shared';
import type { AuthErrorCode, AuthSession } from '../../common/ipc';
import type { TokenStore } from './tokenStore';

export class AuthError extends Error {
  constructor(
    readonly code: AuthErrorCode,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

interface AuthClientDeps {
  getApiUrl(): string;
  store: TokenStore;
  fetch: typeof fetch;
}

interface MemorySession {
  refreshToken: string;
  expiresAt: string;
  persistent: boolean;
}

/**
 * Sessão do usuário no processo main. O refresh token nunca sai daqui: o renderer só
 * recebe o access token (curto) em memória.
 */
export function createAuthClient({ getApiUrl, store, fetch }: AuthClientDeps) {
  let session: MemorySession | null = null;
  let inflightRefresh: Promise<AuthResponse> | null = null;

  async function post(path: string, body: unknown): Promise<Response> {
    try {
      return await fetch(`${getApiUrl()}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      throw new AuthError('NETWORK', 'Não foi possível conectar ao servidor');
    }
  }

  async function postAuth(path: string, body: unknown): Promise<AuthResponse> {
    const res = await post(path, body);
    if (res.ok) return (await res.json()) as AuthResponse;
    let error: ApiErrorBody['error'] | undefined;
    try {
      error = ((await res.json()) as ApiErrorBody).error;
    } catch {
      // corpo não é JSON
    }
    throw new AuthError(
      error?.code ?? 'INTERNAL',
      error?.message ?? 'Erro no servidor',
      res.status,
    );
  }

  function adopt(res: AuthResponse): AuthSession {
    session = {
      refreshToken: res.refreshToken,
      expiresAt: res.refreshExpiresAt,
      persistent: res.persistent,
    };
    if (res.persistent) {
      store.save({ refreshToken: res.refreshToken, expiresAt: res.refreshExpiresAt });
    } else {
      store.clear();
    }
    return { user: res.user, accessToken: res.accessToken };
  }

  function forget() {
    session = null;
    store.clear();
  }

  /** Um refresh por vez: chamadas simultâneas compartilham a mesma requisição. */
  async function rotate(refreshToken: string): Promise<AuthSession> {
    inflightRefresh ??= postAuth('/auth/refresh', { refreshToken }).finally(() => {
      inflightRefresh = null;
    });
    try {
      return adopt(await inflightRefresh);
    } catch (err) {
      if (err instanceof AuthError && err.code !== 'NETWORK') forget();
      throw err;
    }
  }

  return {
    async register(input: RegisterInput): Promise<AuthSession> {
      return adopt(await postAuth('/auth/register', input));
    },

    async login(input: LoginInput): Promise<AuthSession> {
      return adopt(await postAuth('/auth/login', input));
    },

    /** Recupera a sessão ao abrir o app. `null` se não houver sessão salva válida. */
    async restore(): Promise<AuthSession | null> {
      const token = session?.refreshToken ?? store.load()?.refreshToken;
      if (!token) return null;
      try {
        return await rotate(token);
      } catch (err) {
        if (err instanceof AuthError && err.code === 'UNAUTHORIZED') return null;
        throw err;
      }
    },

    async refresh(): Promise<string> {
      if (!session) throw new AuthError('UNAUTHORIZED', 'Sessão encerrada');
      return (await rotate(session.refreshToken)).accessToken;
    },

    async logout(): Promise<void> {
      const token = session?.refreshToken ?? store.load()?.refreshToken;
      forget();
      if (!token) return;
      try {
        await post('/auth/logout', { refreshToken: token });
      } catch {
        // offline: o token expira sozinho no servidor
      }
    },
  };
}

export type AuthClient = ReturnType<typeof createAuthClient>;
