import type { LoginInput, RegisterInput } from '@discordia/shared';
import { getApiUrl } from '../../lib/api';
import { unwrap } from '../../lib/apiClient';
import { sessionStore, useSession } from './sessionStore';

let restoring: Promise<void> | null = null;

/**
 * Ao abrir o app: recupera a sessão salva ("lembrar de mim"), se houver. Também carrega a URL
 * da API, para o socket tê-la à mão quando a sessão começar.
 */
export function restoreSession(): Promise<void> {
  restoring ??= Promise.all([window.discordia.auth.restore(), getApiUrl()]).then(([result]) => {
    if (result.ok && result.value) sessionStore.signIn(result.value);
    else if (result.ok) sessionStore.signOut();
    else sessionStore.signOut(`${result.error.message}. Confira o servidor nas configurações.`);
  });
  return restoring;
}

export function useAuth() {
  const session = useSession();
  return {
    ...session,
    async login(input: LoginInput) {
      sessionStore.signIn(unwrap(await window.discordia.auth.login(input)));
    },
    async register(input: RegisterInput) {
      sessionStore.signIn(unwrap(await window.discordia.auth.register(input)));
    },
    async logout() {
      await window.discordia.auth.logout();
      sessionStore.signOut();
    },
  };
}
