import { sessionStore } from '../features/auth/sessionStore';
import { createApiClient, unwrap } from './apiClient';

let baseUrl: Promise<string> | null = null;

/** URL da API configurada no processo main (lida uma vez por carregamento da janela). */
export function getApiUrl(): Promise<string> {
  baseUrl ??= window.discordia.config.get().then((c) => c.apiUrl);
  return baseUrl;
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
