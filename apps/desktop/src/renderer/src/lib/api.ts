import { sessionStore } from '../features/auth/sessionStore';
import { createApiClient, unwrap } from './apiClient';

let baseUrl: Promise<string> | null = null;
let loadedUrl: string | null = null;

/** URL da API configurada no processo main (lida uma vez por carregamento da janela). */
export function getApiUrl(): Promise<string> {
  baseUrl ??= window.discordia.config.get().then((c) => {
    loadedUrl = c.apiUrl;
    return c.apiUrl;
  });
  return baseUrl;
}

/**
 * A mesma URL, para quem precisa dela na hora (o socket). Já está carregada quando a sessão
 * sai de `loading`, porque `restoreSession` espera por ela.
 */
export function loadedApiUrl(): string {
  if (loadedUrl === null) throw new Error('URL da API ainda não carregada');
  return loadedUrl;
}

export const api = createApiClient({
  getBaseUrl: getApiUrl,
  getAccessToken: () => sessionStore.get().accessToken,
  async refresh() {
    const token = unwrap(await window.discordia.auth.refresh());
    sessionStore.setAccessToken(token);
    return token;
  },
  onUnauthorized: () => sessionStore.signOut('Sua sessão expirou. Entre de novo.'),
  fetch: (input, init) => window.fetch(input, init),
});
