import type { AuthUser } from '@discordia/shared';
import { useSyncExternalStore } from 'react';
import type { AuthSession } from '../../../../common/ipc';

export type SessionStatus = 'loading' | 'authenticated' | 'anonymous';

export interface SessionState {
  status: SessionStatus;
  user: AuthUser | null;
  /** Access token só em memória: nunca em localStorage. */
  accessToken: string | null;
  /** Aviso para a tela de login (ex.: servidor fora do ar ao abrir o app). */
  notice: string | null;
}

let state: SessionState = { status: 'loading', user: null, accessToken: null, notice: null };
const listeners = new Set<() => void>();

function set(next: SessionState) {
  state = next;
  listeners.forEach((l) => l());
}

export const sessionStore = {
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  signIn(session: AuthSession) {
    set({
      status: 'authenticated',
      user: session.user,
      accessToken: session.accessToken,
      notice: null,
    });
  },
  setAccessToken(accessToken: string) {
    set({ ...state, accessToken });
  },
  /** Perfil atualizado (nome, foto) sem trocar de sessão. */
  setUser(user: AuthUser) {
    if (state.status !== 'authenticated') return;
    set({ ...state, user });
  },
  signOut(notice: string | null = null) {
    set({ status: 'anonymous', user: null, accessToken: null, notice });
  },
};

export function useSession(): SessionState {
  return useSyncExternalStore(sessionStore.subscribe, sessionStore.get);
}
